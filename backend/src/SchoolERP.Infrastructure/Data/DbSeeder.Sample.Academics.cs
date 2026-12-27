using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Data;

// SAMPLE SCHOOL: academics (attendance, timetable, substitutions, lesson plans, class diary, homework).
public static partial class DbSeeder
{
    // Periods per week by subject code for the five stages: Pre-primary, Grades 1-2, Grades 3-5, Grades 6-8, Grades 9-10.
    private static readonly Dictionary<string, int[]> AcadPeriodTable = new(StringComparer.OrdinalIgnoreCase)
    {
        ["ENG"] = [6, 5, 5, 5, 6], ["HIN"] = [0, 4, 4, 4, 4], ["TEL"] = [0, 3, 3, 3, 3], ["MATH"] = [6, 5, 5, 6, 6],
        ["SCI"] = [0, 0, 4, 5, 6], ["EVS"] = [5, 4, 0, 0, 0], ["SS"] = [0, 0, 3, 4, 5], ["COMP"] = [0, 2, 2, 2, 2],
        ["PE"] = [3, 2, 2, 2, 2], ["ART"] = [3, 2, 2, 0, 0], ["RHY"] = [5, 0, 0, 0, 0],
    };

    private static int AcadTier(int sort) => sort <= 0 ? 0 : sort <= 2 ? 1 : sort <= 5 ? 2 : sort <= 8 ? 3 : 4;

    private static int AcadPeriodsPerWeek(string code, int sort) =>
        AcadPeriodTable.TryGetValue(code, out var t) ? t[AcadTier(sort)] : 2;

    // Topic lists: [0] pre-primary, [1] Grades 1-5, [2] Grades 6-10.
    private static readonly Dictionary<string, string[][]> AcadTopicTable = new(StringComparer.OrdinalIgnoreCase)
    {
        ["ENG"] = [
            ["Letters A to E", "Letters F to J", "Three letter words", "Rhyming words", "Picture reading", "Letters K to O", "Colours and shapes", "My family words"],
            ["Nouns and pronouns", "Reading comprehension", "Verbs and tenses", "Story writing", "Adjectives", "Punctuation marks", "Paragraph writing", "Poem recitation"],
            ["Tenses revision", "Letter writing", "Reported speech", "Prose comprehension", "Poetry appreciation", "Essay writing", "Active and passive voice", "Grammar practice"]],
        ["MATH"] = [
            ["Numbers 1 to 10", "Numbers 11 to 20", "Counting objects", "Big and small", "Shapes around us", "Numbers 21 to 50", "Before and after", "Addition with pictures"],
            ["Place value", "Addition and subtraction", "Multiplication tables", "Fractions", "Measurement of length", "Time and calendar", "Money and bills", "Data handling"],
            ["Integers", "Algebraic expressions", "Linear equations", "Ratio and proportion", "Geometry and triangles", "Mensuration", "Quadratic equations", "Statistics and probability"]],
        ["SCI"] = [
            ["Our body", "Plants around us"],
            ["Living and non-living things", "Parts of a plant", "Food and digestion", "Force and motion", "Water cycle", "Light and shadows", "Matter and its states", "Human body systems"],
            ["Cell structure", "Chemical reactions", "Electricity and circuits", "Motion and force", "Acids, bases and salts", "Life processes", "Light: reflection", "Natural resources"]],
        ["EVS"] = [
            ["My body", "Fruits and vegetables", "Animals and their homes", "Our helpers", "Seasons", "Water and its uses"],
            ["Our family", "Plants and animals", "Food we eat", "Our neighbourhood", "Water around us", "Festivals of India"],
            ["Environment and ecosystem", "Pollution", "Conservation of water"]],
        ["HIN"] = [
            ["Swar", "Vyanjan"],
            ["Varnamala", "Matra practice", "Kahani lekhan", "Vilom shabd", "Sangya aur sarvanam", "Patra lekhan", "Anuchhed lekhan", "Kavita paath"],
            ["Vyakaran: sandhi", "Patra lekhan", "Nibandh lekhan", "Gadya path", "Muhavare", "Apathit gadyansh", "Kavya khand", "Samas"]],
        ["TEL"] = [
            ["Achulu"],
            ["Aksharamala", "Guninthalu", "Padalu", "Sontha vakyalu", "Kathalu", "Padyalu", "Lekhana"],
            ["Vyakaranam", "Padya bhagam", "Upavachakam", "Lekha rachana", "Gadya bhagam", "Sametalu", "Vyasa rachana", "Apathita gadyam"]],
        ["SS"] = [
            ["Our school"],
            ["Our country India", "Maps and directions", "Our state", "Community helpers", "Transport and communication", "Festivals and culture", "National symbols"],
            ["The Mughal Empire", "Indian Constitution", "Resources and development", "Climate of India", "Democracy and elections", "Freedom struggle", "Agriculture", "Globalisation"]],
        ["COMP"] = [
            ["Computer parts"],
            ["Parts of a computer", "Using the mouse", "Keyboard practice", "MS Paint drawing", "Typing practice", "Safe use of internet"],
            ["Spreadsheet basics", "HTML basics", "Algorithms and flowcharts", "Python basics", "Cyber safety", "Database concepts", "Presentation tools", "Loops in Python"]],
        ["PE"] = [["Free play", "Balancing games", "Running games"], ["Warm-up drills", "Relay races", "Kho-kho practice", "Yoga basics"], ["Athletics practice", "Football skills", "Yoga and fitness", "Basketball drills"]],
        ["ART"] = [["Finger painting", "Colour the picture", "Clay play"], ["Landscape drawing", "Paper craft", "Colour mixing", "Poster making"], ["Sketching", "Poster making"]],
        ["RHY"] = [["Twinkle twinkle", "Action songs", "Story time", "Rain rain go away", "Animal sounds"], ["Story time"], ["Story time"]],
    };

    private static string[] AcadTopics(string code, int sort)
    {
        if (!AcadTopicTable.TryGetValue(code, out var t)) return ["Chapter revision", "Practice exercises", "Class discussion", "Activity work", "Weekly recap"];
        var tier = sort <= 0 ? 0 : sort <= 5 ? 1 : 2;
        var list = t[tier];
        return list.Length >= 2 ? list : t[Math.Min(1, t.Length - 1)];
    }

    private static readonly string[] AcadHomeworkTitles =
        ["Practice sheet: {0}", "Notebook work: {0}", "Revise and write: {0}", "Worksheet on {0}"];

    private static string AcadHomeworkInstruction(string code, int sort, string topic, int k)
    {
        if (sort <= 0) return k % 2 == 0 ? $"Practise {topic.ToLowerInvariant()} with your parents. Colour the activity page given in the diary."
                                         : $"Revise {topic.ToLowerInvariant()} and complete the activity sheet. Neat work please.";
        return code.ToUpperInvariant() switch
        {
            "MATH" => $"Solve questions 1 to 10 on {topic.ToLowerInvariant()} in the notebook. Show all steps clearly.",
            "ENG" => $"Read the lesson on {topic.ToLowerInvariant()} and write the answers to the exercise in your notebook.",
            "SCI" => $"Read the chapter on {topic.ToLowerInvariant()}. Answer the intext questions and draw the labelled diagram.",
            "SS" => $"Read the chapter on {topic.ToLowerInvariant()} and write short answers 1 to 6. Mark the map work if given.",
            "HIN" or "TEL" => $"Write the exercise on {topic.ToLowerInvariant()} twice in the language notebook with neat handwriting.",
            "COMP" => $"Revise {topic.ToLowerInvariant()} and write 5 short questions with answers in the computer notebook.",
            _ => $"Complete the exercise on {topic.ToLowerInvariant()} in the notebook and revise for the class test.",
        };
    }

    private static readonly string[] AcadFeedback =
        ["Good work, keep it up.", "Neat handwriting. Well done.", "Please show more steps.", "Excellent effort.", "Revise the examples once more.", "Very good presentation."];

    private static async Task SeedSampleAcademicsAsync(AppDbContext db, SampleContext ctx)
    {
        var tenantId = ctx.TenantId; var schoolId = ctx.SchoolId; var ayId = ctx.AcademicYearId;
        var by = ctx.CreatedBy;
        var rng = ctx.NewRng(10);
        var today = ctx.Today;
        var sectionIds = ctx.Sections.Select(s => s.Id).ToList();
        var classIds = ctx.Classes.Select(c => c.Id).ToList();
        var teacherById = ctx.Teachers.ToDictionary(t => t.EmployeeId);
        var subjById = ctx.Subjects.GroupBy(s => s.Id).ToDictionary(g => g.Key, g => g.First());
        var sortByClass = ctx.Classes.ToDictionary(c => c.Id, c => c.SortOrder);
        var studentsBySection = ctx.Students.GroupBy(s => s.SectionId).ToDictionary(g => g.Key, g => g.ToList());
        var assignmentsBySection = ctx.Assignments.GroupBy(a => a.SectionId).ToDictionary(g => g.Key, g => g.ToList());
        string CodeOf(Guid subjectId) => subjById.TryGetValue(subjectId, out var s) ? s.Code : "";
        bool InYear(DateOnly d) => d >= ctx.YearStart && d <= ctx.YearEnd;
        var todayIsSchoolDay = today.DayOfWeek != DayOfWeek.Saturday && today.DayOfWeek != DayOfWeek.Sunday && InYear(today);

        var rangeStart = today.AddDays(-50) < ctx.YearStart ? ctx.YearStart : today.AddDays(-50);
        var pastDays = ctx.SchoolDays(rangeStart, today.AddDays(-1)).Where(InYear).TakeLast(30).ToList();

        string MarkerFor(Guid sectionId)
        {
            if (assignmentsBySection.TryGetValue(sectionId, out var list))
                foreach (var a in list)
                    if (CodeOf(a.SubjectId) is "ENG" or "EVS" or "RHY" && teacherById.TryGetValue(a.EmployeeId, out var t)) return t.Name;
            return by;
        }

        // ---------- 1. Student attendance ----------
        var existingSessions = (await db.AttendanceSessions
            .Where(s => s.SchoolId == schoolId && sectionIds.Contains(s.SectionId))
            .Select(s => new { s.SectionId, s.Date }).ToListAsync())
            .Select(s => (s.SectionId, s.Date)).ToHashSet();

        var chronic = new HashSet<Guid>(ctx.Students.OrderBy(_ => rng.Next()).Take(10).Select(s => s.StudentId));
        var sessionsToAdd = new List<AttendanceSession>();
        var recordsToAdd = new List<StudentAttendance>();
        var recentAbsent = new List<(StudentAttendance Rec, AttendanceSession Session, string Marker)>();
        var recentCutoff = pastDays.Count >= 5 ? pastDays[^5] : DateOnly.MinValue;

        var absentRemarks = new[] { "Fever", "Family function", "Not well", "Out of station", "Cold and cough" };
        var secIdx = 0;
        foreach (var sec in ctx.Sections)
        {
            secIdx++;
            if (!studentsBySection.TryGetValue(sec.Id, out var secStudents)) continue;
            var marker = MarkerFor(sec.Id);
            var days = pastDays.ToList();
            var markToday = todayIsSchoolDay && secIdx % 3 != 0; // a third of the registers are still to be submitted today
            if (markToday) days.Add(today);
            foreach (var date in days)
            {
                if (existingSessions.Contains((sec.Id, date))) continue;
                var session = new AttendanceSession
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ayId,
                    ClassId = sec.ClassId, SectionId = sec.Id, Date = date, MarkedBy = marker, CreatedBy = by
                };
                sessionsToAdd.Add(session);
                foreach (var st in secStudents)
                {
                    var r = rng.NextDouble();
                    AttendanceCode code;
                    if (chronic.Contains(st.StudentId)) code = r < 0.38 ? AttendanceCode.Absent : r < 0.46 ? AttendanceCode.Late : AttendanceCode.Present;
                    else code = r < 0.035 ? AttendanceCode.Absent : r < 0.065 ? AttendanceCode.Late : r < 0.08 ? AttendanceCode.Excused
                        : r < 0.092 ? AttendanceCode.ApprovedLeave : AttendanceCode.Present;
                    string? remarks = null;
                    if (code == AttendanceCode.Absent && rng.NextDouble() < 0.35) remarks = absentRemarks[rng.Next(absentRemarks.Length)];
                    else if (code == AttendanceCode.Late && rng.NextDouble() < 0.5) remarks = "Bus delay";
                    var rec = new StudentAttendance
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SessionId = session.Id, StudentId = st.StudentId,
                        Code = code, Remarks = remarks, CreatedBy = by
                    };
                    recordsToAdd.Add(rec);
                    if (code == AttendanceCode.Absent && date >= recentCutoff && date < today) recentAbsent.Add((rec, session, marker));
                }
            }
        }
        db.AttendanceSessions.AddRange(sessionsToAdd);
        await db.SaveChangesAsync();
        for (var i = 0; i < recordsToAdd.Count; i += 4000)
        {
            db.StudentAttendances.AddRange(recordsToAdd.Skip(i).Take(4000));
            await db.SaveChangesAsync();
        }

        // Attendance corrections in mixed states
        var corrStates = new[] { "Pending", "Pending", "Approved", "Rejected", "Approved" };
        var corrReasons = new[] { "Student was present, marked absent by mistake.", "Medical certificate submitted by parent.", "Child arrived after roll call.",
            "Parent called to confirm the child attended.", "Absent on school-approved competition duty." };
        for (var i = 0; i < corrStates.Length && i * 7 < recentAbsent.Count; i++)
        {
            var (rec, session, marker) = recentAbsent[i * 7];
            var state = corrStates[i];
            var requested = i % 2 == 0 ? AttendanceCode.Present : AttendanceCode.Excused;
            db.AttendanceCorrections.Add(new AttendanceCorrection
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, SessionId = session.Id, StudentAttendanceId = rec.Id,
                StudentId = rec.StudentId, OriginalCode = AttendanceCode.Absent, RequestedCode = requested,
                Reason = corrReasons[i], Status = state, RequestedBy = marker,
                DecidedBy = state == "Pending" ? null : by, DecidedAt = state == "Pending" ? null : DateTime.UtcNow.AddDays(-1), CreatedBy = by
            });
            if (state == "Approved") rec.Code = requested;
        }
        await db.SaveChangesAsync();

        // ---------- 2. Timetable ----------
        var periods = await db.TimetablePeriods.Where(p => p.SchoolId == schoolId && p.AcademicYearId == ayId).OrderBy(p => p.SortOrder).ToListAsync();
        if (periods.Count == 0)
        {
            var defs = new (string Name, int Order, string Start, string End, PeriodBand Band)[]
            {
                ("M1", 1, "08:00", "08:45", PeriodBand.Morning), ("M2", 2, "08:45", "09:30", PeriodBand.Morning),
                ("M3", 3, "09:30", "10:15", PeriodBand.Morning), ("E1", 4, "10:45", "11:30", PeriodBand.Evening),
                ("E2", 5, "11:30", "12:15", PeriodBand.Evening), ("E3", 6, "12:15", "13:00", PeriodBand.Evening),
                ("E4", 7, "13:45", "14:30", PeriodBand.Evening),
            };
            foreach (var d in defs)
                db.TimetablePeriods.Add(new TimetablePeriod
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ayId, Name = d.Name, SortOrder = d.Order,
                    StartTime = TimeOnly.Parse(d.Start), EndTime = TimeOnly.Parse(d.End), Band = d.Band, CreatedBy = by
                });
            await db.SaveChangesAsync();
            periods = await db.TimetablePeriods.Where(p => p.SchoolId == schoolId && p.AcademicYearId == ayId).OrderBy(p => p.SortOrder).ToListAsync();
        }
        periods = periods.Take(7).ToList();

        var existingSlots = await db.TimetableSlots.Where(s => s.SchoolId == schoolId && s.AcademicYearId == ayId)
            .Select(s => new { s.SectionId, s.EmployeeId, s.DayOfWeek, s.PeriodId }).ToListAsync();
        var slotSections = existingSlots.Select(s => s.SectionId).ToHashSet();
        var busy = existingSlots.Select(s => (s.EmployeeId, s.DayOfWeek, s.PeriodId)).ToHashSet();

        var need = new Dictionary<(Guid Sec, Guid Subj), int>();
        var teacherOf = new Dictionary<(Guid Sec, Guid Subj), Guid>();
        var schedSections = new List<Section>();
        foreach (var sec in ctx.Sections)
        {
            if (slotSections.Contains(sec.Id) || !assignmentsBySection.TryGetValue(sec.Id, out var al)) continue;
            schedSections.Add(sec);
            var sort = sortByClass[sec.ClassId];
            foreach (var a in al)
            {
                var n = AcadPeriodsPerWeek(CodeOf(a.SubjectId), sort);
                if (n <= 0) continue;
                need[(sec.Id, a.SubjectId)] = n;
                teacherOf[(sec.Id, a.SubjectId)] = a.EmployeeId;
            }
        }

        var newSlots = new List<TimetableSlot>();
        for (var day = 1; day <= 5; day++)
        {
            var usedToday = new Dictionary<(Guid, Guid), int>();
            var prevSubject = new Dictionary<Guid, Guid>();
            for (var pi = 0; pi < periods.Count; pi++)
            {
                var period = periods[pi];
                var order = schedSections
                    .OrderByDescending(s => need.Where(kv => kv.Key.Sec == s.Id).Sum(kv => kv.Value))
                    .ThenBy(_ => rng.Next()).ToList();
                foreach (var sec in order)
                {
                    var cands = need.Where(kv => kv.Key.Sec == sec.Id && kv.Value > 0)
                        .Select(kv => kv.Key.Subj)
                        .Where(sj => (usedToday.TryGetValue((sec.Id, sj), out var u) ? u : 0) < 2)
                        .Where(sj => !busy.Contains((teacherOf[(sec.Id, sj)], day, period.Id)))
                        .ToList();
                    if (cands.Count == 0) continue;
                    var prev = prevSubject.TryGetValue(sec.Id, out var pv) ? pv : Guid.Empty;
                    var pool = cands.Where(sj => sj != prev).ToList();
                    if (pool.Count == 0) pool = cands;
                    var pick = pool.OrderByDescending(sj => need[(sec.Id, sj)]).ThenBy(_ => rng.Next()).First();
                    var emp = teacherOf[(sec.Id, pick)];
                    busy.Add((emp, day, period.Id));
                    need[(sec.Id, pick)]--;
                    usedToday[(sec.Id, pick)] = (usedToday.TryGetValue((sec.Id, pick), out var uu) ? uu : 0) + 1;
                    prevSubject[sec.Id] = pick;
                    newSlots.Add(new TimetableSlot
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ayId, ClassId = sec.ClassId,
                        SectionId = sec.Id, DayOfWeek = day, PeriodId = period.Id, SubjectId = pick, EmployeeId = emp, CreatedBy = by
                    });
                }
            }
        }
        db.TimetableSlots.AddRange(newSlots);
        await db.SaveChangesAsync();

        // Substitutions: a few teachers on approved leave for today (or the next school day) and the day after
        var leaveByDate = new Dictionary<DateOnly, HashSet<Guid>>();
        var d0 = today;
        while (d0.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) d0 = d0.AddDays(1);
        var d1 = d0.AddDays(1);
        while (d1.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) d1 = d1.AddDays(1);
        if (InYear(d0) && newSlots.Count > 0)
        {
            var leaveType = await db.LeaveTypes.FirstOrDefaultAsync(l => l.SchoolId == schoolId);
            if (leaveType is null)
            {
                leaveType = new LeaveType { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = "Casual Leave", MaxDaysPerYear = 12, CreatedBy = by };
                db.LeaveTypes.Add(leaveType);
                await db.SaveChangesAsync();
            }
            var leaveTeachers = newSlots.Select(s => s.EmployeeId).Distinct().OrderBy(_ => rng.Next()).Take(4).ToList();
            var leaveDates = new[] { d0, d0, InYear(d1) ? d1 : d0, InYear(d1) ? d1 : d0 };
            var leaveReasons = new[] { "Fever and rest advised", "Family function", "Medical appointment", "Personal work" };
            var onLeave = new HashSet<(Guid, DateOnly)>();
            for (var i = 0; i < leaveTeachers.Count; i++) onLeave.Add((leaveTeachers[i], leaveDates[i]));
            var needs = new List<SubstitutionNeed>();
            for (var i = 0; i < leaveTeachers.Count; i++)
            {
                var teacher = leaveTeachers[i]; var date = leaveDates[i];
                var leave = new LeaveRequest
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, EmployeeId = teacher, LeaveTypeId = leaveType.Id, FromDate = date, ToDate = date,
                    Reason = leaveReasons[i], Status = "Approved", ApprovedBy = by, ApprovedAt = DateTime.UtcNow.AddHours(-6), CreatedBy = by
                };
                db.LeaveRequests.Add(leave);
                if (!leaveByDate.TryGetValue(date, out var hs)) leaveByDate[date] = hs = new HashSet<Guid>();
                hs.Add(teacher);
                var dow = (int)date.DayOfWeek;
                var slots = newSlots.Where(s => s.EmployeeId == teacher && s.DayOfWeek == dow).OrderBy(s => periods.FindIndex(p => p.Id == s.PeriodId)).Take(5).ToList();
                for (var k = 0; k < slots.Count; k++)
                {
                    var slot = slots[k];
                    var assign = i == 0 || (i == 1 && k % 2 == 0) || (i == 2 && k == 0);
                    Guid? substitute = null;
                    if (assign)
                    {
                        var sameSubject = ctx.Teachers.Where(t => t.SubjectCode == CodeOf(slot.SubjectId));
                        var any = ctx.Teachers.AsEnumerable();
                        substitute = sameSubject.Concat(any)
                            .Select(t => t.EmployeeId)
                            .FirstOrDefault(e => e != teacher && !busy.Contains((e, dow, slot.PeriodId)) && !onLeave.Contains((e, date)));
                        if (substitute == Guid.Empty) substitute = null;
                        if (substitute is not null) busy.Add((substitute.Value, dow, slot.PeriodId));
                    }
                    needs.Add(new SubstitutionNeed
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, LeaveRequestId = leave.Id, TimetableSlotId = slot.Id,
                        Date = date, PeriodId = slot.PeriodId, ClassId = slot.ClassId, SectionId = slot.SectionId, SubjectId = slot.SubjectId,
                        OriginalEmployeeId = teacher, SubstituteEmployeeId = substitute,
                        Status = substitute is null ? SubstitutionStatus.Open : SubstitutionStatus.Assigned, CreatedBy = by
                    });
                }
            }
            await db.SaveChangesAsync();
            db.SubstitutionNeeds.AddRange(needs);
            await db.SaveChangesAsync();
        }

        // ---------- Employee attendance ----------
        var empDays = pastDays.ToList();
        if (todayIsSchoolDay) empDays.Add(today);
        var empRows = new List<EmployeeAttendance>();
        foreach (var emp in ctx.Employees)
        {
            var isDriver = emp.EmployeeCode.StartsWith("SMP-D", StringComparison.Ordinal);
            foreach (var date in empDays)
            {
                var r = rng.NextDouble();
                var code = leaveByDate.TryGetValue(date, out var lv) && lv.Contains(emp.Id) ? AttendanceCode.ApprovedLeave
                    : r < 0.035 ? AttendanceCode.Absent : r < 0.075 ? AttendanceCode.Late : r < 0.095 ? AttendanceCode.ApprovedLeave : AttendanceCode.Present;
                TimeOnly? cin = null, cout = null;
                if (code is AttendanceCode.Present or AttendanceCode.Late)
                {
                    var baseIn = isDriver ? 6 * 60 + 20 : 7 * 60 + 35;
                    var m = baseIn + rng.Next(0, 18) + (code == AttendanceCode.Late ? 20 + rng.Next(0, 25) : 0);
                    cin = new TimeOnly(m / 60, m % 60);
                    if (date < today)
                    {
                        var o = (isDriver ? 16 * 60 + 10 : 14 * 60 + 30) + rng.Next(0, 55);
                        cout = new TimeOnly(o / 60, o % 60);
                    }
                }
                empRows.Add(new EmployeeAttendance
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, EmployeeId = emp.Id, Date = date, CheckIn = cin, CheckOut = cout,
                    Source = "Biometric", Code = code, CreatedBy = by
                });
            }
        }
        for (var i = 0; i < empRows.Count; i += 4000) db.EmployeeAttendances.AddRange(empRows.Skip(i).Take(4000));
        await db.SaveChangesAsync();

        // ---------- 3. Weekly lesson plans ----------
        var thisWeek = today.AddDays(-(((int)today.DayOfWeek + 6) % 7));
        var weeks = new[] { thisWeek, thisWeek.AddDays(-7) }.Where(w => w.AddDays(4) >= ctx.YearStart && w <= ctx.YearEnd).ToList();
        var existingPlans = (await db.WeeklyLessonPlans.Where(p => p.SchoolId == schoolId && sectionIds.Contains(p.SectionId))
            .Select(p => new { p.WeekStart, p.SectionId, p.SubjectId, p.EmployeeId }).ToListAsync())
            .Select(p => (p.WeekStart, p.SectionId, p.SubjectId, p.EmployeeId)).ToHashSet();
        var planCodes = new HashSet<string> { "ENG", "MATH", "SCI", "EVS", "HIN", "SS", "TEL", "COMP" };
        var plans = new List<WeeklyLessonPlan>();
        var planDays = new List<WeeklyLessonPlanDay>();
        foreach (var sec in ctx.Sections)
        {
            if (!assignmentsBySection.TryGetValue(sec.Id, out var al)) continue;
            var sort = sortByClass[sec.ClassId];
            foreach (var a in al)
            {
                var code = CodeOf(a.SubjectId);
                if (!planCodes.Contains(code) && !(sort <= 0 && code is "RHY")) continue;
                foreach (var wk in weeks)
                {
                    if (wk != thisWeek && rng.NextDouble() < 0.4) continue;
                    if (wk == thisWeek && rng.NextDouble() < 0.07) continue; // a few teachers have not submitted yet
                    if (existingPlans.Contains((wk, sec.Id, a.SubjectId, a.EmployeeId))) continue;
                    var plan = new WeeklyLessonPlan
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ayId, WeekStart = wk,
                        ClassId = sec.ClassId, SectionId = sec.Id, SubjectId = a.SubjectId, EmployeeId = a.EmployeeId, CreatedBy = by
                    };
                    plans.Add(plan);
                    var topics = AcadTopics(code, sort);
                    var start = (wk.DayNumber / 7 * 5 + Math.Abs(sec.Id.GetHashCode() % 7)) % topics.Length;
                    var perWeek = Math.Max(1, AcadPeriodsPerWeek(code, sort));
                    for (var d = 1; d <= 5; d++)
                        planDays.Add(new WeeklyLessonPlanDay
                        {
                            Id = Guid.NewGuid(), TenantId = tenantId, PlanId = plan.Id, DayOfWeek = d,
                            Topic = topics[(start + d - 1 + (perWeek > 4 ? 0 : d % 2)) % topics.Length], CreatedBy = by
                        });
                }
            }
        }
        db.WeeklyLessonPlans.AddRange(plans);
        await db.SaveChangesAsync();
        db.WeeklyLessonPlanDays.AddRange(planDays);
        await db.SaveChangesAsync();

        // ---------- 4. Class diary (last 10 school days) ----------
        var diaryDays = pastDays.TakeLast(10).ToList();
        var existingDiary = (await db.ClassDiaries.Where(c => c.SchoolId == schoolId && sectionIds.Contains(c.SectionId))
            .Select(c => new { c.Date, c.SectionId, c.EmployeeId, c.SubjectId }).ToListAsync())
            .Select(c => (c.Date, c.SectionId, c.EmployeeId, c.SubjectId)).ToHashSet();
        var diaries = new List<ClassDiary>();
        foreach (var sec in ctx.Sections)
        {
            if (!assignmentsBySection.TryGetValue(sec.Id, out var al) || al.Count == 0) continue;
            var sort = sortByClass[sec.ClassId];
            var main = al.Where(a => CodeOf(a.SubjectId) is not ("PE" or "ART")).ToList();
            if (main.Count == 0) continue;
            for (var di = 0; di < diaryDays.Count; di++)
            {
                var date = diaryDays[di];
                for (var j = 0; j < 3; j++)
                {
                    var a = main[(di * 2 + j) % main.Count];
                    if (rng.NextDouble() < 0.08) continue; // missed diary entry
                    if (existingDiary.Contains((date, sec.Id, a.EmployeeId, (Guid?)a.SubjectId))) continue;
                    var code = CodeOf(a.SubjectId);
                    var topics = AcadTopics(code, sort);
                    var topic = topics[(date.DayNumber + Math.Abs(sec.Id.GetHashCode() % 5)) % topics.Length];
                    var late = rng.NextDouble() < 0.1;
                    diaries.Add(new ClassDiary
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ayId, Date = date,
                        ClassId = sec.ClassId, SectionId = sec.Id, SubjectId = a.SubjectId, EmployeeId = a.EmployeeId,
                        Mode = DiaryEntryMode.Digital,
                        Notes = $"Covered {topic.ToLowerInvariant()} in class. Children completed the classwork in their notebooks.",
                        Homework = sort <= 0 ? $"Practise {topic.ToLowerInvariant()} at home with parents."
                            : $"Revise {topic.ToLowerInvariant()} and complete the practice questions in the notebook.",
                        SubmittedAt = date.ToDateTime(late ? new TimeOnly(11, 45) : new TimeOnly(9, 40), DateTimeKind.Utc),
                        IsLate = late, CreatedBy = by
                    });
                    existingDiary.Add((date, sec.Id, a.EmployeeId, (Guid?)a.SubjectId));
                }
            }
        }
        db.ClassDiaries.AddRange(diaries);
        await db.SaveChangesAsync();

        // ---------- 5. Homework and submissions ----------
        var taId = new Dictionary<(Guid, Guid, Guid), Guid>();
        foreach (var r in await db.TeacherAssignments.Where(a => a.AcademicYearId == ayId && sectionIds.Contains(a.SectionId))
                     .Select(a => new { a.Id, a.SectionId, a.SubjectId, a.EmployeeId }).ToListAsync())
            taId[(r.SectionId, r.SubjectId, r.EmployeeId)] = r.Id;

        DateOnly NextWeekday(DateOnly d)
        {
            while (d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) d = d.AddDays(1);
            return d;
        }

        var homeworks = new List<Homework>();
        var submissions = new List<HomeworkSubmission>();
        var hwSec = 0;
        foreach (var sec in ctx.Sections)
        {
            hwSec++;
            if (!assignmentsBySection.TryGetValue(sec.Id, out var al)) continue;
            var sort = sortByClass[sec.ClassId];
            var cands = al.Where(a => CodeOf(a.SubjectId) is not ("PE" or "ART" or "RHY") && taId.ContainsKey((sec.Id, a.SubjectId, a.EmployeeId))).ToList();
            if (cands.Count == 0) continue;
            var secStudents = studentsBySection.TryGetValue(sec.Id, out var ss) ? ss : new List<SampleStudent>();
            for (var n = 0; n < Math.Min(4, cands.Count); n++)
            {
                var a = cands[(hwSec + n) % cands.Count];
                var code = CodeOf(a.SubjectId);
                var topics = AcadTopics(code, sort);
                for (var kind = 0; kind < 2; kind++)
                {
                    var past = kind == 0;
                    var topic = topics[(hwSec + n * 3 + kind) % topics.Length];
                    var issue = past ? today.AddDays(-(6 + rng.Next(0, 5))) : today.AddDays(-rng.Next(0, 3));
                    issue = NextWeekday(issue);
                    var due = NextWeekday(past ? issue.AddDays(2 + rng.Next(0, 3)) : issue.AddDays(3 + rng.Next(0, 4)));
                    if (past && due >= today) due = today.AddDays(-1);
                    if (!past && due <= today) due = NextWeekday(today.AddDays(2));
                    if (!InYear(issue) || !InYear(due)) continue;
                    var published = past || rng.NextDouble() > 0.06;
                    var hw = new Homework
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, TeacherAssignmentId = taId[(sec.Id, a.SubjectId, a.EmployeeId)],
                        Title = string.Format(AcadHomeworkTitles[(hwSec + n + kind) % AcadHomeworkTitles.Length], topic),
                        Instructions = AcadHomeworkInstruction(code, sort, topic, hwSec + n + kind),
                        IssueDate = issue, DueDate = due, IsPublished = published, CreatedBy = by
                    };
                    homeworks.Add(hw);
                    if (!published) continue;
                    foreach (var st in secStudents)
                    {
                        var r = rng.NextDouble();
                        DateOnly subDate;
                        if (past)
                        {
                            if (r > 0.88) continue;
                            var span = Math.Max(1, due.DayNumber - issue.DayNumber);
                            subDate = r > 0.82 ? due.AddDays(1) : issue.AddDays(rng.Next(1, span + 1));
                        }
                        else
                        {
                            if (r > 0.2 || issue >= today) continue;
                            subDate = issue.AddDays(1) > today ? today : issue.AddDays(1);
                        }
                        if (subDate > today) subDate = today;
                        submissions.Add(new HomeworkSubmission
                        {
                            Id = Guid.NewGuid(), TenantId = tenantId, HomeworkId = hw.Id, StudentId = st.StudentId,
                            SubmittedAt = subDate.ToDateTime(new TimeOnly(4 + rng.Next(0, 9), rng.Next(0, 60)), DateTimeKind.Utc),
                            FeedbackByTeacher = rng.NextDouble() < 0.25 ? AcadFeedback[rng.Next(AcadFeedback.Length)] : null, CreatedBy = by
                        });
                    }
                }
            }
        }
        db.Homeworks.AddRange(homeworks);
        await db.SaveChangesAsync();
        for (var i = 0; i < submissions.Count; i += 4000)
        {
            db.HomeworkSubmissions.AddRange(submissions.Skip(i).Take(4000));
            await db.SaveChangesAsync();
        }
    }
}
