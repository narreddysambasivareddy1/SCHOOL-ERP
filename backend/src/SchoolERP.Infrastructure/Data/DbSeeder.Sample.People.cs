using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Data;

public static partial class DbSeeder
{
    private static string SamplePhone(Random rng) => $"{6 + rng.Next(4)}{rng.Next(100000000, 999999999)}";

    private static async Task SeedSamplePeopleAsync(AppDbContext db, SampleContext ctx)
    {
        await SeedSampleEnquiriesAsync(db, ctx);
        await SeedSampleRegistrationsAsync(db, ctx);
        await SeedSampleLeaveAsync(db, ctx);
        SeedSampleCalendarAndNotices(db, ctx);
    }

    // ---- Enquiries -------------------------------------------------------------------------------------------------
    private static async Task SeedSampleEnquiriesAsync(AppDbContext db, SampleContext ctx)
    {
        var rng = ctx.NewRng(40);
        var now = DateTime.UtcNow;
        var statuses = new List<EnquiryStatus>();
        statuses.AddRange(Enumerable.Repeat(EnquiryStatus.New, 10));
        statuses.AddRange(Enumerable.Repeat(EnquiryStatus.Contacted, 9));
        statuses.AddRange(Enumerable.Repeat(EnquiryStatus.SiteVisit, 6));
        statuses.AddRange(Enumerable.Repeat(EnquiryStatus.Converted, 6));
        statuses.AddRange(Enumerable.Repeat(EnquiryStatus.Rejected, 5));
        statuses.AddRange(Enumerable.Repeat(EnquiryStatus.Unverified, 4));
        // Interleave so statuses are not clustered by index.
        statuses = statuses.OrderBy(_ => rng.Next()).ToList();

        string[] grades = ["Nursery", "LKG", "UKG", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"];
        string[] sources = ["Website", "Walk-in", "Phone", "Referral", "Facebook", "Newspaper"];
        string[] feeMsgs =
        [
            "Please share the term-wise fee structure and the last date for payment.",
            "Is there a sibling discount on tuition fee? We have two children in the school.",
            "Can the transport fee be paid along with the term fee in instalments?"
        ];
        string[] generalMsgs =
        [
            "We would like to visit the school and see the classrooms and playground this weekend.",
            "Please share details of the school bus routes and timings.",
            "Do you offer after-school activities such as chess and karate?"
        ];
        string[] callNotes =
        [
            "Called the parent and explained the admission process and documents required.",
            "Spoke to the parent; they will visit the campus this week.",
            "No answer on first attempt. Will try again tomorrow.",
            "Shared fee structure on WhatsApp. Parent will confirm after discussing at home.",
            "Parent asked about transport availability in their area. Informed about the routes."
        ];

        for (var i = 0; i < 40; i++)
        {
            var status = statuses[i];
            var girl = rng.Next(2) == 0;
            var child = (girl ? FemaleNames : MaleNames)[rng.Next(girl ? FemaleNames.Length : MaleNames.Length)];
            var last = Surnames[rng.Next(Surnames.Length)];
            var parent = $"{(rng.Next(2) == 0 ? "Mr." : "Mrs.")} {MaleNames[rng.Next(MaleNames.Length)]} {last}";
            var kind = i % 20 < 14 ? EnquiryKind.Admission : (i % 20 < 17 ? EnquiryKind.Fees : EnquiryKind.General);
            var grade = grades[rng.Next(grades.Length)];
            var ageDays = status is EnquiryStatus.New or EnquiryStatus.Unverified ? rng.Next(0, 8) : rng.Next(6, 60);
            var created = now.AddDays(-ageDays).AddHours(-rng.Next(0, 10));
            var message = kind switch
            {
                EnquiryKind.Admission => $"We are looking for admission for {child} in {grade} for the next academic year. Please share the process and available seats.",
                EnquiryKind.Fees => feeMsgs[rng.Next(feeMsgs.Length)],
                _ => generalMsgs[rng.Next(generalMsgs.Length)]
            };
            var enquiry = new Enquiry
            {
                Id = Guid.NewGuid(), TenantId = ctx.TenantId, SchoolId = ctx.SchoolId, Kind = kind, Status = status,
                ParentName = parent, Phone = SamplePhone(rng), Email = $"{last.ToLowerInvariant()}.{child.ToLowerInvariant()}{i}@example.com",
                StudentName = $"{child} {last}", GradeInterested = grade, Message = message, Source = sources[rng.Next(sources.Length)],
                FollowUpOn = status is EnquiryStatus.New or EnquiryStatus.Contacted or EnquiryStatus.SiteVisit
                    ? ctx.Today.AddDays(rng.Next(-3, 8)) : null,
                VerifiedAt = created, CreatedAt = created, UpdatedAt = created, CreatedBy = ctx.CreatedBy
            };
            db.Enquiries.Add(enquiry);

            if (status == EnquiryStatus.Unverified) continue;

            void Act(string action, string? note, string? oldS, string? newS, double afterHours)
            {
                var at = created.AddHours(afterHours);
                if (at > now) at = now;
                db.EnquiryActivities.Add(new EnquiryActivity
                {
                    Id = Guid.NewGuid(), TenantId = ctx.TenantId, EnquiryId = enquiry.Id, ActorName = "Front Office",
                    Action = action, Note = note, OldStatus = oldS, NewStatus = newS, CreatedAt = at, UpdatedAt = at, CreatedBy = ctx.CreatedBy
                });
            }

            Act("Verified", null, null, nameof(EnquiryStatus.New), 0);
            if (status == EnquiryStatus.New) continue;
            Act("Call", callNotes[rng.Next(callNotes.Length)], null, null, 5);
            Act("StatusChange", null, nameof(EnquiryStatus.New), nameof(EnquiryStatus.Contacted), 6);
            if (status == EnquiryStatus.Contacted) continue;
            if (status == EnquiryStatus.Rejected)
            {
                Act("Note", "Parent decided on another school closer to home.", null, null, 48);
                Act("StatusChange", null, nameof(EnquiryStatus.Contacted), nameof(EnquiryStatus.Rejected), 49);
                continue;
            }
            Act("Note", "Campus visit scheduled with the parent.", null, null, 24);
            Act("StatusChange", null, nameof(EnquiryStatus.Contacted), nameof(EnquiryStatus.SiteVisit), 25);
            if (status == EnquiryStatus.SiteVisit) continue;
            Act("Note", "Parent liked the campus and submitted the registration form.", null, null, 96);
            Act("StatusChange", null, nameof(EnquiryStatus.SiteVisit), nameof(EnquiryStatus.Converted), 97);
        }
        await db.SaveChangesAsync();
    }

    // ---- Registrations ---------------------------------------------------------------------------------------------
    private static async Task SeedSampleRegistrationsAsync(AppDbContext db, SampleContext ctx)
    {
        var rng = ctx.NewRng(41);
        var now = DateTime.UtcNow;
        var targets = ctx.Classes.Where(c => c.SortOrder <= 9).OrderBy(c => c.SortOrder).ToList();
        if (targets.Count == 0) return;
        var statuses = new[]
        {
            RegistrationStatus.Registered, RegistrationStatus.Registered, RegistrationStatus.Registered, RegistrationStatus.Registered, RegistrationStatus.Registered,
            RegistrationStatus.Registered, RegistrationStatus.FeePaid, RegistrationStatus.FeePaid, RegistrationStatus.FeePaid, RegistrationStatus.FeePaid,
            RegistrationStatus.FeePaid, RegistrationStatus.FeePaid, RegistrationStatus.Confirmed, RegistrationStatus.Confirmed, RegistrationStatus.Confirmed,
            RegistrationStatus.Confirmed, RegistrationStatus.Confirmed, RegistrationStatus.Confirmed, RegistrationStatus.Confirmed, RegistrationStatus.Confirmed,
            RegistrationStatus.Rejected, RegistrationStatus.Rejected, RegistrationStatus.Rejected, RegistrationStatus.Registered, RegistrationStatus.FeePaid
        };
        string[] relations = ["Father", "Mother", "Father", "Guardian"];
        for (var i = 0; i < statuses.Length; i++)
        {
            var status = statuses[i];
            var cls = targets[i % targets.Count];
            var sections = ctx.Sections.Where(s => s.ClassId == cls.Id).ToList();
            if (sections.Count == 0) continue;
            var section = sections[rng.Next(sections.Count)];
            var girl = rng.Next(2) == 0;
            var first = (girl ? FemaleNames : MaleNames)[rng.Next(girl ? FemaleNames.Length : MaleNames.Length)];
            var last = Surnames[rng.Next(Surnames.Length)];
            var guardianFirst = MaleNames[rng.Next(MaleNames.Length)];
            var age = 5 + cls.SortOrder;
            var dob = new DateOnly(ctx.YearEnd.Year - age, rng.Next(1, 13), rng.Next(1, 29));
            var paid = status is RegistrationStatus.FeePaid or RegistrationStatus.Confirmed;
            var created = now.AddDays(-rng.Next(2, 55));
            var confirmed = status == RegistrationStatus.Confirmed;
            db.StudentRegistrations.Add(new StudentRegistration
            {
                Id = Guid.NewGuid(), TenantId = ctx.TenantId, SchoolId = ctx.SchoolId, AcademicYearId = ctx.AcademicYearId,
                RegistrationNumber = $"REG-SMP-{i + 1:D4}", FirstName = first, LastName = last, DateOfBirth = dob,
                Gender = girl ? "Female" : "Male", PreferredClassId = cls.Id, PreferredSectionId = section.Id,
                GuardianName = $"{guardianFirst} {last}", GuardianPhone = SamplePhone(rng),
                GuardianEmail = $"{guardianFirst.ToLowerInvariant()}.{last.ToLowerInvariant()}{i}@example.com",
                Relationship = relations[i % relations.Length], RegistrationFeeAmount = 1000m, FeePaid = paid,
                FeeReceiptNumber = paid ? $"RCT-SMP-R{i + 1:D3}" : null, Status = status,
                ConfirmedBy = confirmed ? "Principal" : null, ConfirmedAt = confirmed ? created.AddDays(3) : null,
                CreatedAt = created, UpdatedAt = created, CreatedBy = ctx.CreatedBy
            });
        }
        await db.SaveChangesAsync();
    }

    // ---- Leave -----------------------------------------------------------------------------------------------------
    private static async Task SeedSampleLeaveAsync(AppDbContext db, SampleContext ctx)
    {
        var rng = ctx.NewRng(42);
        var types = await db.LeaveTypes.Where(l => l.SchoolId == ctx.SchoolId).ToListAsync();
        LeaveType Ensure(string prefix, string name, int max, bool carry)
        {
            var t = types.FirstOrDefault(x => x.Name.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));
            if (t is null)
            {
                t = new LeaveType { Id = Guid.NewGuid(), TenantId = ctx.TenantId, SchoolId = ctx.SchoolId, Name = name, MaxDaysPerYear = max, IsCarryForward = carry, CreatedBy = ctx.CreatedBy };
                db.LeaveTypes.Add(t);
                types.Add(t);
            }
            return t;
        }
        var casual = Ensure("Casual", "Casual Leave", 12, false);
        var sick = Ensure("Sick", "Sick Leave", 10, false);
        var earned = Ensure("Earned", "Earned Leave", 15, true);
        var maternity = Ensure("Maternity", "Maternity Leave", 182, false);
        Ensure("Paternity", "Paternity Leave", 5, false);
        Ensure("Compensatory", "Compensatory Off", 6, false);
        await db.SaveChangesAsync();

        var emps = ctx.Employees;
        if (emps.Count == 0) return;
        string[] casualReasons = ["Family function out of town", "Personal work at the bank and registrar office", "Attending a relative's wedding", "Child's school event", "House shifting"];
        string[] sickReasons = ["Viral fever and cold, doctor advised rest", "Dental treatment", "Back pain, physiotherapy sessions", "Stomach infection"];
        string[] earnedReasons = ["Travel to hometown for festival", "Family vacation", "Higher studies exam preparation"];

        DateOnly Weekday(DateOnly d)
        {
            while (d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) d = d.AddDays(1);
            return d;
        }

        var count = Math.Min(30, emps.Count);
        for (var i = 0; i < count; i++)
        {
            var emp = emps[(i * 3) % emps.Count];
            var slot = i % 10;
            LeaveType type; string reason; int days;
            var pick = rng.Next(10);
            if (pick < 5) { type = casual; reason = casualReasons[rng.Next(casualReasons.Length)]; days = rng.Next(1, 3); }
            else if (pick < 8) { type = sick; reason = sickReasons[rng.Next(sickReasons.Length)]; days = rng.Next(1, 4); }
            else { type = earned; reason = earnedReasons[rng.Next(earnedReasons.Length)]; days = rng.Next(2, 6); }

            string status; DateOnly fromD;
            if (slot <= 4) { status = "Approved"; fromD = ctx.Today.AddDays(-rng.Next(7, 120)); }
            else if (slot <= 7) { status = "Pending"; fromD = ctx.Today.AddDays(rng.Next(2, 30)); }
            else if (slot == 8) { status = "Rejected"; fromD = ctx.Today.AddDays(-rng.Next(3, 45)); }
            else { status = "Approved"; fromD = ctx.Today.AddDays(rng.Next(1, 14)); }
            fromD = Weekday(fromD);
            var toD = fromD.AddDays(days - 1);
            var decided = status == "Pending" ? (DateTime?)null : DateTime.UtcNow.AddDays(-Math.Max(1, ctx.Today.DayNumber - fromD.DayNumber + 1));
            db.LeaveRequests.Add(new LeaveRequest
            {
                Id = Guid.NewGuid(), TenantId = ctx.TenantId, EmployeeId = emp.Id, LeaveTypeId = type.Id, FromDate = fromD, ToDate = toD,
                Reason = status == "Rejected" ? reason + " (rejected: exam invigilation duty that week)" : reason, Status = status,
                ApprovedBy = status == "Pending" ? null : "Principal", ApprovedAt = decided, CreatedBy = ctx.CreatedBy
            });
        }

        // One ongoing maternity leave for a non-leadership employee near the end of the list.
        var mat = emps[emps.Count - 1 - (emps.Count > 12 ? 9 : 0)];
        db.LeaveRequests.Add(new LeaveRequest
        {
            Id = Guid.NewGuid(), TenantId = ctx.TenantId, EmployeeId = mat.Id, LeaveTypeId = maternity.Id,
            FromDate = Weekday(ctx.Today.AddDays(-20)), ToDate = Weekday(ctx.Today.AddDays(-20)).AddDays(119),
            Reason = "Maternity leave", Status = "Approved", ApprovedBy = "Principal", ApprovedAt = DateTime.UtcNow.AddDays(-40), CreatedBy = ctx.CreatedBy
        });
        await db.SaveChangesAsync();
    }

    // ---- Calendar and announcements --------------------------------------------------------------------------------
    private static void SeedSampleCalendarAndNotices(AppDbContext db, SampleContext ctx)
    {
        void Ev(DateOnly date, string title, string kind, string? desc = null, bool consent = false)
        {
            if (date < ctx.YearStart || date > ctx.YearEnd) return;
            db.CalendarEvents.Add(new CalendarEvent
            {
                Id = Guid.NewGuid(), TenantId = ctx.TenantId, SchoolId = ctx.SchoolId, Title = title, Description = desc,
                EventDate = date, Kind = kind, RequiresConsent = consent, CreatedBy = ctx.CreatedBy
            });
        }
        // Fixed-date items: resolved to whichever calendar year falls inside the academic year.
        void Fixed(int month, int day, string title, string kind, string? desc = null, bool consent = false)
        {
            foreach (var y in new[] { ctx.YearStart.Year, ctx.YearStart.Year + 1 })
            {
                var d = new DateOnly(y, month, day);
                if (d >= ctx.YearStart && d <= ctx.YearEnd) { Ev(d, title, kind, desc, consent); return; }
            }
        }

        Fixed(8, 15, "Independence Day", "Holiday", "Flag hoisting at 8:30 AM followed by cultural programme.");
        Fixed(9, 5, "Teachers' Day", "Event", "Students celebrate Teachers' Day with special assembly.");
        Fixed(10, 2, "Gandhi Jayanti", "Holiday");
        Fixed(10, 12, "Dussehra", "Holiday");
        Fixed(11, 1, "Diwali Holiday", "Holiday", "School closed for Diwali.");
        Fixed(11, 14, "Children's Day", "Event", "Fun activities and games for all classes.");
        Fixed(12, 25, "Christmas", "Holiday");
        Fixed(1, 14, "Sankranti", "Holiday", "Sankranti festival holidays.");
        Fixed(1, 26, "Republic Day", "Holiday", "Flag hoisting at 8:30 AM.");
        Fixed(3, 4, "Holi", "Holiday");
        Fixed(3, 30, "Ugadi", "Holiday");
        Fixed(5, 1, "May Day", "Holiday");

        // Term items
        Fixed(7, 18, "Parent-Teacher Meeting (Term 1)", "Event", "Meet class teachers to discuss progress. 9 AM to 1 PM.");
        Fixed(8, 28, "Unit Test 1 begins", "Event", "Unit Test 1 for Grades 1 to 10.");
        Fixed(9, 22, "Half-yearly examinations begin", "Event", "Half-yearly exams for Grades 1 to 10. Timetable on the notice board.");
        Fixed(10, 5, "Half-yearly examinations end", "Event");
        Fixed(1, 8, "Pre-board examinations begin", "Event", "Pre-board exams for Grade 10.");
        Fixed(2, 20, "Annual examinations begin", "Event", "Annual exams for Nursery to Grade 9.");
        Fixed(3, 12, "Annual examinations end", "Event");
        Fixed(4, 5, "Result Day and Promotion", "Event", "Report cards handed over to parents.");

        // Upcoming (relative to today)
        var t = ctx.Today;
        Ev(t.AddDays(9), "Parent-Teacher Meeting (Term 2)", "Event", "Meet class teachers to discuss half-yearly performance. 9 AM to 1 PM.");
        Ev(t.AddDays(16), "Science Exhibition", "Event", "Working models and projects by Grades 5 to 10. Parents are welcome.");
        Ev(t.AddDays(24), "Inter-house Quiz Competition", "Activity", "General knowledge quiz for Grades 6 to 9.");
        Ev(t.AddDays(31), "Annual Sports Day", "Activity", "Track and field events at the school ground. Students need parent consent.", true);
        Ev(t.AddDays(38), "Educational Field Trip: Science Museum", "Activity", "Grades 6 to 8 trip. Consent form required.", true);
        Ev(t.AddDays(43), "Annual Day Celebrations", "Event", "Cultural programme at 5 PM in the school auditorium.");
        Ev(t.AddDays(-12), "Art and Craft Fair", "Activity", "Students displayed handmade items.");
        Ev(t.AddDays(-25), "Inter-school Football Match", "Activity", "Friendly match against neighbouring school.");

        // Announcements (existing demo seed uses Audience = "All parents", Channels = "InApp,Email")
        var now = DateTime.UtcNow;
        void Notice(int daysAgo, string title, string body, string audience, string channels = "InApp,Email")
            => db.SchoolAnnouncements.Add(new SchoolAnnouncement
            {
                Id = Guid.NewGuid(), TenantId = ctx.TenantId, SchoolId = ctx.SchoolId, Title = title, Body = body, Audience = audience,
                Channels = channels, PublishedBy = "Principal", PublishedAt = now.AddDays(-daysAgo), CreatedAt = now.AddDays(-daysAgo), CreatedBy = ctx.CreatedBy
            });
        Notice(3, "Winter Break Holidays", "The school will remain closed for winter break from 28 December to 1 January. Classes resume on Monday, 4 January. Please ensure holiday homework is completed.", "All parents");
        Notice(6, "Term 2 Fee Reminder", "Term 2 fees are due. Please pay online through the parent portal or at the fee counter to avoid late charges.", "All parents", "InApp,Email,Sms");
        Notice(9, "Parent-Teacher Meeting Schedule", $"The Parent-Teacher Meeting will be held on {t.AddDays(9):dd MMM yyyy} from 9 AM to 1 PM. Parents are requested to meet the class teacher.", "All parents");
        Notice(12, "Annual Sports Day", $"Annual Sports Day is on {t.AddDays(31):dd MMM yyyy}. Students should wear house colour T-shirts and sports shoes. Consent forms must be returned.", "All parents");
        Notice(15, "Science Exhibition Registration", "Students of Grades 5 to 10 may register their projects with the science teachers before the deadline.", "All parents", "InApp");
        Notice(18, "Staff Meeting", "All teaching staff are requested to attend the staff meeting on Friday at 3:30 PM in the conference room to plan the Annual Day.", "Staff", "InApp");
        Notice(24, "Transport Route Changes", "Bus routes 3 and 5 have revised pick-up timings from Monday. Please check the transport section of the parent portal.", "All parents", "InApp,Sms");
        Notice(30, "Half-yearly Results Declared", "Half-yearly report cards are available on the parent portal. Parents may collect printed copies from the class teacher.", "All parents");
    }
}
