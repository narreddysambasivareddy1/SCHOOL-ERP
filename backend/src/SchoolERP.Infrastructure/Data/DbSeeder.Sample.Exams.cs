using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Data;

public static partial class DbSeeder
{
    private static async Task SeedSampleExamsAsync(AppDbContext db, SampleContext ctx)
    {
        var rng = ctx.NewRng(20);

        // (name, term, published, kind): kind 0 = full marks, 1 = partly entered, 2 = none, plus months ago for the created date.
        var plan = new (string Name, string Term, bool Published, int Kind, int MonthsAgo, bool TermExam)[]
        {
            ("Unit Test 1", "Term 1", true, 0, 3, false),
            ("Term 1 Examination", "Term 1", true, 0, 2, true),
            ("Unit Test 2", "Term 2", false, 1, 0, false),
            ("Half Yearly Examination", "Term 2", false, 2, 0, true),
        };

        var existingNames = await db.Examinations
            .Where(e => e.SchoolId == ctx.SchoolId && e.AcademicYearId == ctx.AcademicYearId && !e.IsDeleted)
            .Select(e => e.Name).ToListAsync();

        // Per-student ability (roughly normal), so a child's marks are correlated across subjects.
        var ability = new Dictionary<Guid, double>();
        foreach (var st in ctx.Students)
        {
            var u1 = 1.0 - rng.NextDouble(); var u2 = rng.NextDouble();
            var z = Math.Sqrt(-2.0 * Math.Log(u1)) * Math.Cos(2.0 * Math.PI * u2);
            var roll = rng.NextDouble();
            double a = Math.Clamp(z, -2.5, 2.5) * 0.13;   // mean 0, spread about 13 percentage points
            if (roll < 0.04) a = 0.30;                      // topper
            else if (roll > 0.96) a = -0.45;                // struggling child
            ability[st.StudentId] = a;
        }

        foreach (var p in plan)
        {
            if (existingNames.Any(n => string.Equals(n, p.Name, StringComparison.OrdinalIgnoreCase))) continue;

            var created = DateTime.UtcNow.AddMonths(-p.MonthsAgo);
            var exam = new Examination
            {
                Id = Guid.NewGuid(), TenantId = ctx.TenantId, SchoolId = ctx.SchoolId, AcademicYearId = ctx.AcademicYearId,
                Name = p.Name, Term = p.Term, IsPublished = p.Published, CreatedBy = ctx.CreatedBy,
                CreatedAt = created, UpdatedAt = created
            };
            db.Examinations.Add(exam);
            if (p.Kind == 2) continue;
            await db.SaveChangesAsync(); // exam row first, then its marks

            var seen = new HashSet<(Guid, Guid)>();
            foreach (var st in ctx.Students)
            {
                if (!ctx.SubjectsByClass.TryGetValue(st.ClassId, out var subjects)) continue;
                foreach (var sub in subjects)
                {
                    // Draft exam with partly entered marks: section A fully, section B only English and Mathematics.
                    if (p.Kind == 1)
                    {
                        var secA = ctx.SectionById(st.SectionId)?.Name == "A";
                        if (!secA && sub.Code is not ("ENG" or "MATH")) continue;
                    }
                    if (!seen.Add((st.StudentId, sub.Id))) continue;

                    decimal max = p.TermExam
                        ? (st.ClassSort >= 3 ? 100m : 50m)
                        : (st.ClassSort <= 2 ? 25m : 50m);

                    var absent = rng.NextDouble() < 0.02;
                    decimal? marks = null;
                    string? remarks = null;
                    if (!absent)
                    {
                        var pct = 0.68 + ability[st.StudentId] + (rng.NextDouble() - 0.5) * 0.14;
                        if (sub.Code is "PE" or "ART" or "RHY") pct += 0.08;
                        pct = Math.Clamp(pct, 0.08, 1.0);
                        marks = (decimal)Math.Round(pct * (double)max * 2.0, MidpointRounding.AwayFromZero) / 2m;
                        if (marks > max) marks = max;
                        var ratio = (double)(marks.Value / max);
                        if (ratio >= 0.95) remarks = "Excellent";
                        else if (ratio < 0.35) remarks = "Needs improvement";
                    }
                    else remarks = "Absent";

                    db.MarkEntries.Add(new MarkEntry
                    {
                        Id = Guid.NewGuid(), TenantId = ctx.TenantId, ExaminationId = exam.Id, StudentId = st.StudentId, SubjectId = sub.Id,
                        MarksObtained = marks, MaxMarks = max, IsAbsent = absent, Remarks = remarks,
                        IsApproved = p.Published, CreatedBy = ctx.CreatedBy, CreatedAt = created, UpdatedAt = created
                    });
                }
            }
            await db.SaveChangesAsync();
        }
    }
}
