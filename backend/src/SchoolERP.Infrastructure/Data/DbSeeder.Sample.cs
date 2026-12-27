using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Data;

// SAMPLE SCHOOL (Nursery to Class 10). Invented demo data only, clearly marked by the "SMP-" prefix on student
// and employee codes. It never changes or deletes existing rows and does nothing unless it is asked for
// (SEED_SAMPLE_SCHOOL=true at start-up, or the "Load sample school" action in Settings, which takes a backup first).

public sealed record SampleStudent(Guid StudentId, string Code, string FirstName, string LastName, Guid ClassId, Guid SectionId,
    int ClassSort, Guid GuardianId, string GuardianName, string GuardianPhone, Guid EnrollmentId);

public sealed record SampleTeacher(Guid EmployeeId, string Code, string Name, string SubjectCode);

public sealed record SampleAssignment(Guid EmployeeId, Guid SubjectId, Guid ClassId, Guid SectionId);

/// <summary>Everything the per-area sample seeders need. Only ids and plain values; never navigation properties.</summary>
public sealed class SampleContext
{
    public Guid TenantId { get; init; }
    public Guid SchoolId { get; init; }
    public Guid AcademicYearId { get; init; }
    public DateOnly YearStart { get; init; }
    public DateOnly YearEnd { get; init; }
    public DateOnly Today { get; init; } = DateOnly.FromDateTime(DateTime.UtcNow);
    public string CreatedBy => "sample";

    public List<Class> Classes { get; } = [];
    public List<Section> Sections { get; } = [];
    public List<Subject> Subjects { get; } = [];
    /// <summary>Subjects taught in each class, keyed by class id.</summary>
    public Dictionary<Guid, List<Subject>> SubjectsByClass { get; } = [];
    public List<SampleTeacher> Teachers { get; } = [];
    /// <summary>All sample employees (teaching and non-teaching).</summary>
    public List<Employee> Employees { get; } = [];
    public List<SampleAssignment> Assignments { get; } = [];
    public List<SampleStudent> Students { get; } = [];

    public Random NewRng(int salt) => new(20260 + salt);

    /// <summary>Monday to Friday dates in [from, to].</summary>
    public IEnumerable<DateOnly> SchoolDays(DateOnly from, DateOnly to)
    {
        for (var d = from; d <= to; d = d.AddDays(1))
            if (d.DayOfWeek != DayOfWeek.Saturday && d.DayOfWeek != DayOfWeek.Sunday) yield return d;
    }

    public Class? ClassById(Guid id) => Classes.FirstOrDefault(c => c.Id == id);
    public Section? SectionById(Guid id) => Sections.FirstOrDefault(s => s.Id == id);
}

public static partial class DbSeeder
{
    private static readonly string[] SampleClassNames =
        ["Nursery", "LKG", "UKG", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10"];

    private static readonly string[] MaleNames =
        ["Aarav", "Vihaan", "Aditya", "Arjun", "Rohan", "Karthik", "Sai", "Ishaan", "Dev", "Rahul", "Nikhil", "Pranav", "Harsh", "Kabir", "Manish",
         "Varun", "Tarun", "Yash", "Aniket", "Sourav", "Rithvik", "Laksh", "Mohan", "Naveen", "Siddharth"];
    private static readonly string[] FemaleNames =
        ["Ananya", "Diya", "Aadhya", "Saanvi", "Kiara", "Meera", "Priya", "Ishita", "Navya", "Riya", "Sneha", "Pooja", "Lakshmi", "Kavya", "Tanvi",
         "Anika", "Myra", "Sara", "Divya", "Harini", "Nandini", "Swathi", "Pallavi", "Vaishnavi", "Zoya"];
    private static readonly string[] Surnames =
        ["Sharma", "Reddy", "Patel", "Iyer", "Naidu", "Rao", "Kumar", "Singh", "Gupta", "Mehta", "Nair", "Verma", "Joshi", "Chowdary", "Menon",
         "Shah", "Das", "Bose", "Khan", "Pillai"];

    // Teacher roster: (first name, last name, subject code). Each teacher teaches one subject across several sections.
    private static readonly (string First, string Last, string Subject)[] SampleTeacherRoster =
    [
        ("Sunita", "Rao", "ENG"), ("Rajesh", "Kumar", "ENG"), ("Farah", "Khan", "ENG"), ("Michael", "D'Souza", "ENG"), ("Anitha", "Pillai", "ENG"),
        ("Geeta", "Verma", "HIN"), ("Mohan", "Lal", "HIN"), ("Rekha", "Joshi", "HIN"),
        ("Lakshmi", "Prasad", "TEL"), ("Venkat", "Naidu", "TEL"), ("Padma", "Reddy", "TEL"),
        ("Suresh", "Babu", "MATH"), ("Neha", "Gupta", "MATH"), ("Arun", "Menon", "MATH"), ("Deepa", "Nair", "MATH"), ("Imran", "Shaikh", "MATH"), ("Kavitha", "Iyer", "MATH"),
        ("Ramesh", "Chandra", "SCI"), ("Swati", "Mehta", "SCI"), ("Vikram", "Singh", "SCI"), ("Pooja", "Bose", "SCI"), ("Harish", "Rao", "SCI"),
        ("Usha", "Rani", "EVS"), ("Sandhya", "Das", "EVS"), ("Meena", "Kumari", "EVS"),
        ("Prakash", "Shah", "SS"), ("Anjali", "Sharma", "SS"), ("Gopal", "Krishna", "SS"), ("Shalini", "Patel", "SS"),
        ("Ravi", "Teja", "COMP"), ("Sneha", "Kapoor", "COMP"), ("Tarun", "Bhatia", "COMP"),
        ("Coach", "Anand", "PE"), ("Coach", "Sheela", "PE"),
        ("Bhavna", "Desai", "ART"), ("Irfan", "Ali", "ART"),
        ("Jyothi", "Murthy", "RHY"), ("Prema", "Latha", "RHY")
    ];

    // (code, name, isLanguage)
    private static readonly (string Code, string Name, bool Lang)[] SampleSubjects =
    [
        ("ENG", "English", false), ("HIN", "Hindi", true), ("TEL", "Telugu", true), ("MATH", "Mathematics", false),
        ("SCI", "Science", false), ("EVS", "Environmental Studies", false), ("SS", "Social Studies", false),
        ("COMP", "Computer Science", false), ("PE", "Physical Education", false), ("ART", "Art and Craft", false),
        ("RHY", "Rhymes and Stories", false)
    ];

    private static string[] SubjectCodesFor(int sort) => sort switch
    {
        <= 0 => ["ENG", "MATH", "EVS", "RHY", "ART", "PE"],                       // Nursery, LKG, UKG
        <= 2 => ["ENG", "HIN", "TEL", "MATH", "EVS", "COMP", "ART", "PE"],        // Grades 1-2
        <= 5 => ["ENG", "HIN", "TEL", "MATH", "SCI", "SS", "COMP", "ART", "PE"],  // Grades 3-5
        <= 8 => ["ENG", "HIN", "TEL", "MATH", "SCI", "SS", "COMP", "PE"],         // Grades 6-8
        _ => ["ENG", "HIN", "TEL", "MATH", "SCI", "SS", "COMP", "PE"]             // Grades 9-10
    };

    private static string StageFor(int sort) => sort <= 0 ? "Pre-primary" : sort <= 5 ? "Primary" : sort <= 8 ? "Middle" : "High";

    /// <summary>True when sample data is switched on for start-up via SEED_SAMPLE_SCHOOL=true.</summary>
    public static bool SampleSchoolRequestedAtStartup() =>
        string.Equals(Environment.GetEnvironmentVariable("SEED_SAMPLE_SCHOOL"), "true", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Loads the sample school into an existing school. Safe to call again: it stops if sample students already exist.
    /// Returns a short summary, or the reason nothing was loaded. Each area is isolated, so one failure does not stop the rest.
    /// </summary>
    public static async Task<string> SeedSampleSchoolAsync(AppDbContext db, Guid tenantId, Guid schoolId, bool force)
    {
        if (!force && !SampleSchoolRequestedAtStartup()) return "Sample school not requested.";
        if (await db.Students.AnyAsync(s => s.SchoolId == schoolId && s.StudentCode.StartsWith("SMP-")))
            return "Sample school is already loaded.";

        var ay = await db.AcademicYears.FirstOrDefaultAsync(a => a.SchoolId == schoolId && a.IsCurrent)
                 ?? await db.AcademicYears.FirstOrDefaultAsync(a => a.SchoolId == schoolId);
        if (ay is null) return "No academic year exists for this school.";

        var ctx = new SampleContext { TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ay.Id, YearStart = ay.StartDate, YearEnd = ay.EndDate };
        var log = new List<string>();

        try
        {
            await BuildSampleCoreAsync(db, ctx);
            log.Add($"{ctx.Classes.Count} classes, {ctx.Sections.Count} sections, {ctx.Teachers.Count} teachers, {ctx.Students.Count} students");
        }
        catch (Exception ex)
        {
            db.ChangeTracker.Clear();
            Console.WriteLine($"[sample] core failed: {ex.GetBaseException().Message}");
            return "Sample school could not be created: " + ex.GetBaseException().Message;
        }

        var areas = new (string Name, Func<AppDbContext, SampleContext, Task> Run)[]
        {
            ("academics", SeedSampleAcademicsAsync),
            ("exams", SeedSampleExamsAsync),
            ("finance", SeedSampleFinanceAsync),
            ("people", SeedSamplePeopleAsync),
            ("operations", SeedSampleOperationsAsync),
            ("website", SeedSampleWebsiteAsync),
        };
        foreach (var (name, run) in areas)
        {
            try
            {
                await run(db, ctx);
                await db.SaveChangesAsync();
                log.Add(name + ": ok");
            }
            catch (Exception ex)
            {
                db.ChangeTracker.Clear();
                var msg = ex.GetBaseException().Message;
                Console.WriteLine($"[sample] {name} failed: {msg}");
                log.Add($"{name}: skipped ({msg})");
            }
        }
        return string.Join("; ", log);
    }

    private static async Task BuildSampleCoreAsync(AppDbContext db, SampleContext ctx)
    {
        var tenantId = ctx.TenantId; var schoolId = ctx.SchoolId;
        var rng = ctx.NewRng(1);

        // Classes and sections (A and B) for Nursery to Grade 10. Existing classes are kept as they are.
        var existingClasses = await db.Classes.Where(c => c.SchoolId == schoolId).ToListAsync();
        for (var i = 0; i < SampleClassNames.Length; i++)
        {
            var name = SampleClassNames[i];
            var sort = i - 2; // Nursery=-2, LKG=-1, UKG=0, Grade 1=1 ... Grade 10=10
            var cls = existingClasses.FirstOrDefault(c => string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase));
            if (cls is null)
            {
                cls = new Class { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = name, SortOrder = sort, Stage = StageFor(sort), CreatedBy = ctx.CreatedBy };
                db.Classes.Add(cls);
                existingClasses.Add(cls);
            }
            else if (string.IsNullOrWhiteSpace(cls.Stage)) cls.Stage = StageFor(cls.SortOrder);
            ctx.Classes.Add(cls);
        }
        await db.SaveChangesAsync();

        var classIds = ctx.Classes.Select(c => c.Id).ToList();
        var existingSections = await db.Sections.Where(s => classIds.Contains(s.ClassId)).ToListAsync();
        foreach (var cls in ctx.Classes)
            foreach (var sn in new[] { "A", "B" })
            {
                var sec = existingSections.FirstOrDefault(s => s.ClassId == cls.Id && s.Name == sn);
                if (sec is null)
                {
                    sec = new Section { Id = Guid.NewGuid(), TenantId = tenantId, ClassId = cls.Id, Name = sn, Capacity = 40, CreatedBy = ctx.CreatedBy };
                    db.Sections.Add(sec);
                    existingSections.Add(sec);
                }
                ctx.Sections.Add(sec);
            }
        await db.SaveChangesAsync();

        // Subjects
        var existingSubjects = await db.Subjects.Where(s => s.SchoolId == schoolId).ToListAsync();
        foreach (var (code, name, lang) in SampleSubjects)
        {
            var sub = existingSubjects.FirstOrDefault(s => string.Equals(s.Code, code, StringComparison.OrdinalIgnoreCase));
            if (sub is null)
            {
                sub = new Subject { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = name, Code = code, IsLanguage = lang, CreatedBy = ctx.CreatedBy };
                db.Subjects.Add(sub);
                existingSubjects.Add(sub);
            }
            ctx.Subjects.Add(sub);
        }
        await db.SaveChangesAsync();
        foreach (var cls in ctx.Classes)
        {
            var codes = SubjectCodesFor(cls.SortOrder);
            ctx.SubjectsByClass[cls.Id] = ctx.Subjects.Where(s => codes.Contains(s.Code, StringComparer.OrdinalIgnoreCase)).ToList();
        }

        // Staff: departments and designations
        var depts = await db.Departments.Where(d => d.SchoolId == schoolId).ToListAsync();
        var desigs = await db.Designations.Where(d => d.SchoolId == schoolId).ToListAsync();
        Department Dept(string name)
        {
            var d = depts.FirstOrDefault(x => x.Name == name);
            if (d is null) { d = new Department { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = name, CreatedBy = ctx.CreatedBy }; db.Departments.Add(d); depts.Add(d); }
            return d;
        }
        Designation Desig(string name)
        {
            var d = desigs.FirstOrDefault(x => x.Name == name);
            if (d is null) { d = new Designation { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = name, CreatedBy = ctx.CreatedBy }; db.Designations.Add(d); desigs.Add(d); }
            return d;
        }
        var teaching = Dept("Teaching"); var admin = Dept("Administration"); var transport = Dept("Transport"); var financeDept = Dept("Finance");
        var teacherDesig = Desig("Teacher"); var seniorDesig = Desig("Senior Teacher"); var driverDesig = Desig("Driver");
        var officeDesig = Desig("Office Manager"); var acctDesig = Desig("Accountant"); var libDesig = Desig("Librarian"); var recepDesig = Desig("Receptionist");
        await db.SaveChangesAsync();

        Employee NewEmployee(string code, string first, string last, Guid deptId, Guid desigId, decimal basic, int joinYear)
        {
            var e = new Employee
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, EmployeeCode = code, FirstName = first, LastName = last,
                Email = $"{first}.{last}".Replace(" ", "").Replace("'", "").ToLowerInvariant() + "@sample.school.edu",
                Phone = $"97{(30000000 + ctx.Employees.Count * 911):D8}",
                DepartmentId = deptId, DesignationId = desigId, JoiningDate = new DateOnly(joinYear, 6, 1),
                Status = EmployeeStatus.Active, BasicSalary = basic, CreatedBy = ctx.CreatedBy
            };
            db.Employees.Add(e);
            ctx.Employees.Add(e);
            return e;
        }

        for (var i = 0; i < SampleTeacherRoster.Length; i++)
        {
            var (first, last, subject) = SampleTeacherRoster[i];
            var senior = i % 5 == 0;
            var e = NewEmployee($"SMP-T{i + 1:D2}", first, last, teaching.Id, senior ? seniorDesig.Id : teacherDesig.Id,
                senior ? 52000 : 38000 + (i % 4) * 2000, 2016 + i % 9);
            ctx.Teachers.Add(new SampleTeacher(e.Id, e.EmployeeCode, $"{first} {last}", subject));
        }
        NewEmployee("SMP-A01", "Kamala", "Devi", admin.Id, officeDesig.Id, 42000, 2015);
        NewEmployee("SMP-A02", "Rohit", "Saxena", financeDept.Id, acctDesig.Id, 40000, 2018);
        NewEmployee("SMP-A03", "Preeti", "Nambiar", financeDept.Id, acctDesig.Id, 36000, 2020);
        NewEmployee("SMP-A04", "Sridevi", "Kulkarni", admin.Id, libDesig.Id, 34000, 2019);
        NewEmployee("SMP-A05", "Anil", "Mishra", admin.Id, recepDesig.Id, 26000, 2021);
        NewEmployee("SMP-D01", "Ramu", "Yadav", transport.Id, driverDesig.Id, 24000, 2017);
        NewEmployee("SMP-D02", "Bhaskar", "Raju", transport.Id, driverDesig.Id, 24000, 2018);
        NewEmployee("SMP-D03", "Salim", "Pasha", transport.Id, driverDesig.Id, 23000, 2020);
        NewEmployee("SMP-D04", "Gurpreet", "Singh", transport.Id, driverDesig.Id, 25000, 2016);
        await db.SaveChangesAsync();

        // Teacher assignments: one teacher per section and subject, shared round-robin among teachers of that subject.
        var existingAssign = await db.TeacherAssignments
            .Where(a => a.AcademicYearId == ctx.AcademicYearId && classIds.Contains(a.ClassId))
            .Select(a => new { a.SectionId, a.SubjectId }).ToListAsync();
        var taken = existingAssign.Select(a => (a.SectionId, a.SubjectId)).ToHashSet();
        var turn = new Dictionary<string, int>();
        foreach (var sec in ctx.Sections)
            foreach (var sub in ctx.SubjectsByClass[sec.ClassId])
            {
                if (taken.Contains((sec.Id, sub.Id))) continue;
                var pool = ctx.Teachers.Where(t => string.Equals(t.SubjectCode, sub.Code, StringComparison.OrdinalIgnoreCase)).ToList();
                if (pool.Count == 0) continue;
                turn.TryGetValue(sub.Code, out var n);
                turn[sub.Code] = n + 1;
                var teacher = pool[n % pool.Count];
                db.TeacherAssignments.Add(new TeacherAssignment
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, AcademicYearId = ctx.AcademicYearId, EmployeeId = teacher.EmployeeId,
                    SubjectId = sub.Id, ClassId = sec.ClassId, SectionId = sec.Id,
                    CanTakeAttendance = sub.Code is "ENG" or "EVS" or "RHY", CanSetHomework = true, CanEnterMarks = true, IsActive = true, CreatedBy = ctx.CreatedBy
                });
                ctx.Assignments.Add(new SampleAssignment(teacher.EmployeeId, sub.Id, sec.ClassId, sec.Id));
            }
        await db.SaveChangesAsync();

        // Students and guardians: 10 per section
        var seq = 0;
        foreach (var sec in ctx.Sections)
        {
            var cls = ctx.Classes.First(c => c.Id == sec.ClassId);
            for (var r = 1; r <= 10; r++)
            {
                seq++;
                var girl = rng.Next(2) == 0;
                var first = (girl ? FemaleNames : MaleNames)[rng.Next(girl ? FemaleNames.Length : MaleNames.Length)];
                var last = Surnames[rng.Next(Surnames.Length)];
                var age = 5 + cls.SortOrder;
                var dob = new DateOnly(ctx.YearStart.Year - age, rng.Next(1, 13), rng.Next(1, 29));
                var student = new Student
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, StudentCode = $"SMP-{seq:D4}",
                    FirstName = first, LastName = last, DateOfBirth = dob, Status = StudentStatus.Active, CreatedBy = ctx.CreatedBy
                };
                var fatherFirst = MaleNames[rng.Next(MaleNames.Length)];
                var guardian = new Guardian
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, FirstName = fatherFirst, LastName = last,
                    Phone = $"98{(48000000 + seq * 137):D8}", Email = $"parent{seq:D4}@sample.school.edu", CreatedBy = ctx.CreatedBy
                };
                var enrollment = new StudentEnrollment
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, StudentId = student.Id, AcademicYearId = ctx.AcademicYearId,
                    ClassId = sec.ClassId, SectionId = sec.Id, RollNumber = r.ToString(), EffectiveFrom = ctx.YearStart, CreatedBy = ctx.CreatedBy
                };
                db.Students.Add(student);
                db.Guardians.Add(guardian);
                db.StudentEnrollments.Add(enrollment);
                db.StudentGuardians.Add(new StudentGuardian
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, StudentId = student.Id, GuardianId = guardian.Id,
                    Relationship = "Father", IsPrimary = true, CanPickup = true, ReceivesNotifications = true, CreatedBy = ctx.CreatedBy
                });
                ctx.Students.Add(new SampleStudent(student.Id, student.StudentCode, first, last, sec.ClassId, sec.Id, cls.SortOrder,
                    guardian.Id, $"{fatherFirst} {last}", guardian.Phone, enrollment.Id));
            }
        }
        await db.SaveChangesAsync();
    }
}
