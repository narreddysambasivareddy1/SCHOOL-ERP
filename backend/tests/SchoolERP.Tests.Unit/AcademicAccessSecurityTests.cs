using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using SchoolERP.API.Authorization;
using SchoolERP.API.Controllers;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Services;
using Xunit;

namespace SchoolERP.Tests.Unit;

public class AcademicAccessSecurityTests
{
    private readonly Mock<IAuditService> _audit = new();
    private readonly Mock<INotificationService> _notifications = new();

    public AcademicAccessSecurityTests()
    {
        _audit.Setup(a => a.LogAsync(
                It.IsAny<Guid>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(),
                It.IsAny<string?>(), It.IsAny<object?>(), It.IsAny<object?>(), It.IsAny<string?>()))
            .Returns(Task.CompletedTask);
        _notifications.Setup(n => n.DispatchAsync(It.IsAny<NotificationDispatchRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(0);
    }

    [Fact]
    public async Task Teacher_CannotCreateHomework_ForAnotherTeachersAssignment()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Homework(db, g.TenantId, g.OtherTeacherUserId, "Teacher");

        var result = await controller.Create(g.SchoolId, HomeworkRequest(g.AssignmentId), CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        (await db.Homeworks.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Teacher_CanCreateHomework_ForOwnAssignment()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Homework(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.Create(g.SchoolId, HomeworkRequest(g.AssignmentId), CancellationToken.None);

        result.Should().BeOfType<CreatedAtActionResult>();
        (await db.Homeworks.CountAsync(h => h.SchoolId == g.SchoolId && h.TenantId == g.TenantId)).Should().Be(1);
    }

    [Fact]
    public async Task Teacher_CannotCreateHomework_WhenAssignmentIsOutsideSchool()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Homework(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.Create(g.SchoolId, HomeworkRequest(g.OtherSchoolAssignmentId), CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        (await db.Homeworks.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task SchoolAdmin_CanCreateHomework_ForTeacherAssignmentInSchool()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Homework(db, g.TenantId, g.AdminUserId, "SchoolAdmin");

        var result = await controller.Create(g.SchoolId, HomeworkRequest(g.AssignmentId), CancellationToken.None);

        result.Should().BeOfType<CreatedAtActionResult>();
    }

    [Fact]
    public async Task Student_SeesOnlyHomework_ForEnrolledSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.Homeworks.AddRange(
            PublishedHomework(g, g.AssignmentId, "Own section"),
            PublishedHomework(g, g.OtherSectionAssignmentId, "Other section"));
        await db.SaveChangesAsync();
        var controller = Homework(db, g.TenantId, g.StudentUserId, "Student");

        var result = await controller.GetAll(g.SchoolId, null, CancellationToken.None);

        var json = JsonSerializer.Serialize(((OkObjectResult)result).Value);
        json.Should().Contain("Own section");
        json.Should().NotContain("Other section");
    }

    [Fact]
    public async Task Student_CannotSubmitHomework_ForAnotherSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var homework = PublishedHomework(g, g.OtherSectionAssignmentId, "Other section");
        db.Homeworks.Add(homework);
        await db.SaveChangesAsync();
        var controller = Homework(db, g.TenantId, g.StudentUserId, "Student");

        var result = await controller.Submit(g.SchoolId, homework.Id, CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        (await db.HomeworkSubmissions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task StudentAndParent_CannotReadUnpublishedExaminations()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.Examinations.AddRange(
            new Examination { TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId, Name = "Draft paper", IsPublished = false },
            new Examination { TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId, Name = "Published paper", IsPublished = true });
        await db.SaveChangesAsync();
        var draft = await db.Examinations.SingleAsync(e => e.Name == "Draft paper");

        var studentList = await Exams(db, g.TenantId, g.StudentUserId, "Student").GetAll(g.SchoolId, g.YearId, CancellationToken.None);
        var parentList = await Exams(db, g.TenantId, g.ParentUserId, "Parent").GetAll(g.SchoolId, g.YearId, CancellationToken.None);
        var studentResult = await Exams(db, g.TenantId, g.StudentUserId, "Student")
            .GetStudentResults(g.SchoolId, draft.Id, g.StudentId, CancellationToken.None);
        var parentResult = await Exams(db, g.TenantId, g.ParentUserId, "Parent")
            .GetStudentResults(g.SchoolId, draft.Id, g.StudentId, CancellationToken.None);

        JsonSerializer.Serialize(((OkObjectResult)studentList).Value).Should().NotContain("Draft paper").And.Contain("Published paper");
        JsonSerializer.Serialize(((OkObjectResult)parentList).Value).Should().NotContain("Draft paper");
        studentResult.Should().BeOfType<ForbidResult>();
        parentResult.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Teacher_StillReceivesUnpublishedExaminations()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.Examinations.Add(new Examination
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId, Name = "Draft paper", IsPublished = false
        });
        await db.SaveChangesAsync();

        var result = await Exams(db, g.TenantId, g.TeacherUserId, "Teacher").GetAll(g.SchoolId, g.YearId, CancellationToken.None);

        JsonSerializer.Serialize(((OkObjectResult)result).Value).Should().Contain("Draft paper");
    }

    [Fact]
    public async Task CreateExam_RejectsAcademicYearFromAnotherSchool()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Exams(db, g.TenantId, g.AdminUserId, "SchoolAdmin");

        var result = await controller.Create(g.SchoolId, new CreateExamRequest("Term", "1", g.OtherYearId), CancellationToken.None);

        result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Examinations.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Teacher_CannotEnterMarks_OutsideAssignedSubjectAndSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = await AddDraftExam(db, g);
        var controller = Exams(db, g.TenantId, g.TeacherUserId, "Teacher");

        var wrongSubject = await controller.EnterMarks(g.SchoolId, exam.Id, [Mark(g.StudentId, g.OtherSubjectId)], CancellationToken.None);
        var otherStudent = await controller.EnterMarks(g.SchoolId, exam.Id, [Mark(g.OtherStudentId, g.SubjectId)], CancellationToken.None);

        wrongSubject.Should().BeOfType<ForbidResult>();
        otherStudent.Should().BeOfType<ForbidResult>();
        (await db.MarkEntries.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Teacher_CanEnterMarks_ForAssignedSubjectAndSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = await AddDraftExam(db, g);
        var controller = Exams(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.EnterMarks(g.SchoolId, exam.Id, [Mark(g.StudentId, g.SubjectId)], CancellationToken.None);

        result.Should().BeOfType<OkObjectResult>();
        (await db.MarkEntries.CountAsync(m => m.TenantId == g.TenantId && m.StudentId == g.StudentId)).Should().Be(1);
    }

    [Fact]
    public async Task EnterMarks_RejectsStudentNotEnrolledInExamYear()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = await AddDraftExam(db, g);
        var controller = Exams(db, g.TenantId, g.AdminUserId, "SchoolAdmin");

        var result = await controller.EnterMarks(g.SchoolId, exam.Id, [Mark(g.OutsideStudentId, g.SubjectId)], CancellationToken.None);

        result.Should().BeOfType<BadRequestObjectResult>();
        (await db.MarkEntries.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Attendance_RejectsStudentOutsideSelectedSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.Mark(g.SchoolId, AttendanceRequest(g, g.OtherStudentId), CancellationToken.None);

        result.Should().BeOfType<BadRequestObjectResult>();
        (await db.AttendanceSessions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Attendance_RejectsClassSectionYearMismatch_AndDuplicateSubmission()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var foreignSection = new Section { TenantId = g.TenantId, ClassId = g.OtherClassId, Name = "Z" };
        db.Sections.Add(foreignSection);
        await db.SaveChangesAsync();
        var controller = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");
        var mismatched = AttendanceRequest(g, g.StudentId) with { SectionId = foreignSection.Id };

        var mismatch = await controller.Mark(g.SchoolId, mismatched, CancellationToken.None);
        var wrongYear = await controller.Mark(g.SchoolId, AttendanceRequest(g, g.StudentId) with { AcademicYearId = g.OtherYearId }, CancellationToken.None);
        var first = await controller.Mark(g.SchoolId, AttendanceRequest(g, g.StudentId), CancellationToken.None);
        var second = await controller.Mark(g.SchoolId, AttendanceRequest(g, g.StudentId), CancellationToken.None);

        mismatch.Should().BeOfType<BadRequestObjectResult>();
        wrongYear.Should().BeOfType<BadRequestObjectResult>();
        first.Should().BeOfType<OkObjectResult>();
        second.Should().BeOfType<ConflictObjectResult>();
        (await db.AttendanceSessions.CountAsync(s => s.TenantId == g.TenantId)).Should().Be(1);
    }

    [Fact]
    public async Task AttendanceRoster_ListsOnlyCurrentStudentsOfTheSelectedSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        // A student who moved out of section A earlier in the year must not appear there.
        var moved = new Student { TenantId = g.TenantId, SchoolId = g.SchoolId, StudentCode = "S9", FirstName = "Moved", LastName = "Out", DateOfBirth = new DateOnly(2014, 5, 5) };
        db.Students.Add(moved);
        db.StudentEnrollments.Add(new StudentEnrollment
        {
            TenantId = g.TenantId, StudentId = moved.Id, AcademicYearId = g.YearId, ClassId = g.ClassId,
            SectionId = g.SectionId, EffectiveFrom = new DateOnly(2026, 6, 1), EffectiveTo = new DateOnly(2026, 8, 1)
        });
        await db.SaveChangesAsync();
        var controller = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.Roster(g.SchoolId, g.YearId, g.ClassId, g.SectionId, CancellationToken.None);

        var ok = result.Should().BeOfType<OkObjectResult>().Subject;
        var rows = ok.Value.Should().BeAssignableTo<IEnumerable<RosterStudent>>().Subject.ToList();
        rows.Select(r => r.StudentId).Should().BeEquivalentTo(new[] { g.StudentId });
    }

    [Fact]
    public async Task AttendanceRoster_TeacherCannotReadUnassignedSection_AndBadSectionIsNotFound()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var other = Attendance(db, g.TenantId, g.OtherTeacherUserId, "Teacher");
        var admin = Attendance(db, g.TenantId, g.AdminUserId, "SchoolAdmin");

        var forbidden = await other.Roster(g.SchoolId, g.YearId, g.ClassId, g.SectionId, CancellationToken.None);
        var missing = await admin.Roster(g.SchoolId, g.YearId, g.OtherClassId, g.SectionId, CancellationToken.None);
        var allowed = await admin.Roster(g.SchoolId, g.YearId, g.ClassId, g.OtherSectionId, CancellationToken.None);

        forbidden.Should().BeOfType<ForbidResult>();
        missing.Should().BeOfType<NotFoundResult>();
        allowed.Should().BeOfType<OkObjectResult>();
    }

    [Fact]
    public async Task Fees_RecordPayment_RejectsOverpaymentAndUnknownMethod_AndDuesShowsBalance()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var category = new FeeCategory { TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "Tuition" };
        db.FeeCategories.Add(category);
        db.FeeStructures.Add(new FeeStructure
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId, ClassId = g.ClassId,
            FeeCategoryId = category.Id, Amount = 1000m
        });
        await db.SaveChangesAsync();
        var fees = new FeesController(db, _audit.Object, _notifications.Object);
        Attach(fees, Principal(g.TenantId, g.AdminUserId, "SchoolAdmin"));

        var tooMuch = await fees.RecordPayment(g.SchoolId, new RecordPaymentRequest(g.StudentId, g.YearId, 1500m, "Cash", null), CancellationToken.None);
        var badMethod = await fees.RecordPayment(g.SchoolId, new RecordPaymentRequest(g.StudentId, g.YearId, 100m, "Barter", null), CancellationToken.None);
        var ok = await fees.RecordPayment(g.SchoolId, new RecordPaymentRequest(g.StudentId, g.YearId, 400m, "cash", null), CancellationToken.None);
        var secondTooMuch = await fees.RecordPayment(g.SchoolId, new RecordPaymentRequest(g.StudentId, g.YearId, 700m, "Cash", null), CancellationToken.None);
        var dues = await fees.Dues(g.SchoolId, g.YearId, null, CancellationToken.None);

        tooMuch.Should().BeOfType<BadRequestObjectResult>();
        badMethod.Should().BeOfType<BadRequestObjectResult>();
        ok.Should().BeOfType<OkObjectResult>();
        secondTooMuch.Should().BeOfType<BadRequestObjectResult>();
        (await db.Payments.CountAsync(p => p.StudentId == g.StudentId)).Should().Be(1);
        (await db.Payments.SingleAsync(p => p.StudentId == g.StudentId)).Method.Should().Be("Cash");

        var json = JsonSerializer.Serialize(dues.Should().BeOfType<OkObjectResult>().Subject.Value);
        using var doc = JsonDocument.Parse(json);
        var rows = doc.RootElement.GetProperty("students");
        rows.GetArrayLength().Should().Be(2); // the two students enrolled in Grade 5 sections A and B, both owe
        var mine = rows.EnumerateArray().Single(r => r.GetProperty("StudentId").GetGuid() == g.StudentId);
        mine.GetProperty("Scheduled").GetDecimal().Should().Be(1000m);
        mine.GetProperty("Paid").GetDecimal().Should().Be(400m);
        mine.GetProperty("Outstanding").GetDecimal().Should().Be(600m);
    }

    [Fact]
    public async Task Exams_EnterMarksAgain_UpdatesOneRow_AndRetiresOlderDuplicates()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = await AddDraftExam(db, g);
        db.MarkEntries.AddRange(
            new MarkEntry { TenantId = g.TenantId, ExaminationId = exam.Id, StudentId = g.StudentId, SubjectId = g.SubjectId, MarksObtained = 5, MaxMarks = 20, UpdatedAt = DateTime.UtcNow.AddDays(-2) },
            new MarkEntry { TenantId = g.TenantId, ExaminationId = exam.Id, StudentId = g.StudentId, SubjectId = g.SubjectId, MarksObtained = 6, MaxMarks = 20, UpdatedAt = DateTime.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();
        var controller = Exams(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.EnterMarks(g.SchoolId, exam.Id, [Mark(g.StudentId, g.SubjectId)], CancellationToken.None);

        result.Should().BeOfType<OkObjectResult>();
        var live = await db.MarkEntries.Where(m => m.ExaminationId == exam.Id).ToListAsync();
        live.Should().ContainSingle().Which.MarksObtained.Should().Be(18);
        (await db.MarkEntries.IgnoreQueryFilters().CountAsync(m => m.ExaminationId == exam.Id)).Should().Be(2);
    }

    [Fact]
    public async Task Exams_MarksSheet_ListsTheSectionWithSavedMarks_AndIsLimitedToAssignedTeachers()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = await AddDraftExam(db, g);
        var teacher = Exams(db, g.TenantId, g.TeacherUserId, "Teacher");
        await teacher.EnterMarks(g.SchoolId, exam.Id, [Mark(g.StudentId, g.SubjectId)], CancellationToken.None);

        var sheet = await teacher.MarksSheet(g.SchoolId, exam.Id, g.ClassId, g.SectionId, g.SubjectId, CancellationToken.None);
        var otherTeacher = await Exams(db, g.TenantId, g.OtherTeacherUserId, "Teacher")
            .MarksSheet(g.SchoolId, exam.Id, g.ClassId, g.SectionId, g.SubjectId, CancellationToken.None);

        var json = JsonSerializer.Serialize(sheet.Should().BeOfType<OkObjectResult>().Subject.Value);
        using var doc = JsonDocument.Parse(json);
        var students = doc.RootElement.GetProperty("students");
        students.GetArrayLength().Should().Be(1); // only section A, not section B
        students[0].GetProperty("StudentId").GetGuid().Should().Be(g.StudentId);
        students[0].GetProperty("MarksObtained").GetDecimal().Should().Be(18m);
        otherTeacher.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Exams_Publish_NeedsMarks_AndMarksheetHasOneLinePerSubjectWithStudentDetails()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = await AddDraftExam(db, g);
        var admin = Exams(db, g.TenantId, g.AdminUserId, "SchoolAdmin");

        var early = await admin.Publish(g.SchoolId, exam.Id, CancellationToken.None);
        await admin.EnterMarks(g.SchoolId, exam.Id, [Mark(g.StudentId, g.SubjectId), Mark(g.OtherStudentId, g.SubjectId)], CancellationToken.None);
        db.MarkEntries.Add(new MarkEntry { TenantId = g.TenantId, ExaminationId = exam.Id, StudentId = g.StudentId, SubjectId = g.SubjectId, MarksObtained = 1, MaxMarks = 20, UpdatedAt = DateTime.UtcNow.AddDays(-5) });
        await db.SaveChangesAsync();
        var sheet = await admin.GetStudentResults(g.SchoolId, exam.Id, g.StudentId, CancellationToken.None);

        early.Should().BeOfType<ConflictObjectResult>();
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(sheet.Should().BeOfType<OkObjectResult>().Subject.Value));
        doc.RootElement.GetProperty("studentName").GetString().Should().Be("Ananya Reddy");
        doc.RootElement.GetProperty("className").GetString().Should().Be("Grade 5");
        doc.RootElement.GetProperty("marks").GetArrayLength().Should().Be(1);
        doc.RootElement.GetProperty("total").GetDecimal().Should().Be(18m);
        doc.RootElement.GetProperty("maxTotal").GetDecimal().Should().Be(20m);
    }

    [Fact]
    public async Task Students_Guardians_AddAndSwitchPrimary_KeepsExactlyOnePrimary()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = new StudentsController(new StudentService(db), _audit.Object, db);
        Attach(controller, Principal(g.TenantId, g.AdminUserId, "SchoolAdmin"));

        var add = await controller.AddGuardian(g.SchoolId, g.StudentId,
            new GuardianRequest("Suresh", "Reddy", "Father", "9000000010", null, true), CancellationToken.None);
        var tooShort = await controller.AddGuardian(g.SchoolId, g.StudentId,
            new GuardianRequest("Bad", "", "Uncle", "123", null, false), CancellationToken.None);
        var list = await controller.Guardians(g.SchoolId, g.StudentId, CancellationToken.None);

        add.Should().BeOfType<OkObjectResult>();
        tooShort.Should().BeOfType<BadRequestObjectResult>();
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(list.Should().BeOfType<OkObjectResult>().Subject.Value));
        doc.RootElement.GetArrayLength().Should().Be(2);
        db.StudentGuardians.Count(sg => sg.StudentId == g.StudentId && sg.IsPrimary).Should().Be(1);
        (await controller.Guardians(g.SchoolId, g.CrossTenantStudentId, CancellationToken.None)).Should().BeOfType<NotFoundResult>();
    }

    [Fact]
    public async Task Leave_Apply_ChecksBalanceAndOverlap_AndBalanceShowsPendingDays()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var type = new LeaveType { TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "Casual Leave", MaxDaysPerYear = 3 };
        db.LeaveTypes.Add(type);
        await db.SaveChangesAsync();
        var controller = new LeaveController(db, _audit.Object, _notifications.Object, new AcademicOpsService(db, _notifications.Object));
        Attach(controller, Principal(g.TenantId, g.TeacherUserId, "Teacher"));

        var first = await controller.Apply(g.SchoolId, new ApplyLeaveRequest(Guid.Empty, type.Id, new DateOnly(2026, 8, 3), new DateOnly(2026, 8, 4), "Family"), CancellationToken.None);
        var overlap = await controller.Apply(g.SchoolId, new ApplyLeaveRequest(Guid.Empty, type.Id, new DateOnly(2026, 8, 4), new DateOnly(2026, 8, 5), null), CancellationToken.None);
        var tooMany = await controller.Apply(g.SchoolId, new ApplyLeaveRequest(Guid.Empty, type.Id, new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 3), null), CancellationToken.None);
        var balance = await controller.Balance(g.SchoolId, null, 2026, CancellationToken.None);

        first.Should().BeOfType<OkObjectResult>();
        overlap.Should().BeOfType<ConflictObjectResult>();
        tooMany.Should().BeOfType<BadRequestObjectResult>();
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(balance.Should().BeOfType<OkObjectResult>().Subject.Value));
        var item = doc.RootElement.GetProperty("items")[0];
        item.GetProperty("pending").GetInt32().Should().Be(2);
        item.GetProperty("remaining").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task Attendance_TeacherCannotMarkUnassignedSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Attendance(db, g.TenantId, g.OtherTeacherUserId, "Teacher");

        var result = await controller.Mark(g.SchoolId, AttendanceRequest(g, g.StudentId), CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        (await db.AttendanceSessions.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task AttendanceGet_UsesTheSessionAcademicYear()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var previousYearId = Guid.NewGuid();
        db.AcademicYears.Add(new AcademicYear
        {
            Id = previousYearId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "2025-26",
            StartDate = new DateOnly(2025, 6, 1), EndDate = new DateOnly(2026, 3, 31)
        });
        db.AttendanceSessions.AddRange(
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
                ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2026, 11, 18), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Present }]
            },
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = previousYearId,
                ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2025, 11, 18), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Present }]
            });
        await db.SaveChangesAsync();

        var assignedTeacher = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");
        var allowed = await assignedTeacher.Get(g.SchoolId, g.ClassId, g.SectionId, new DateOnly(2026, 11, 18), CancellationToken.None);
        var denied = await assignedTeacher.Get(g.SchoolId, g.ClassId, g.SectionId, new DateOnly(2025, 11, 18), CancellationToken.None);
        var officer = await Attendance(db, g.TenantId, Guid.NewGuid(), "AttendanceOfficer")
            .Get(g.SchoolId, g.ClassId, g.SectionId, new DateOnly(2025, 11, 18), CancellationToken.None);

        allowed.Should().BeOfType<OkObjectResult>();
        denied.Should().BeOfType<ForbidResult>();
        officer.Should().BeOfType<OkObjectResult>();
    }

    [Fact]
    public async Task AttendanceGet_DoesNotReturnAnotherTenantsSession()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.AttendanceSessions.Add(new AttendanceSession
        {
            TenantId = g.OtherTenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
            ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2026, 11, 19), MarkedBy = "other"
        });
        await db.SaveChangesAsync();
        var controller = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");

        var result = await controller.Get(g.SchoolId, g.ClassId, g.SectionId, new DateOnly(2026, 11, 19), CancellationToken.None);

        result.Should().BeOfType<NotFoundResult>();
    }

    [Fact]
    public async Task Parent_CannotReadUnrelatedOrCrossTenantStudent()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var parent = Principal(g.TenantId, g.ParentUserId, "Parent");
        var fees = new FeesController(db, _audit.Object, _notifications.Object);
        Attach(fees, parent);

        var unrelated = await StudentAccess.CanReadStudent(db, parent, g.SchoolId, g.TenantId, g.OtherStudentId, CancellationToken.None);
        var crossTenant = await StudentAccess.CanReadStudent(db, parent, g.SchoolId, g.TenantId, g.CrossTenantStudentId, CancellationToken.None);
        var own = await StudentAccess.CanReadStudent(db, parent, g.SchoolId, g.TenantId, g.StudentId, CancellationToken.None);
        var payments = await fees.GetStudentPayments(g.SchoolId, g.OtherStudentId, CancellationToken.None);

        own.Should().BeTrue();
        unrelated.Should().BeFalse();
        crossTenant.Should().BeFalse();
        payments.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Teacher_CannotReadAnotherSectionsAttendanceFeesOrResults()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = new Examination
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
            Name = "Published paper", IsPublished = true
        };
        db.Examinations.Add(exam);
        db.MarkEntries.Add(new MarkEntry
        {
            TenantId = g.TenantId, ExaminationId = exam.Id, StudentId = g.OtherStudentId, SubjectId = g.SubjectId,
            MarksObtained = 15, MaxMarks = 20
        });
        db.Payments.Add(new Payment
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, StudentId = g.OtherStudentId,
            Amount = 100, Status = PaymentStatus.Successful, Method = "Cash"
        });
        db.AttendanceSessions.Add(new AttendanceSession
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
            ClassId = g.ClassId, SectionId = g.OtherSectionId, Date = new DateOnly(2026, 11, 18), MarkedBy = "teacher",
            Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.OtherStudentId, Code = AttendanceCode.Present }]
        });
        await db.SaveChangesAsync();

        var from = new DateOnly(2026, 11, 1);
        var to = new DateOnly(2026, 11, 30);
        var attendance = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");
        var fees = new FeesController(db, _audit.Object, _notifications.Object);
        Attach(fees, Principal(g.TenantId, g.TeacherUserId, "Teacher"));
        var exams = Exams(db, g.TenantId, g.TeacherUserId, "Teacher");

        var otherAttendance = await attendance.GetStudentAttendance(g.SchoolId, g.OtherStudentId, from, to, CancellationToken.None);
        var otherFees = await fees.GetStudentPayments(g.SchoolId, g.OtherStudentId, CancellationToken.None);
        var otherResults = await exams.GetStudentResults(g.SchoolId, exam.Id, g.OtherStudentId, CancellationToken.None);

        var otherRegister = await attendance.Get(g.SchoolId, g.ClassId, g.OtherSectionId, new DateOnly(2026, 11, 18), CancellationToken.None);

        otherAttendance.Should().BeOfType<ForbidResult>();
        otherFees.Should().BeOfType<ForbidResult>();
        otherResults.Should().BeOfType<ForbidResult>();
        otherRegister.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Teacher_CanReadAssignedSection_AndAdminCanReadAnyStudent()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var exam = new Examination
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
            Name = "Published paper", IsPublished = true
        };
        db.Examinations.Add(exam);
        db.MarkEntries.Add(new MarkEntry
        {
            TenantId = g.TenantId, ExaminationId = exam.Id, StudentId = g.StudentId, SubjectId = g.SubjectId,
            MarksObtained = 18, MaxMarks = 20
        });
        db.Payments.Add(new Payment
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, StudentId = g.StudentId,
            Amount = 100, Status = PaymentStatus.Successful, Method = "Cash"
        });
        db.AttendanceSessions.Add(new AttendanceSession
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
            ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2026, 11, 18), MarkedBy = "teacher",
            Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Present }]
        });
        await db.SaveChangesAsync();

        var from = new DateOnly(2026, 11, 1);
        var to = new DateOnly(2026, 11, 30);
        var teacherAttendance = await Attendance(db, g.TenantId, g.TeacherUserId, "Teacher")
            .GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None);
        var teacherFeesController = new FeesController(db, _audit.Object, _notifications.Object);
        Attach(teacherFeesController, Principal(g.TenantId, g.TeacherUserId, "Teacher"));
        var teacherFees = await teacherFeesController.GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);
        var teacherResults = await Exams(db, g.TenantId, g.TeacherUserId, "Teacher")
            .GetStudentResults(g.SchoolId, exam.Id, g.StudentId, CancellationToken.None);

        var adminResults = await Exams(db, g.TenantId, g.AdminUserId, "SchoolAdmin")
            .GetStudentResults(g.SchoolId, exam.Id, g.OtherStudentId, CancellationToken.None);

        teacherAttendance.Should().BeOfType<OkObjectResult>();
        teacherFees.Should().BeOfType<ForbidResult>();
        teacherResults.Should().BeOfType<OkObjectResult>();
        adminResults.Should().BeOfType<OkObjectResult>();
    }

    [Fact]
    public async Task Teacher_CannotReadAttendanceOutsideAssignedYearOrSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var previousYearId = Guid.NewGuid();
        db.AcademicYears.Add(new AcademicYear
        {
            Id = previousYearId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "2025-26",
            StartDate = new DateOnly(2025, 6, 1), EndDate = new DateOnly(2026, 3, 31)
        });
        db.AttendanceSessions.AddRange(
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
                ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2026, 11, 18), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Present }]
            },
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = previousYearId,
                ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2025, 11, 18), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Present }]
            },
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
                ClassId = g.ClassId, SectionId = g.OtherSectionId, Date = new DateOnly(2026, 11, 19), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Absent }]
            });
        await db.SaveChangesAsync();

        var from = new DateOnly(2025, 11, 1);
        var to = new DateOnly(2026, 11, 30);
        var teacher = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");
        var mixed = await teacher.GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None);
        var historicalOnly = await teacher.GetStudentAttendance(
            g.SchoolId, g.StudentId, new DateOnly(2025, 11, 1), new DateOnly(2025, 11, 30), CancellationToken.None);
        var otherSectionOnly = await teacher.GetStudentAttendance(
            g.SchoolId, g.StudentId, new DateOnly(2026, 11, 19), new DateOnly(2026, 11, 19), CancellationToken.None);

        var mixedJson = JsonSerializer.Serialize(((OkObjectResult)mixed).Value);
        mixedJson.Should().Contain("2026-11-18").And.NotContain("2025-11-18").And.NotContain("2026-11-19");
        historicalOnly.Should().BeOfType<ForbidResult>();
        otherSectionOnly.Should().BeOfType<ForbidResult>();

        var admin = JsonSerializer.Serialize(((OkObjectResult)await Attendance(db, g.TenantId, g.AdminUserId, "SchoolAdmin")
            .GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None)).Value);
        var platform = JsonSerializer.Serialize(((OkObjectResult)await Attendance(db, g.TenantId, Guid.NewGuid(), "PlatformSuperAdmin")
            .GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None)).Value);
        var officer = JsonSerializer.Serialize(((OkObjectResult)await Attendance(db, g.TenantId, Guid.NewGuid(), "AttendanceOfficer")
            .GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None)).Value);
        var parent = JsonSerializer.Serialize(((OkObjectResult)await Attendance(db, g.TenantId, g.ParentUserId, "Parent")
            .GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None)).Value);
        var student = JsonSerializer.Serialize(((OkObjectResult)await Attendance(db, g.TenantId, g.StudentUserId, "Student")
            .GetStudentAttendance(g.SchoolId, g.StudentId, from, to, CancellationToken.None)).Value);

        admin.Should().Contain("2025-11-18").And.Contain("2026-11-19");
        platform.Should().Contain("2025-11-18").And.Contain("2026-11-19");
        officer.Should().Contain("2025-11-18").And.Contain("2026-11-19");
        parent.Should().Contain("2025-11-18").And.Contain("2026-11-19");
        student.Should().Contain("2025-11-18").And.Contain("2026-11-19");
    }

    [Fact]
    public async Task Teacher_CanReadHistoricalYear_OnlyForAssignedSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var previousYearId = Guid.NewGuid();
        db.AcademicYears.Add(new AcademicYear
        {
            Id = previousYearId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "2025-26",
            StartDate = new DateOnly(2025, 6, 1), EndDate = new DateOnly(2026, 3, 31)
        });
        db.TeacherAssignments.Add(new TeacherAssignment
        {
            TenantId = g.TenantId, AcademicYearId = previousYearId, EmployeeId = g.TeacherId,
            SubjectId = g.SubjectId, ClassId = g.ClassId, SectionId = g.SectionId,
            CanTakeAttendance = true, IsActive = true
        });
        db.AttendanceSessions.AddRange(
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = previousYearId,
                ClassId = g.ClassId, SectionId = g.SectionId, Date = new DateOnly(2025, 11, 18), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Present }]
            },
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = previousYearId,
                ClassId = g.ClassId, SectionId = g.OtherSectionId, Date = new DateOnly(2025, 11, 19), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Absent }]
            },
            new AttendanceSession
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId,
                ClassId = g.ClassId, SectionId = g.OtherSectionId, Date = new DateOnly(2026, 11, 19), MarkedBy = "teacher",
                Records = [new StudentAttendance { TenantId = g.TenantId, StudentId = g.StudentId, Code = AttendanceCode.Late }]
            });
        await db.SaveChangesAsync();

        var teacher = Attendance(db, g.TenantId, g.TeacherUserId, "Teacher");
        var history = await teacher.GetStudentAttendance(
            g.SchoolId, g.StudentId, new DateOnly(2025, 11, 1), new DateOnly(2026, 11, 30), CancellationToken.None);
        var otherHistoricalSection = await teacher.GetStudentAttendance(
            g.SchoolId, g.StudentId, new DateOnly(2025, 11, 19), new DateOnly(2025, 11, 19), CancellationToken.None);

        var historyJson = JsonSerializer.Serialize(((OkObjectResult)history).Value);
        historyJson.Should().Contain("2025-11-18").And.NotContain("2025-11-19").And.NotContain("2026-11-19");
        otherHistoricalSection.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Student_CannotReadAnotherStudentsAttendance()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var controller = Attendance(db, g.TenantId, g.StudentUserId, "Student");

        var result = await controller.GetStudentAttendance(
            g.SchoolId, g.OtherStudentId, new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Fees_AreVisibleToFamilyAndAccountant_NotToTeacherOrFrontOffice()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.Payments.Add(new Payment
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, StudentId = g.StudentId,
            Amount = 250, Status = PaymentStatus.Successful, Method = "Cash"
        });
        await db.SaveChangesAsync();

        var parent = await Fees(db, g.TenantId, g.ParentUserId, "Parent")
            .GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);
        var student = await Fees(db, g.TenantId, g.StudentUserId, "Student")
            .GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);
        var accountant = await Fees(db, g.TenantId, Guid.NewGuid(), "Accountant")
            .GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);
        var teacher = await Fees(db, g.TenantId, g.TeacherUserId, "Teacher")
            .GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);
        var frontOffice = await Fees(db, g.TenantId, Guid.NewGuid(), "FrontOffice")
            .GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);
        var otherParent = await Fees(db, g.TenantId, Guid.NewGuid(), "Parent")
            .GetStudentPayments(g.SchoolId, g.StudentId, CancellationToken.None);

        parent.Should().BeOfType<OkObjectResult>();
        student.Should().BeOfType<OkObjectResult>();
        accountant.Should().BeOfType<OkObjectResult>();
        teacher.Should().BeOfType<ForbidResult>();
        frontOffice.Should().BeOfType<ForbidResult>();
        otherParent.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task OfficeDashboard_IsHiddenFromTeacherStudentAndParent()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var dashboard = new DashboardController(db);

        Attach(dashboard, Principal(g.TenantId, g.AdminUserId, "SchoolAdmin"));
        var admin = await dashboard.Get(g.SchoolId, g.YearId, CancellationToken.None);
        Attach(dashboard, Principal(g.TenantId, Guid.NewGuid(), "FrontOffice"));
        var desk = await dashboard.Get(g.SchoolId, g.YearId, CancellationToken.None);
        Attach(dashboard, Principal(g.TenantId, g.TeacherUserId, "Teacher"));
        var teacher = await dashboard.Get(g.SchoolId, g.YearId, CancellationToken.None);
        Attach(dashboard, Principal(g.TenantId, g.StudentUserId, "Student"));
        var student = await dashboard.Get(g.SchoolId, g.YearId, CancellationToken.None);
        Attach(dashboard, Principal(g.TenantId, g.ParentUserId, "Parent"));
        var parent = await dashboard.Get(g.SchoolId, g.YearId, CancellationToken.None);

        admin.Should().BeOfType<OkObjectResult>();
        desk.Should().BeOfType<OkObjectResult>();
        teacher.Should().BeOfType<ForbidResult>();
        student.Should().BeOfType<ForbidResult>();
        parent.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Announcements_HideStaffCircularsFromParentsAndStudents()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.SchoolAnnouncements.AddRange(
            new SchoolAnnouncement { TenantId = g.TenantId, SchoolId = g.SchoolId, Title = "Parents evening", Body = "Friday", Audience = "All parents", PublishedBy = "admin" },
            new SchoolAnnouncement { TenantId = g.TenantId, SchoolId = g.SchoolId, Title = "Staff meeting", Body = "Monday", Audience = "Teaching staff", PublishedBy = "admin" },
            new SchoolAnnouncement { TenantId = g.TenantId, SchoolId = g.SchoolId, Title = "Exam week", Body = "Bring pens", Audience = "All students", PublishedBy = "admin" });
        await db.SaveChangesAsync();

        var parent = JsonSerializer.Serialize(((OkObjectResult)await Communications(db, g.TenantId, g.ParentUserId, "Parent")
            .Announcements(g.SchoolId, CancellationToken.None)).Value);
        var student = JsonSerializer.Serialize(((OkObjectResult)await Communications(db, g.TenantId, g.StudentUserId, "Student")
            .Announcements(g.SchoolId, CancellationToken.None)).Value);
        var teacher = JsonSerializer.Serialize(((OkObjectResult)await Communications(db, g.TenantId, g.TeacherUserId, "Teacher")
            .Announcements(g.SchoolId, CancellationToken.None)).Value);
        var stranger = await Communications(db, g.TenantId, Guid.NewGuid(), "Accountant")
            .Announcements(g.SchoolId, CancellationToken.None);

        parent.Should().Contain("Parents evening").And.Contain("Exam week").And.NotContain("Staff meeting");
        student.Should().Contain("Exam week").And.NotContain("Staff meeting").And.NotContain("Parents evening");
        teacher.Should().Contain("Staff meeting").And.Contain("Parents evening");
        stranger.Should().BeOfType<ForbidResult>();
    }

    [Fact]
    public async Task Teacher_SeesOnlyOwnHomework_AndNotAnotherTeachersSection()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.Homeworks.AddRange(
            PublishedHomework(g, g.AssignmentId, "Maya worksheet"),
            PublishedHomework(g, g.OtherSectionAssignmentId, "Ravi worksheet"));
        await db.SaveChangesAsync();

        var teacher = JsonSerializer.Serialize(((OkObjectResult)await Homework(db, g.TenantId, g.TeacherUserId, "Teacher")
            .GetAll(g.SchoolId, null, CancellationToken.None)).Value);
        var admin = JsonSerializer.Serialize(((OkObjectResult)await Homework(db, g.TenantId, g.AdminUserId, "SchoolAdmin")
            .GetAll(g.SchoolId, null, CancellationToken.None)).Value);

        teacher.Should().Contain("Maya worksheet").And.NotContain("Ravi worksheet");
        admin.Should().Contain("Maya worksheet").And.Contain("Ravi worksheet");
    }

    [Fact]
    public async Task NotificationOutbox_HidesEnquiryOtpFromTeachers()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        db.NotificationMessages.AddRange(
            new NotificationMessage
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, Title = "Enquiry verification OTP",
                Body = "code 123456", Channel = NotificationChannel.Sms, RecipientRef = "phone",
                TemplateKey = "enquiry.otp", Status = "SandboxSent"
            },
            new NotificationMessage
            {
                TenantId = g.TenantId, SchoolId = g.SchoolId, Title = "Fee receipt",
                Body = "paid", Channel = NotificationChannel.Email, RecipientRef = "parent",
                TemplateKey = "fees.receipt", Status = "SandboxSent"
            });
        await db.SaveChangesAsync();

        var teacher = JsonSerializer.Serialize(((OkObjectResult)await Communications(db, g.TenantId, g.TeacherUserId, "Teacher")
            .Outbox(g.SchoolId, 50, CancellationToken.None)).Value);
        var admin = JsonSerializer.Serialize(((OkObjectResult)await Communications(db, g.TenantId, g.AdminUserId, "SchoolAdmin")
            .Outbox(g.SchoolId, 50, CancellationToken.None)).Value);

        teacher.Should().Contain("fees.receipt").And.NotContain("enquiry.otp");
        admin.Should().Contain("enquiry.otp").And.Contain("fees.receipt");
    }

    [Fact]
    public async Task Payslips_DoNotCrossSchoolsInsideTheSameTenant()
    {
        await using var db = CreateDb();
        var g = await SeedSchool(db);
        var otherSchoolId = Guid.NewGuid();
        db.Schools.Add(new School { Id = otherSchoolId, TenantId = g.TenantId, Name = "Second campus" });
        var run = new PayrollRun
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, PeriodYear = 2026, PeriodMonth = 11, PeriodLabel = "November 2026",
            Payslips = [new Payslip { TenantId = g.TenantId, EmployeeId = g.TeacherId, Basic = 1000, Net = 800 }]
        };
        db.PayrollRuns.Add(run);
        await db.SaveChangesAsync();

        var payroll = new PayrollController(db, _audit.Object);
        Attach(payroll, Principal(g.TenantId, g.AdminUserId, "SchoolAdmin"));
        var own = await payroll.Payslips(g.SchoolId, run.Id, CancellationToken.None);
        var other = await payroll.Payslips(otherSchoolId, run.Id, CancellationToken.None);

        own.Should().BeOfType<OkObjectResult>();
        JsonSerializer.Serialize(((OkObjectResult)own).Value).Should().Contain("800");
        other.Should().BeOfType<NotFoundResult>();
    }

    private FeesController Fees(AppDbContext db, Guid tenantId, Guid userId, string role)
    {
        var controller = new FeesController(db, _audit.Object, _notifications.Object);
        Attach(controller, Principal(tenantId, userId, role));
        return controller;
    }

    private CommunicationsController Communications(AppDbContext db, Guid tenantId, Guid userId, string role)
    {
        var controller = new CommunicationsController(db, _notifications.Object, _audit.Object);
        Attach(controller, Principal(tenantId, userId, role));
        return controller;
    }

    private HomeworkController Homework(AppDbContext db, Guid tenantId, Guid userId, string role)
    {
        var controller = new HomeworkController(db, _notifications.Object);
        Attach(controller, Principal(tenantId, userId, role));
        return controller;
    }

    private ExaminationsController Exams(AppDbContext db, Guid tenantId, Guid userId, string role)
    {
        var controller = new ExaminationsController(db, _audit.Object, _notifications.Object);
        Attach(controller, Principal(tenantId, userId, role));
        return controller;
    }

    private AttendanceController Attendance(AppDbContext db, Guid tenantId, Guid userId, string role)
    {
        var controller = new AttendanceController(db, _audit.Object, _notifications.Object, new AttendanceCorrectionService(db));
        Attach(controller, Principal(tenantId, userId, role));
        return controller;
    }

    private static ClaimsPrincipal Principal(Guid tenantId, Guid userId, string role)
    {
        var identity = new ClaimsIdentity(
        [
            new Claim("tid", tenantId.ToString()),
            new Claim(JwtRegisteredClaimNames.Sub, userId.ToString()),
            new Claim(ClaimTypes.Email, "user@school.edu"),
            new Claim(ClaimTypes.Role, role)
        ], "test");
        return new ClaimsPrincipal(identity);
    }

    private static void Attach(ControllerBase controller, ClaimsPrincipal user) =>
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = user } };

    private static AppDbContext CreateDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static CreateHomeworkRequest HomeworkRequest(Guid assignmentId) =>
        new(assignmentId, "Worksheet", "Complete the questions", new DateOnly(2026, 11, 19), new DateOnly(2026, 11, 21));

    private static MarkEntryRequest Mark(Guid studentId, Guid subjectId) =>
        new(studentId, subjectId, 18, 20, false, null);

    private static MarkAttendanceRequest AttendanceRequest(SchoolGraph g, Guid studentId) =>
        new(g.YearId, g.ClassId, g.SectionId, new DateOnly(2026, 11, 19),
            [new StudentAttendanceEntry(studentId, AttendanceCode.Present, null)]);

    private static Homework PublishedHomework(SchoolGraph g, Guid assignmentId, string title) =>
        new()
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, TeacherAssignmentId = assignmentId,
            Title = title, IssueDate = new DateOnly(2026, 11, 18), DueDate = new DateOnly(2026, 11, 21), IsPublished = true
        };

    private static async Task<Examination> AddDraftExam(AppDbContext db, SchoolGraph g)
    {
        var exam = new Examination
        {
            TenantId = g.TenantId, SchoolId = g.SchoolId, AcademicYearId = g.YearId, Name = "Draft paper", IsPublished = false
        };
        db.Examinations.Add(exam);
        await db.SaveChangesAsync();
        return exam;
    }

    private static async Task<SchoolGraph> SeedSchool(AppDbContext db)
    {
        var g = new SchoolGraph(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        db.Tenants.AddRange(
            new Tenant { Id = g.TenantId, Name = "Tenant", Slug = "tenant-" + g.TenantId.ToString()[..8] },
            new Tenant { Id = g.OtherTenantId, Name = "Other", Slug = "other-" + g.OtherTenantId.ToString()[..8] });
        db.Schools.AddRange(
            new School { Id = g.SchoolId, TenantId = g.TenantId, Name = "School" },
            new School { Id = g.OtherSchoolId, TenantId = g.TenantId, Name = "Other school" });
        db.AcademicYears.AddRange(
            new AcademicYear { Id = g.YearId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "2026-27", StartDate = new DateOnly(2026, 6, 1), EndDate = new DateOnly(2027, 3, 31) },
            new AcademicYear { Id = g.OtherYearId, TenantId = g.TenantId, SchoolId = g.OtherSchoolId, Name = "2026-27", StartDate = new DateOnly(2026, 6, 1), EndDate = new DateOnly(2027, 3, 31) });
        db.Classes.AddRange(
            new Class { Id = g.ClassId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "Grade 5" },
            new Class { Id = g.OtherClassId, TenantId = g.TenantId, SchoolId = g.OtherSchoolId, Name = "Grade 1" });
        db.Sections.AddRange(
            new Section { Id = g.SectionId, TenantId = g.TenantId, ClassId = g.ClassId, Name = "A" },
            new Section { Id = g.OtherSectionId, TenantId = g.TenantId, ClassId = g.ClassId, Name = "B" });
        db.Subjects.AddRange(
            new Subject { Id = g.SubjectId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "Math", Code = "MATH" },
            new Subject { Id = g.OtherSubjectId, TenantId = g.TenantId, SchoolId = g.SchoolId, Name = "Science", Code = "SCI" });
        db.Employees.AddRange(
            new Employee { Id = g.TeacherId, TenantId = g.TenantId, SchoolId = g.SchoolId, UserId = g.TeacherUserId, EmployeeCode = "T1", FirstName = "Maya", LastName = "Iyer", JoiningDate = new DateOnly(2020, 6, 1) },
            new Employee { Id = g.OtherTeacherId, TenantId = g.TenantId, SchoolId = g.SchoolId, UserId = g.OtherTeacherUserId, EmployeeCode = "T2", FirstName = "Ravi", LastName = "Kumar", JoiningDate = new DateOnly(2020, 6, 1) });
        db.Students.AddRange(
            new Student { Id = g.StudentId, TenantId = g.TenantId, SchoolId = g.SchoolId, UserId = g.StudentUserId, StudentCode = "S1", FirstName = "Ananya", LastName = "Reddy", DateOfBirth = new DateOnly(2014, 1, 1) },
            new Student { Id = g.OtherStudentId, TenantId = g.TenantId, SchoolId = g.SchoolId, StudentCode = "S2", FirstName = "Kabir", LastName = "Shah", DateOfBirth = new DateOnly(2014, 2, 2) },
            new Student { Id = g.OutsideStudentId, TenantId = g.TenantId, SchoolId = g.SchoolId, StudentCode = "S3", FirstName = "Leela", LastName = "Nair", DateOfBirth = new DateOnly(2014, 3, 3) },
            new Student { Id = g.CrossTenantStudentId, TenantId = g.OtherTenantId, SchoolId = g.SchoolId, StudentCode = "S4", FirstName = "Other", LastName = "Tenant", DateOfBirth = new DateOnly(2014, 4, 4) });
        db.StudentEnrollments.AddRange(
            new StudentEnrollment { TenantId = g.TenantId, StudentId = g.StudentId, AcademicYearId = g.YearId, ClassId = g.ClassId, SectionId = g.SectionId, EffectiveFrom = new DateOnly(2026, 6, 1) },
            new StudentEnrollment { TenantId = g.TenantId, StudentId = g.OtherStudentId, AcademicYearId = g.YearId, ClassId = g.ClassId, SectionId = g.OtherSectionId, EffectiveFrom = new DateOnly(2026, 6, 1) });
        db.Guardians.AddRange(
            new Guardian { Id = g.GuardianId, TenantId = g.TenantId, UserId = g.ParentUserId, FirstName = "Parent", LastName = "One", Phone = "9000000001" },
            new Guardian { Id = g.OtherGuardianId, TenantId = g.OtherTenantId, UserId = g.ParentUserId, FirstName = "Parent", LastName = "Other", Phone = "9000000002" });
        db.StudentGuardians.AddRange(
            new StudentGuardian { TenantId = g.TenantId, StudentId = g.StudentId, GuardianId = g.GuardianId, Relationship = "Mother" },
            new StudentGuardian { TenantId = g.OtherTenantId, StudentId = g.CrossTenantStudentId, GuardianId = g.OtherGuardianId, Relationship = "Mother" });
        db.TeacherAssignments.AddRange(
            new TeacherAssignment
            {
                Id = g.AssignmentId, TenantId = g.TenantId, AcademicYearId = g.YearId, EmployeeId = g.TeacherId,
                SubjectId = g.SubjectId, ClassId = g.ClassId, SectionId = g.SectionId, CanSetHomework = true, CanEnterMarks = true, CanTakeAttendance = true, IsActive = true
            },
            new TeacherAssignment
            {
                Id = g.OtherSectionAssignmentId, TenantId = g.TenantId, AcademicYearId = g.YearId, EmployeeId = g.OtherTeacherId,
                SubjectId = g.SubjectId, ClassId = g.ClassId, SectionId = g.OtherSectionId, CanSetHomework = true, CanEnterMarks = true, CanTakeAttendance = true, IsActive = true
            },
            new TeacherAssignment
            {
                Id = g.OtherSchoolAssignmentId, TenantId = g.TenantId, AcademicYearId = g.OtherYearId, EmployeeId = g.TeacherId,
                SubjectId = g.SubjectId, ClassId = g.OtherClassId, SectionId = g.SectionId, CanSetHomework = true, CanEnterMarks = true, CanTakeAttendance = true, IsActive = true
            });
        await db.SaveChangesAsync();
        return g;
    }

    private sealed record SchoolGraph(
        Guid TenantId, Guid OtherTenantId, Guid SchoolId, Guid OtherSchoolId, Guid YearId, Guid OtherYearId,
        Guid ClassId, Guid OtherClassId, Guid SectionId, Guid OtherSectionId, Guid SubjectId, Guid OtherSubjectId,
        Guid TeacherId, Guid OtherTeacherId, Guid TeacherUserId, Guid OtherTeacherUserId, Guid AdminUserId,
        Guid StudentId, Guid OtherStudentId, Guid OutsideStudentId, Guid CrossTenantStudentId,
        Guid StudentUserId, Guid ParentUserId, Guid GuardianId, Guid OtherGuardianId,
        Guid AssignmentId, Guid OtherSectionAssignmentId, Guid OtherSchoolAssignmentId);
}
