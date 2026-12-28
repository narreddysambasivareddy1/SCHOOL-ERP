using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SchoolERP.Application.Interfaces;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Notifications;
using SchoolERP.Infrastructure.Services;

namespace SchoolERP.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<AppDbContext>(opts =>
            opts.UseNpgsql(config.GetConnectionString("Default"),
                npg => npg.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName)));

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IStudentService, StudentService>();
        services.AddScoped<IEmployeeService, EmployeeService>();
        services.AddScoped<IAuditService, AuditService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddSingleton<INotificationChannel, WhatsAppChannel>();
        services.AddSingleton<INotificationChannel, EmailChannel>();
        services.AddSingleton<INotificationChannel, SmsChannel>();
        services.AddSingleton<IEmailDeliveryService, EmailDeliveryService>();
        services.AddScoped<IEnquiryService, EnquiryService>();
        services.AddScoped<LeadService>();
        services.AddScoped<RegistrationService>();
        services.AddScoped<AcademicOpsService>();
        services.AddScoped<AttendanceCorrectionService>();
        services.AddScoped<PlatformAdministrationService>();
        services.AddHostedService<CmsScheduledPublishingService>();

        return services;
    }
}
