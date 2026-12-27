using System.Reflection;
using FluentAssertions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Controllers;
using SchoolERP.Application.DTOs;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Services;
using Xunit;

namespace SchoolERP.Tests.Unit;

public class RegistrationServiceTests
{
    [Fact]
    public async Task Create_RejectsAnotherSchoolClass_AndDuplicate_AndFeeUsesSavedAmount()
    {
        var db = NewDb();
        var tenant = Guid.NewGuid();
        var school = Guid.NewGuid();
        var year = Guid.NewGuid();
        var cls = Guid.NewGuid();
        var section = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Name = "T", Slug = "t" });
        db.Schools.Add(new School { Id = school, TenantId = tenant, Name = "S" });
        db.AcademicYears.Add(new AcademicYear { Id = year, TenantId = tenant, SchoolId = school, Name = "2026-27", StartDate = new DateOnly(2026, 6, 1), EndDate = new DateOnly(2027, 3, 31) });
        db.Classes.Add(new Class { Id = cls, TenantId = tenant, SchoolId = school, Name = "Grade 1" });
        db.Sections.Add(new Section { Id = section, TenantId = tenant, ClassId = cls, Name = "A", Capacity = 30 });
        await db.SaveChangesAsync();
        var svc = new RegistrationService(db, new AuditService(db));
        var req = new CreateRegistrationRequest(year, "Asha", "Rao", new DateOnly(2016, 1, 2), "Female", cls, section, "Meera Rao", "9876543210", null, "Mother", 1500);

        var foreign = () => svc.CreateAsync(school, tenant, req with { PreferredClassId = Guid.NewGuid() }, "admin", CancellationToken.None);
        await foreign.Should().ThrowAsync<InvalidOperationException>().WithMessage("*does not belong*");

        var created = await svc.CreateAsync(school, tenant, req, "admin", CancellationToken.None);
        var id = (Guid)created.GetType().GetProperty("Id")!.GetValue(created)!;
        var duplicate = () => svc.CreateAsync(school, tenant, req, "admin", CancellationToken.None);
        await duplicate.Should().ThrowAsync<InvalidOperationException>().WithMessage("*already exists*");

        var wrongAmount = () => svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(10, "Cash"), "admin", CancellationToken.None);
        await wrongAmount.Should().ThrowAsync<InvalidOperationException>().WithMessage("*saved registration fee*");
        (await db.StudentRegistrations.SingleAsync()).FeePaid.Should().BeFalse();

        var paid = await svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(1500, "Cash"), "admin", CancellationToken.None);
        paid.GetType().GetProperty("RegistrationFeeAmount")!.GetValue(paid).Should().Be(1500m);
        var again = () => svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(1500, "Cash"), "admin", CancellationToken.None);
        await again.Should().ThrowAsync<InvalidOperationException>().WithMessage("*already been collected*");

        var otherTenant = () => svc.PayFeeAsync(school, Guid.NewGuid(), id, new PayRegistrationFeeRequest(1500, "Cash"), "admin", CancellationToken.None);
        await otherTenant.Should().ThrowAsync<InvalidOperationException>().WithMessage("*not found*");

        var zero = () => svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(0, "Cash"), "admin", CancellationToken.None);
        await zero.Should().ThrowAsync<InvalidOperationException>().WithMessage("*already been collected*");
    }

    [Fact]
    public async Task Summary_AndList_UseStoredRows_AndRejectANonPositivePayment()
    {
        var db = NewDb();
        var tenant = Guid.NewGuid();
        var school = Guid.NewGuid();
        var year = Guid.NewGuid();
        var cls = Guid.NewGuid();
        var section = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Name = "T", Slug = "t3" });
        db.Schools.Add(new School { Id = school, TenantId = tenant, Name = "S" });
        db.AcademicYears.Add(new AcademicYear { Id = year, TenantId = tenant, SchoolId = school, Name = "2026-27", StartDate = new DateOnly(2026, 6, 1), EndDate = new DateOnly(2027, 3, 31) });
        db.Classes.Add(new Class { Id = cls, TenantId = tenant, SchoolId = school, Name = "Grade 1" });
        db.Sections.Add(new Section { Id = section, TenantId = tenant, ClassId = cls, Name = "A", Capacity = 30 });
        await db.SaveChangesAsync();
        var svc = new RegistrationService(db, new AuditService(db));
        var req = new CreateRegistrationRequest(year, "Nila", "Das", new DateOnly(2016, 3, 3), "Female", cls, section, "Ravi Das", "9000011111", null, "Father", 500);
        var created = await svc.CreateAsync(school, tenant, req, "admin", CancellationToken.None);
        var id = (Guid)created.GetType().GetProperty("Id")!.GetValue(created)!;

        var negative = () => svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(-5, "Cash"), "admin", CancellationToken.None);
        await negative.Should().ThrowAsync<InvalidOperationException>().WithMessage("*greater than zero*");

        var page = await svc.ListAsync(school, tenant, "Nila", year, cls, null, null, null, null, null, "name", false, 1, 20, CancellationToken.None);
        page.GetType().GetProperty("total")!.GetValue(page).Should().Be(1);
        var detail = await svc.GetAsync(school, tenant, id, CancellationToken.None);
        var checklist = (System.Collections.IEnumerable)detail.GetType().GetProperty("checklist")!.GetValue(detail)!;
        checklist.Cast<object>().Should().HaveCount(3);
    }

    [Fact]
    public async Task RejectDocument_RecordsReviewer_AndKeepsItUnverified()
    {
        var db = NewDb();
        var tenant = Guid.NewGuid();
        var school = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Name = "T", Slug = "t2" });
        db.Schools.Add(new School { Id = school, TenantId = tenant, Name = "S" });
        var registration = new StudentRegistration
        {
            TenantId = tenant, SchoolId = school, AcademicYearId = Guid.NewGuid(), RegistrationNumber = "REG-1",
            FirstName = "A", LastName = "B", DateOfBirth = new DateOnly(2015, 1, 1), GuardianName = "G", GuardianPhone = "9000000000", RegistrationFeeAmount = 100
        };
        db.StudentRegistrations.Add(registration);
        var doc = new StudentDocument { TenantId = tenant, SchoolId = school, RegistrationId = registration.Id, Kind = StudentDocumentKind.Identity, FileName = "id.pdf" };
        db.StudentDocuments.Add(doc);
        await db.SaveChangesAsync();
        var svc = new RegistrationService(db, new AuditService(db));

        var shortReason = () => svc.RejectDocumentAsync(school, tenant, doc.Id, "no", "officer", CancellationToken.None);
        await shortReason.Should().ThrowAsync<InvalidOperationException>();
        await svc.RejectDocumentAsync(school, tenant, doc.Id, "Photo is unreadable", "officer", CancellationToken.None);

        var saved = await db.StudentDocuments.SingleAsync();
        saved.Verified.Should().BeFalse();
        saved.VerifiedBy.Should().Be("officer");
        saved.VerifiedAt.Should().NotBeNull();
        saved.ReviewNote.Should().Be("Photo is unreadable");
        (await db.AuditEvents.AnyAsync(a => a.Action == "RegistrationDocumentRejected")).Should().BeTrue();
    }

    [Fact]
    public async Task Fee_IsPostedToTheLedger_AndRemainsAfterCancellation()
    {
        var (db, school, tenant, year, cls, section) = await Seed();
        var svc = new RegistrationService(db, new AuditService(db));
        var created = await svc.CreateAsync(school, tenant, Request(year, cls, section, "Leela", "9000002222", 800), "cashier", CancellationToken.None);
        var id = IdOf(created);

        await svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(800, "UPI"), "cashier", CancellationToken.None);
        var payment = await db.Payments.SingleAsync();
        payment.Amount.Should().Be(800m);
        payment.Method.Should().Be("UPI");
        payment.ReceiptNumber.Should().StartWith("RFE-");
        payment.Status.Should().Be(PaymentStatus.Successful);
        payment.StudentId.Should().BeNull();
        payment.CreatedBy.Should().Be("cashier");

        await svc.CancelAsync(school, tenant, id, "officer", CancellationToken.None);
        (await db.Payments.CountAsync()).Should().Be(1);
        (await db.StudentRegistrations.SingleAsync()).FeeReceiptNumber.Should().Be(payment.ReceiptNumber);
        (await db.AuditEvents.AnyAsync(a => a.Action == "RegistrationCancelled")).Should().BeTrue();
    }

    [Fact]
    public async Task Confirm_RequiresVerifiedDocuments_AndDoesNotCreateASecondStudentOrPayment()
    {
        var (db, school, tenant, year, cls, section) = await Seed();
        var svc = new RegistrationService(db, new AuditService(db));
        var created = await svc.CreateAsync(school, tenant, Request(year, cls, section, "Kabir", "9000003333", 1200), "officer", CancellationToken.None);
        var id = IdOf(created);
        await svc.PayFeeAsync(school, tenant, id, new PayRegistrationFeeRequest(1200, "Cash"), "officer", CancellationToken.None);

        var blocked = () => svc.ConfirmAsync(school, tenant, id, "officer", CancellationToken.None);
        await blocked.Should().ThrowAsync<InvalidOperationException>().WithMessage("*Photo (Missing)*Identity (Missing)*TransferCertificate (Missing)*");
        (await db.Students.CountAsync()).Should().Be(0);

        foreach (var kind in new[] { StudentDocumentKind.Photo, StudentDocumentKind.Identity, StudentDocumentKind.TransferCertificate })
            db.StudentDocuments.Add(new StudentDocument { TenantId = tenant, SchoolId = school, RegistrationId = id, Kind = kind, FileName = kind + ".pdf" });
        await db.SaveChangesAsync();
        var pending = () => svc.ConfirmAsync(school, tenant, id, "officer", CancellationToken.None);
        await pending.Should().ThrowAsync<InvalidOperationException>().WithMessage("*Pending*");

        foreach (var doc in await db.StudentDocuments.Where(d => d.RegistrationId == id).ToListAsync())
            await svc.VerifyDocumentAsync(school, tenant, doc.Id, "officer", CancellationToken.None);

        var confirmed = await svc.ConfirmAsync(school, tenant, id, "officer", CancellationToken.None);
        var studentId = (Guid)confirmed.GetType().GetProperty("studentId")!.GetValue(confirmed)!;
        var again = await svc.ConfirmAsync(school, tenant, id, "officer", CancellationToken.None);
        ((Guid)again.GetType().GetProperty("studentId")!.GetValue(again)!).Should().Be(studentId);
        (await db.Students.CountAsync()).Should().Be(1);
        (await db.Payments.CountAsync()).Should().Be(1);
        (await db.Payments.SingleAsync()).StudentId.Should().Be(studentId);
        (await db.StudentGuardians.CountAsync()).Should().Be(1);
        (await db.StudentEnrollments.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Summary_List_AndEdit_StayInsideTheSchoolYear()
    {
        var (db, school, tenant, year, cls, section) = await Seed();
        var otherYear = Guid.NewGuid();
        db.AcademicYears.Add(new AcademicYear { Id = otherYear, TenantId = tenant, SchoolId = school, Name = "2027-28", StartDate = new DateOnly(2027, 6, 1), EndDate = new DateOnly(2028, 3, 31) });
        await db.SaveChangesAsync();
        var svc = new RegistrationService(db, new AuditService(db));
        await svc.CreateAsync(school, tenant, Request(year, cls, section, "Asha", "9000004444", 100), "admin", CancellationToken.None);
        var second = await svc.CreateAsync(school, tenant, Request(year, cls, section, "Dev", "9000005555", 100), "admin", CancellationToken.None);
        await svc.CreateAsync(school, tenant, Request(otherYear, cls, section, "Other", "9000006666", 100), "admin", CancellationToken.None);

        var summary = await svc.SummaryAsync(school, tenant, year, CancellationToken.None);
        summary.GetType().GetProperty("total")!.GetValue(summary).Should().Be(2);
        ((System.Collections.IEnumerable)summary.GetType().GetProperty("funnel")!.GetValue(summary)!).Cast<object>().Should().NotBeEmpty();
        ((System.Collections.IEnumerable)summary.GetType().GetProperty("trend")!.GetValue(summary)!).Cast<object>().Should().HaveCount(14);

        var page = await svc.ListAsync(school, tenant, "Dev", year, cls, null, null, "unpaid", null, "Registered", "name", false, 1, 1, CancellationToken.None);
        page.GetType().GetProperty("total")!.GetValue(page).Should().Be(1);
        var broad = await svc.ListAsync(school, tenant, null, year, null, null, null, null, null, null, "created", true, 1, 1, CancellationToken.None);
        broad.GetType().GetProperty("total")!.GetValue(broad).Should().Be(2);

        var id = IdOf(second);
        await svc.UpdateAsync(school, tenant, id, Request(year, cls, section, "Deven", "9000005555", 100), "admin", CancellationToken.None);
        var detail = await svc.GetAsync(school, tenant, id, CancellationToken.None);
        detail.GetType().GetProperty("FirstName")!.GetValue(detail).Should().Be("Deven");
        ((System.Collections.IEnumerable)detail.GetType().GetProperty("documentBlockers")!.GetValue(detail)!).Cast<object>().Should().HaveCount(3);
    }

    [Fact]
    public void AdmissionActions_AreLimitedToAdmissionAuthority()
    {
        RolesOf(nameof(RegistrationsController.Confirm)).Should().Be("SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,AdmissionOfficer");
        RolesOf(nameof(RegistrationsController.Cancel)).Should().Be("SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,AdmissionOfficer");
        RolesOf(nameof(RegistrationsController.Verify)).Should().Be("SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,AdmissionOfficer");
        RolesOf(nameof(RegistrationsController.RejectDocument)).Should().Be("SchoolAdmin,OrganizationAdmin,PlatformSuperAdmin,AdmissionOfficer");
        var desk = typeof(RegistrationsController).GetCustomAttribute<AuthorizeAttribute>()!.Roles;
        desk.Should().Contain("FrontOffice");
        desk.Should().NotContain("Teacher");
    }

    [Fact]
    public async Task Import_MapsGuardianNameAndPhone_AndRejectsAShortPhone()
    {
        var (db, school, tenant, year, cls, section) = await Seed();
        var svc = new RegistrationService(db, new AuditService(db));
        var csv = "firstName,lastName,dateOfBirth,className,sectionName,rollNumber,guardianName,guardianPhone\nAarav,Mehta,2014-06-12,Grade 1,A,1,Priya Mehta,9876543210\n";
        var saved = await svc.CommitImportAsync(school, tenant, year, csv, "admin", CancellationToken.None);
        saved.GetType().GetProperty("imported")!.GetValue(saved).Should().Be(1);
        var guardian = await db.Guardians.SingleAsync();
        guardian.FirstName.Should().Be("Priya");
        guardian.LastName.Should().Be("Mehta");
        guardian.Phone.Should().Be("9876543210");
        (await db.StudentGuardians.CountAsync()).Should().Be(1);

        var bad = csv.Replace("9876543210", "12345");
        var preview = await svc.PreviewImportAsync(school, tenant, year, bad, CancellationToken.None);
        preview.GetType().GetProperty("errors")!.GetValue(preview).Should().Be(1);
        var commit = () => svc.CommitImportAsync(school, tenant, year, bad, "admin", CancellationToken.None);
        await commit.Should().ThrowAsync<InvalidOperationException>().WithMessage("*No rows were imported*");
    }

    private static string? RolesOf(string method) =>
        typeof(RegistrationsController).GetMethod(method)!.GetCustomAttribute<AuthorizeAttribute>()!.Roles;

    private static Guid IdOf(object created) => (Guid)created.GetType().GetProperty("Id")!.GetValue(created)!;

    private static CreateRegistrationRequest Request(Guid year, Guid cls, Guid section, string first, string phone, decimal fee) =>
        new(year, first, "Rao", new DateOnly(2016, 1, 2), "Female", cls, section, "Meera Rao", phone, null, "Mother", fee);

    private static async Task<(AppDbContext Db, Guid School, Guid Tenant, Guid Year, Guid Class, Guid Section)> Seed()
    {
        var db = NewDb();
        var tenant = Guid.NewGuid();
        var school = Guid.NewGuid();
        var year = Guid.NewGuid();
        var cls = Guid.NewGuid();
        var section = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Name = "T", Slug = "t" + tenant.ToString("N")[..6] });
        db.Schools.Add(new School { Id = school, TenantId = tenant, Name = "S" });
        db.AcademicYears.Add(new AcademicYear { Id = year, TenantId = tenant, SchoolId = school, Name = "2026-27", StartDate = new DateOnly(2026, 6, 1), EndDate = new DateOnly(2027, 3, 31) });
        db.Classes.Add(new Class { Id = cls, TenantId = tenant, SchoolId = school, Name = "Grade 1" });
        db.Sections.Add(new Section { Id = section, TenantId = tenant, ClassId = cls, Name = "A", Capacity = 30 });
        await db.SaveChangesAsync();
        return (db, school, tenant, year, cls, section);
    }

    private static AppDbContext NewDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        return new AppDbContext(options);
    }
}
