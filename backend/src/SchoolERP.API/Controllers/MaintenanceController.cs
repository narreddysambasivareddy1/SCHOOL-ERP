using System.ComponentModel;
using System.Data.Common;
using System.Diagnostics;
using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.Application.Interfaces;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record ResetRequest(string? Mode, string? Confirm);
public record SampleSchoolRequest(string? Confirm);

/// <summary>
/// Wipes sample data so the system can be shown fresh, or cleared for a real school.
/// Safety rules: switched off unless ALLOW_DATA_RESET=true, refuses when the database holds more than one
/// organization, needs a typed phrase, and always takes a pg_dump backup first. If the backup fails
/// nothing is changed.
/// </summary>
[ApiController]
[Route("api/maintenance")]
[Authorize(Roles = "SchoolAdmin,OrganizationAdmin")]
public partial class MaintenanceController(
    AppDbContext db, IConfiguration config, IAuditService audit, ILogger<MaintenanceController> log) : ControllerBase
{
    private const string DemoPhrase = "RESET DEMO DATA";
    private const string EmptyPhrase = "CLEAR ALL DATA";
    private const string SamplePhrase = "LOAD SAMPLE SCHOOL";

    // Tables that stay when the data is cleared but the school, branches and admin logins are kept.
    private static readonly string[] KeepWhenEmpty =
    [
        "__EFMigrationsHistory", "Tenants", "Schools", "Campuses", "Roles", "Users", "UserRoles",
        "AcademicYears", "SchoolAcademicSettings", "PlatformAdmins", "PlatformSettings", "SubscriptionPlans",
        "OrganizationSubscriptions", "PlatformAuditLogs", "IntegrationSettings", "CmsBrandings"
    ];

    private bool Enabled => config.GetValue<bool>("Maintenance:AllowReset");
    private string BackupDir => config["Maintenance:BackupDir"] is { Length: > 0 } d ? d : Path.Combine(AppContext.BaseDirectory, "backups");

    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken ct)
    {
        var tenants = await db.Tenants.IgnoreQueryFilters().CountAsync(ct);
        return Ok(new
        {
            enabled = Enabled,
            singleOrganization = tenants == 1,
            demoPhrase = DemoPhrase,
            emptyPhrase = EmptyPhrase,
            samplePhrase = SamplePhrase,
            backups = ListBackups()
        });
    }

    [HttpGet("backups/{name}")]
    public IActionResult DownloadBackup(string name)
    {
        if (!BackupName().IsMatch(name) || Path.GetFileName(name) != name) return BadRequest(new { error = "Invalid file name." });
        var path = Path.Combine(BackupDir, name);
        if (!System.IO.File.Exists(path)) return NotFound();
        return PhysicalFile(path, "application/octet-stream", name);
    }

    [HttpPost("reset")]
    public async Task<IActionResult> Reset([FromBody] ResetRequest req, CancellationToken ct)
    {
        if (!Enabled)
            return StatusCode(403, new { error = "Data reset is switched off on this server. Set ALLOW_DATA_RESET=true in the .env file and restart the API to allow it." });
        var mode = req.Mode?.Trim().ToLowerInvariant();
        if (mode is not ("demo" or "empty")) return BadRequest(new { error = "Choose what to do." });
        var phrase = mode == "demo" ? DemoPhrase : EmptyPhrase;
        if (!string.Equals(req.Confirm?.Trim(), phrase, StringComparison.Ordinal))
            return BadRequest(new { error = $"Type {phrase} exactly to confirm." });
        if (await db.Tenants.IgnoreQueryFilters().CountAsync(ct) != 1)
            return BadRequest(new { error = "This database holds more than one organization. A reset would delete other customers' data, so it is refused." });

        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? "unknown";

        // 1. Backup. Nothing is touched unless this succeeds.
        string backup;
        try { backup = await BackupAsync(ct); }
        catch (Win32Exception)
        {
            return StatusCode(500, new { error = "The backup tool (pg_dump) is not installed in the API container, so nothing was changed. Rebuild the API image: docker compose up -d --build api." });
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Backup before data reset failed");
            return StatusCode(500, new { error = "The backup failed, so nothing was changed. See the API log for the reason." });
        }

        // 2. Decide which tables to empty.
        var tables = await db.Database
            .SqlQueryRaw<string>("SELECT table_name AS \"Value\" FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'")
            .ToListAsync(ct);
        var keep = mode == "demo"
            ? new[] { "__EFMigrationsHistory" }
            : KeepWhenEmpty;
        var wipe = tables.Where(t => !keep.Contains(t, StringComparer.OrdinalIgnoreCase)).ToList();
        if (wipe.Count == 0) return BadRequest(new { error = "No tables to clear.", backup });

        // TRUNCATE ... CASCADE also empties tables that point at a wiped table, so make sure no kept table does.
        var links = await db.Database.SqlQueryRaw<string>(
            "SELECT cl.relname || '>' || rf.relname AS \"Value\" FROM pg_constraint c " +
            "JOIN pg_class cl ON cl.oid = c.conrelid JOIN pg_class rf ON rf.oid = c.confrelid " +
            "JOIN pg_namespace n ON n.oid = cl.relnamespace WHERE c.contype = 'f' AND n.nspname = 'public'").ToListAsync(ct);
        var clash = links.Select(l => l.Split('>'))
            .Where(p => p.Length == 2 && keep.Contains(p[0], StringComparer.OrdinalIgnoreCase) && wipe.Contains(p[1], StringComparer.OrdinalIgnoreCase))
            .Select(p => $"{p[0]} -> {p[1]}").ToList();
        if (clash.Count > 0)
        {
            log.LogError("Data clear refused, kept tables depend on cleared ones: {Clash}", string.Join(", ", clash));
            return BadRequest(new { error = "This database layout cannot be cleared safely in 'keep school and logins' mode. Use the demo reset instead. Nothing was changed.", backup });
        }

        // 3. Wipe inside one transaction: all or nothing.
        var sql = "TRUNCATE TABLE " + string.Join(", ", wipe.Select(t => "\"" + t.Replace("\"", "\"\"") + "\"")) + " RESTART IDENTITY CASCADE";
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.Database.ExecuteSqlRawAsync(sql, ct);
            if (mode == "empty")
            {
                // Sample teacher, student and parent logins point at people that no longer exist; keep only administrators.
                await db.Database.ExecuteSqlRawAsync(
                    "DELETE FROM \"UserRoles\" WHERE \"UserId\" IN (SELECT u.\"Id\" FROM \"Users\" u WHERE NOT EXISTS " +
                    "(SELECT 1 FROM \"UserRoles\" ur JOIN \"Roles\" r ON r.\"Id\" = ur.\"RoleId\" " +
                    "WHERE ur.\"UserId\" = u.\"Id\" AND r.\"Name\" IN ('SchoolAdmin','OrganizationAdmin','CampusAdmin')))", ct);
                await db.Database.ExecuteSqlRawAsync(
                    "DELETE FROM \"Users\" WHERE \"Id\" NOT IN (SELECT \"UserId\" FROM \"UserRoles\")", ct);
            }
            await tx.CommitAsync(ct);
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Data reset failed and was rolled back");
            return StatusCode(500, new { error = "The reset failed and was rolled back. Your data is unchanged.", backup });
        }

        // 4. Afterwards.
        db.ChangeTracker.Clear();
        if (mode == "demo")
        {
            try { await DbSeeder.SeedAsync(db); }
            catch (Exception ex)
            {
                log.LogError(ex, "Sample data could not be loaded after reset");
                return StatusCode(500, new { error = "The data was cleared but the sample data could not be loaded. Restart the API (docker compose restart api) and it will load it again.", backup });
            }
            return Ok(new { mode, backup, logout = true, message = "Fresh sample data is loaded. Sign in again with the demo accounts." });
        }

        await audit.LogAsync(tenantId, actor, "DataCleared", "Database", null, newValues: new { mode, backup });
        return Ok(new { mode, backup, logout = false, message = "All school data was cleared. The school, branches and administrator logins were kept." });
    }

    /// <summary>
    /// Adds invented sample data for Nursery to Grade 10 (students, staff, attendance, exams, fees and so on) next to
    /// whatever already exists. Nothing is deleted. A backup is taken first; if it fails nothing is changed.
    /// </summary>
    [HttpPost("sample-school")]
    public async Task<IActionResult> LoadSampleSchool([FromBody] SampleSchoolRequest req, CancellationToken ct)
    {
        if (!Enabled)
            return StatusCode(403, new { error = "This is switched off on this server. Set ALLOW_DATA_RESET=true in the .env file and restart the API to allow it." });
        if (!string.Equals(req.Confirm?.Trim(), SamplePhrase, StringComparison.Ordinal))
            return BadRequest(new { error = $"Type {SamplePhrase} exactly to confirm." });
        if (await db.Tenants.IgnoreQueryFilters().CountAsync(ct) != 1)
            return BadRequest(new { error = "This database holds more than one organization, so sample data is refused." });

        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? "unknown";
        var schoolId = Guid.TryParse(User.FindFirstValue("sid"), out var sid)
            ? sid
            : await db.Schools.Where(s => s.TenantId == tenantId).OrderBy(s => s.CreatedAt).Select(s => s.Id).FirstOrDefaultAsync(ct);
        if (schoolId == Guid.Empty) return BadRequest(new { error = "No school was found." });

        string backup;
        try { backup = await BackupAsync(ct); }
        catch (Win32Exception)
        {
            return StatusCode(500, new { error = "The backup tool (pg_dump) is not installed in the API container, so nothing was changed. Rebuild the API image: docker compose up -d --build api" });
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Backup before loading sample school failed");
            return StatusCode(500, new { error = "The backup failed, so nothing was changed. See the API log for the reason." });
        }

        string summary;
        try { summary = await DbSeeder.SeedSampleSchoolAsync(db, tenantId, schoolId, force: true); }
        catch (Exception ex)
        {
            db.ChangeTracker.Clear();
            log.LogError(ex, "Loading sample school failed");
            return StatusCode(500, new { error = "The sample school could not be loaded. Your backup is kept.", backup });
        }

        await audit.LogAsync(tenantId, actor, "SampleSchoolLoaded", "Database", null, newValues: new { backup, summary });
        return Ok(new { backup, message = summary });
    }

    private async Task<string> BackupAsync(CancellationToken ct)
    {
        var cs = new DbConnectionStringBuilder { ConnectionString = config.GetConnectionString("Default") ?? "" };
        string Part(string key, string fallback) => cs.TryGetValue(key, out var v) && v is string s && s.Length > 0 ? s : fallback;
        Directory.CreateDirectory(BackupDir);
        var name = $"schoolerp-before-reset-{DateTime.UtcNow:yyyy-MM-dd_HHmmss}.dump";
        var path = Path.Combine(BackupDir, name);

        var psi = new ProcessStartInfo("pg_dump") { RedirectStandardError = true, UseShellExecute = false };
        foreach (var a in new[]
                 {
                     "-h", Part("Host", "db"), "-p", Part("Port", "5432"), "-U", Part("Username", "schoolerp"),
                     "-d", Part("Database", "schoolerp"), "-Fc", "-f", path
                 })
            psi.ArgumentList.Add(a);
        psi.Environment["PGPASSWORD"] = Part("Password", "");

        using var process = Process.Start(psi) ?? throw new InvalidOperationException("pg_dump could not be started.");
        var stderr = await process.StandardError.ReadToEndAsync(ct);
        await process.WaitForExitAsync(ct);
        if (process.ExitCode != 0 || !System.IO.File.Exists(path) || new FileInfo(path).Length == 0)
        {
            try { System.IO.File.Delete(path); } catch (IOException) { }
            log.LogError("pg_dump exited with {Code}: {Error}", process.ExitCode, stderr);
            throw new InvalidOperationException("pg_dump failed.");
        }
        return name;
    }

    private IEnumerable<object> ListBackups()
    {
        if (!Directory.Exists(BackupDir)) return [];
        return new DirectoryInfo(BackupDir).GetFiles("*.dump")
            .OrderByDescending(f => f.CreationTimeUtc).Take(10)
            .Select(f => (object)new { name = f.Name, sizeBytes = f.Length, createdAt = f.CreationTimeUtc }).ToList();
    }

    [GeneratedRegex(@"^[A-Za-z0-9_.\-]+\.dump$")]
    private static partial Regex BackupName();
}
