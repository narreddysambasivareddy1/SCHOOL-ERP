using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Serilog;
using SchoolERP.Infrastructure;
using SchoolERP.Infrastructure.Data;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog((ctx, lc) => lc
        .ReadFrom.Configuration(ctx.Configuration)
        .WriteTo.Console(), preserveStaticLogger: true);

    builder.Services.AddInfrastructure(builder.Configuration);
    builder.Services.AddControllers()
        .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
    builder.Services.AddSignalR();
    // Public enquiry endpoints: a broad per-IP ceiling on top of the per-phone rules inside the service.
    builder.Services.AddRateLimiter(limits =>
    {
        limits.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        static string ClientKey(HttpContext ctx) => SchoolERP.API.Authorization.ClientAddress.Resolve(
            ctx.Connection.RemoteIpAddress,
            ctx.Request.Headers["X-Real-IP"].FirstOrDefault(),
            ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault());
        limits.AddPolicy("enquiry-otp", ctx => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
            ClientKey(ctx),
            _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(10), QueueLimit = 0 }));
        limits.AddPolicy("enquiry-verify", ctx => System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
            ClientKey(ctx),
            _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(10), QueueLimit = 0 }));
        limits.OnRejected = async (context, token) =>
        {
            context.HttpContext.Response.ContentType = "application/json";
            await context.HttpContext.Response.WriteAsJsonAsync(new { error = "Too many requests. Please wait a moment and try again." }, token);
        };
    });
    builder.Services.AddEndpointsApiExplorer();

    // Health checks
    builder.Services.AddHealthChecks()
        .AddNpgSql(builder.Configuration.GetConnectionString("Default")!,
            name: "postgres", failureStatus: HealthStatus.Unhealthy);

    // JWT
    var jwtKey = builder.Configuration["Jwt:Secret"]
        ?? throw new InvalidOperationException("Jwt:Secret is required");
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(opts =>
        {
            opts.MapInboundClaims = false;
            opts.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = builder.Configuration["Jwt:Issuer"],
                ValidAudience = builder.Configuration["Jwt:Audience"],
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
                RoleClaimType = "role",
                NameClaimType = System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub
            };
            opts.Events = new JwtBearerEvents
            {
                // Tokens carry the address in the short "email" claim (inbound claim mapping is off), but audit and
                // CreatedBy code reads ClaimTypes.Email. Expose it under that name too so actors are never "unknown".
                OnTokenValidated = ctx =>
                {
                    if (ctx.Principal?.Identity is System.Security.Claims.ClaimsIdentity identity
                        && identity.FindFirst(System.Security.Claims.ClaimTypes.Email) is null
                        && identity.FindFirst("email") is { } email)
                        identity.AddClaim(new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Email, email.Value));
                    return Task.CompletedTask;
                },
                OnMessageReceived = ctx =>
                {
                    var access = ctx.Request.Query["access_token"];
                    if (!string.IsNullOrEmpty(access) && ctx.HttpContext.Request.Path.StartsWithSegments("/hubs/enquiries"))
                        ctx.Token = access;
                    return Task.CompletedTask;
                }
            };
        });
    builder.Services.AddAuthorization(opts =>
    {
        opts.AddPolicy("PlatformAdmin", policy =>
            policy.RequireClaim("platform_admin", "true"));
    });

    // Swagger
    builder.Services.AddSwaggerGen(c =>
    {
        c.SwaggerDoc("v1", new OpenApiInfo { Title = "School ERP API", Version = "v1" });
        c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT",
            Description = "Enter JWT token"
        });
        c.AddSecurityRequirement(new OpenApiSecurityRequirement
        {
            [new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } }] = []
        });
    });

    builder.Services.AddCors(opts => opts.AddPolicy("Frontend", p =>
        p.WithOrigins(builder.Configuration.GetSection("AllowedOrigins").Get<string[]>()
              ?? ["http://localhost:4200", "http://127.0.0.1:8200", "http://localhost:8181", "http://127.0.0.1:8181"])
         .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

    var app = builder.Build();

    // Global error handler
    app.UseExceptionHandler(err => err.Run(async ctx =>
    {
        ctx.Response.StatusCode = 500;
        ctx.Response.ContentType = "application/json";
        await ctx.Response.WriteAsJsonAsync(new { error = "An unexpected error occurred." });
    }));

    if (app.Environment.IsDevelopment())
    {
        app.UseSwagger();
        app.UseSwaggerUI(c => c.SwaggerEndpoint("/swagger/v1/swagger.json", "School ERP v1"));
    }

    app.UseSerilogRequestLogging();
    app.UseStaticFiles();

    // Optional: serve the built Angular app from this process (Windows server without Docker/nginx).
    // Off unless Hosting:WebRoot points at an existing folder, so Docker and development are unchanged.
    var webRoot = builder.Configuration["Hosting:WebRoot"];
    IFileProvider? spaFiles = !string.IsNullOrWhiteSpace(webRoot) && Directory.Exists(webRoot) ? new PhysicalFileProvider(webRoot) : null;
    if (spaFiles is not null)
    {
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = spaFiles });
        app.UseStaticFiles(new StaticFileOptions { FileProvider = spaFiles });
    }
    app.UseCors("Frontend");
    app.UseAuthentication();
    app.UseAuthorization();
    app.Use(async (ctx, next) =>
    {
        if (SchoolERP.API.Authorization.PlatformIsolation.BlocksSchoolApi(ctx.User, ctx.Request.Path))
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            ctx.Response.ContentType = "application/json";
            await ctx.Response.WriteAsJsonAsync(new { error = "Platform administrators cannot access school operational APIs." });
            return;
        }
        await next();
    });
    app.UseRateLimiter();
    app.MapControllers();
    app.MapHub<SchoolERP.API.Hubs.EnquiryHub>("/hubs/enquiries");

    if (spaFiles is not null)
    {
        // Any other address belongs to the Angular router. API and hub paths that matched nothing stay 404.
        app.MapFallback(async ctx =>
        {
            var path = ctx.Request.Path;
            var index = spaFiles.GetFileInfo("index.html");
            if (path.StartsWithSegments("/api") || path.StartsWithSegments("/hubs") || !index.Exists)
            {
                ctx.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }
            ctx.Response.Headers.CacheControl = "no-cache";
            ctx.Response.ContentType = "text/html; charset=utf-8";
            await ctx.Response.SendFileAsync(index);
        });
    }
    app.MapHealthChecks("/health", new HealthCheckOptions
    {
        ResponseWriter = async (ctx, report) =>
        {
            ctx.Response.ContentType = "application/json";
            await ctx.Response.WriteAsJsonAsync(new
            {
                status = report.Status.ToString(),
                checks = report.Entries.Select(e => new { name = e.Key, status = e.Value.Status.ToString() })
            });
        }
    });

    // Migrate + seed
    using (var scope = app.Services.CreateScope())
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await DbSeeder.SeedAsync(db);
    }

    await app.RunAsync();
}
catch (Exception ex)
{
    Log.Fatal(ex, "Application startup failed");
    throw;
}
finally
{
    Log.CloseAndFlush();
}
