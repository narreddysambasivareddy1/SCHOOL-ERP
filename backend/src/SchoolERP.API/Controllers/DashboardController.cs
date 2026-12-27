using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Services;

namespace SchoolERP.API.Controllers;

[ApiController]
[Route("api/schools/{schoolId}/dashboard")]
[Authorize(Roles = RoleNames.OfficeDashboard)]
public class DashboardController(AppDbContext db) : ControllerBase
{
    [HttpGet("class-distribution")]
    public async Task<IActionResult> GetClassDistribution(Guid schoolId, [FromQuery] Guid academicYearId, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var distribution = await db.StudentEnrollments
            .Where(e => e.TenantId == tenantId && e.AcademicYearId == academicYearId && e.EffectiveTo == null
                && e.Student!.SchoolId == schoolId)
            .GroupBy(e => e.Class!.Name)
            .Select(g => new { className = g.Key, studentCount = g.Count() })
            .OrderBy(x => x.className)
            .ToListAsync(ct);
        return Ok(distribution);
    }

    [HttpGet]
    public async Task<IActionResult> Get(Guid schoolId, [FromQuery] Guid academicYearId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!StudentAccess.CanViewOfficeDashboard(User)) return Forbid();
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var now = DateTime.UtcNow;

        var studentCount = await db.StudentEnrollments
            .Where(e => e.TenantId == tenantId && e.AcademicYearId == academicYearId
                && e.EffectiveTo == null)
            .Join(db.Students.Where(s => s.SchoolId == schoolId),
                e => e.StudentId, s => s.Id, (e, s) => e)
            .CountAsync(ct);

        var staffCount = await db.Employees
            .CountAsync(e => e.TenantId == tenantId && e.SchoolId == schoolId
                && e.Status == EmployeeStatus.Active, ct);

        var todaySessions = await db.AttendanceSessions
            .Include(s => s.Records)
            .Where(s => s.TenantId == tenantId && s.SchoolId == schoolId && s.Date == today)
            .ToListAsync(ct);

        int totalRecords = todaySessions.SelectMany(s => s.Records).Count();
        int presentRecords = todaySessions.SelectMany(s => s.Records)
            .Count(r => r.Code == AttendanceCode.Present || r.Code == AttendanceCode.Late);
        var todayRecords = todaySessions.SelectMany(s => s.Records).ToList();
        int lateRecords = todayRecords.Count(r => r.Code == AttendanceCode.Late);
        int absentRecords = todayRecords.Count(r => r.Code == AttendanceCode.Absent);
        int leaveRecords = todayRecords.Count(r =>
            r.Code == AttendanceCode.ApprovedLeave || r.Code == AttendanceCode.Excused);
        double attendancePct = totalRecords > 0 ? Math.Round((double)presentRecords / totalRecords * 100, 1) : 0;
        int presentCount = todaySessions.SelectMany(s => s.Records).Count(r => r.Code == AttendanceCode.Present);
        int lateCount = todaySessions.SelectMany(s => s.Records).Count(r => r.Code == AttendanceCode.Late);
        int absentCount = todaySessions.SelectMany(s => s.Records).Count(r => r.Code == AttendanceCode.Absent);
        int excusedCount = todaySessions.SelectMany(s => s.Records).Count(r => r.Code == AttendanceCode.Excused);
        var markedStudentIds = todaySessions.SelectMany(s => s.Records).Select(r => r.StudentId).Distinct().ToHashSet();
        var enrolledStudentCount = await db.StudentEnrollments
            .Where(e => e.TenantId == tenantId && e.AcademicYearId == academicYearId && e.EffectiveTo == null)
            .Join(db.Students.Where(s => s.SchoolId == schoolId),
                e => e.StudentId, s => s.Id, (e, s) => e.StudentId)
            .Distinct()
            .CountAsync(ct);
        int notMarkedCount = Math.Max(0, enrolledStudentCount - markedStudentIds.Count);

        var feeTotal = await db.Payments
            .Where(p => p.TenantId == tenantId && p.SchoolId == schoolId
                && p.Status == PaymentStatus.Successful
                && p.PaidAt.HasValue
                && p.PaidAt.Value.Month == now.Month
                && p.PaidAt.Value.Year == now.Year)
            .SumAsync(p => (decimal?)p.Amount, ct) ?? 0;

        var enquiryNew = await db.Enquiries.CountAsync(e =>
            e.TenantId == tenantId && e.SchoolId == schoolId && e.Status == EnquiryStatus.New, ct);
        var enquiryOpen = await db.Enquiries.CountAsync(e =>
            e.TenantId == tenantId && e.SchoolId == schoolId
            && e.Status != EnquiryStatus.Converted && e.Status != EnquiryStatus.Rejected, ct);

        var from = today.AddDays(-29);
        var week = await db.AttendanceSessions
            .Where(s => s.TenantId == tenantId && s.SchoolId == schoolId && s.Date >= from && s.Date <= today)
            .SelectMany(s => s.Records.Select(r => new { s.Date, r.Code, r.StudentId }))
            .ToListAsync(ct);
        var attendanceTrend = week
            .GroupBy(x => x.Date)
            .OrderBy(g => g.Key)
            .Select(g =>
            {
                var total = g.Count();
                var present = g.Count(x => x.Code == AttendanceCode.Present || x.Code == AttendanceCode.Late);
                return new { date = g.Key, pct = total == 0 ? 0 : Math.Round((double)present / total * 100, 1) };
            })
            .ToList();

        // Year-to-date fee position, worked out per student exactly as the dues report does.
        var yearEnrol = await db.StudentEnrollments
            .Where(e => e.TenantId == tenantId && e.EffectiveTo == null && e.AcademicYearId == academicYearId
                && e.Student!.SchoolId == schoolId && !e.Student.IsDeleted)
            .Select(e => new { e.StudentId, e.ClassId })
            .ToListAsync(ct);
        var scheduledRows = await db.FeeStructures
            .Where(f => f.SchoolId == schoolId && f.TenantId == tenantId && f.AcademicYearId == academicYearId)
            .Select(f => new { f.ClassId, f.Amount })
            .ToListAsync(ct);
        var scheduledByClass = scheduledRows.GroupBy(f => f.ClassId).ToDictionary(g => g.Key, g => g.Sum(x => x.Amount));
        var enrolledIds = yearEnrol.Select(e => e.StudentId).Distinct().ToList();
        var paidRows = await db.Payments
            .Where(p => p.SchoolId == schoolId && p.TenantId == tenantId && p.AcademicYearId == academicYearId
                && p.Status == PaymentStatus.Successful && p.StudentId != null && enrolledIds.Contains(p.StudentId.Value)
                && (p.ReceiptNumber == null || !p.ReceiptNumber.StartsWith("RFE-")))
            .Select(p => new { StudentId = p.StudentId!.Value, p.Amount })
            .ToListAsync(ct);
        var paidByStudent = paidRows.GroupBy(p => p.StudentId).ToDictionary(g => g.Key, g => g.Sum(x => x.Amount));
        decimal feeScheduledYear = 0m, feePaidYear = 0m, feePendingYear = 0m;
        var feePendingStudents = 0;
        foreach (var enrolment in yearEnrol.GroupBy(e => e.StudentId).Select(g => g.First()))
        {
            var scheduledAmount = scheduledByClass.GetValueOrDefault(enrolment.ClassId);
            var paidAmount = paidByStudent.GetValueOrDefault(enrolment.StudentId);
            feeScheduledYear += scheduledAmount;
            feePaidYear += paidAmount;
            feePendingYear += Math.Max(0m, scheduledAmount - paidAmount);
            if (scheduledAmount - paidAmount > 0m) feePendingStudents++;
        }

        // Receipts per month for the last six months, oldest first.
        var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-5);
        var monthRows = await db.Payments
            .Where(p => p.TenantId == tenantId && p.SchoolId == schoolId && p.Status == PaymentStatus.Successful
                && p.PaidAt.HasValue && p.PaidAt.Value >= monthStart)
            .Select(p => new { PaidAt = p.PaidAt!.Value, p.Amount })
            .ToListAsync(ct);
        var monthTotals = monthRows
            .GroupBy(p => new { p.PaidAt.Year, p.PaidAt.Month })
            .ToDictionary(g => (g.Key.Year, g.Key.Month), g => g.Sum(x => x.Amount));
        var feeMonthly = Enumerable.Range(0, 6)
            .Select(i =>
            {
                var monthDate = monthStart.AddMonths(i);
                return new { month = monthDate.ToString("MMM"), amount = monthTotals.GetValueOrDefault((monthDate.Year, monthDate.Month)) };
            })
            .ToList();

        // Students whose attendance over the last 30 days is below 75% (at least 5 marked days on record).
        var lowAttendanceStudents = week
            .GroupBy(x => x.StudentId)
            .Count(g =>
            {
                var marked = g.Count();
                var presentDays = g.Count(x => x.Code == AttendanceCode.Present || x.Code == AttendanceCode.Late);
                return marked >= 5 && (double)presentDays / marked * 100 < 75;
            });

        // Seats across all sections, for the "students vs capacity" bar.
        var seatCapacity = await db.Sections
            .Where(x => x.TenantId == tenantId && x.Class!.SchoolId == schoolId)
            .SumAsync(x => (int?)x.Capacity, ct) ?? 0;

        // Lessons running right now, in the school's own time zone.
        var schoolZone = await db.Schools.Where(x => x.Id == schoolId).Select(x => x.TimeZone).FirstOrDefaultAsync(ct);
        DateTime localNow;
        try { localNow = TimeZoneInfo.ConvertTimeFromUtc(now, TimeZoneInfo.FindSystemTimeZoneById(schoolZone ?? "Asia/Kolkata")); }
        catch { localNow = now; }
        var localDay = AcademicOpsService.IsoDay(DateOnly.FromDateTime(localNow));
        var localTime = TimeOnly.FromDateTime(localNow);
        var liveClasses = await db.TimetableSlots.CountAsync(x =>
            x.TenantId == tenantId && x.SchoolId == schoolId && x.AcademicYearId == academicYearId
            && x.DayOfWeek == localDay && x.Period!.StartTime <= localTime && x.Period.EndTime > localTime, ct);

        return Ok(new
        {
            studentCount,
            staffCount,
            attendancePct,
            attendanceMarked = totalRecords > 0,
            presentCount,
            lateCount,
            absentCount,
            excusedCount,
            notMarkedCount,
            enrolledStudentCount,
            attendanceBreakdown = new
            {
                present = todayRecords.Count(r => r.Code == AttendanceCode.Present),
                late = lateRecords,
                absent = absentRecords,
                leave = leaveRecords
            },
            feeCollectedThisMonth = feeTotal,
            feeScheduledYear,
            feePaidYear,
            feePendingYear,
            feePendingStudents,
            seatCapacity,
            liveClasses,
            lowAttendanceStudents,
            feeMonthly,
            enquiryNew,
            enquiryOpen,
            attendanceTrend
        });
    }
}
