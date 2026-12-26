using System.Globalization;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record ImportOptions(string? DateFormat, bool CreateMissing, bool UpdateExisting, bool SkipBadRows);
public record ImportRequest(List<Dictionary<string, string?>>? Rows, bool DryRun, ImportOptions? Options);
public record ImportRowIssue(int Row, string Message);
public record ImportResult(
    string Dataset, bool DryRun, bool Saved, int Total, int Created, int Updated, int Skipped,
    List<ImportRowIssue> Errors, List<string> Notes);

/// <summary>
/// Bulk import and migration of master data. Every request is first checked row by row ("check only"),
/// and nothing is written unless the person confirms. By default one bad row stops the whole import,
/// so the database never ends up half-loaded.
/// </summary>
[ApiController]
[Route("api/schools/{schoolId}/import")]
[Authorize(Roles = RoleNames.Leadership)]
public class ImportController(AppDbContext db, IAuditService audit) : ControllerBase
{
    private const int MaxRows = 5000;

    [HttpGet("datasets")]
    public async Task<IActionResult> Datasets(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        return Ok(ImportCatalog.All);
    }

    /// <summary>A sample CSV: the real column names plus two example rows.</summary>
    [HttpGet("templates/{key}")]
    public async Task<IActionResult> Template(Guid schoolId, string key, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var ds = ImportCatalog.Find(key);
        if (ds is null) return NotFound();
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", ds.Fields.Select(f => Csv(f.Label))));
        sb.AppendLine(string.Join(",", ds.Fields.Select(f => Csv(f.Example))));
        sb.AppendLine(string.Join(",", ds.Fields.Select(f => Csv(f.Example2))));
        var bytes = new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv", $"sample-{ds.Key}.csv");
    }

    [HttpPost("{key}")]
    public async Task<IActionResult> Run(Guid schoolId, string key, [FromBody] ImportRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var ds = ImportCatalog.Find(key);
        if (ds is null) return NotFound();
        if (req.Rows is null || req.Rows.Count == 0) return BadRequest(new { error = "The file has no rows." });
        if (req.Rows.Count > MaxRows)
            return BadRequest(new { error = $"At most {MaxRows} rows can be imported at once. Split the file." });
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? "unknown";
        if (!await db.Schools.AnyAsync(s => s.Id == schoolId && s.TenantId == tenantId, ct)) return NotFound();

        var options = req.Options ?? new ImportOptions("dmy", false, false, false);
        var importer = new Importer(db, tenantId, schoolId, actor, options);
        var result = await importer.RunAsync(ds, req.Rows, req.DryRun, ct);

        var hasErrors = result.Errors.Count > 0;
        var save = !req.DryRun && (!hasErrors || options.SkipBadRows) && (result.Created + result.Updated) > 0;
        if (save)
        {
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException)
            {
                return BadRequest(new { error = "The database rejected the import, so nothing was saved. Run Check again; a code or name in the file probably clashes with existing data." });
            }
            await audit.LogAsync(tenantId, actor, "BulkImport", ds.Key, schoolId.ToString(),
                newValues: new { result.Total, result.Created, result.Updated, result.Skipped, Errors = result.Errors.Count });
        }
        return Ok(result with { Saved = save });
    }

    private static string Csv(string v) =>
        v.Contains(',') || v.Contains('"') || v.Contains('\n') ? "\"" + v.Replace("\"", "\"\"") + "\"" : v;
}

/// <summary>Checks rows and adds entities to the context. It never saves; the controller decides.</summary>
internal sealed class Importer(AppDbContext db, Guid tid, Guid sid, string actor, ImportOptions opt)
{
    private sealed class RowError(string message) : Exception(message);

    private int _created, _updated, _skipped;
    private readonly List<ImportRowIssue> _errors = [];
    private readonly List<string> _notes = [];
    private int _newClasses, _newSections, _newDepartments, _newDesignations, _newFeeHeads, _newInvCategories, _newGuardians;

    private List<AcademicYear> _years = [];
    private readonly Dictionary<string, Class> _classes = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Section> _sections = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Subject> _subjects = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Department> _departments = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Designation> _designations = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Employee> _employees = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _employeeCodesUsed = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Student> _students = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _studentCodesUsed = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Guardian> _guardians = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, FeeCategory> _feeHeads = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, FeeStructure> _feeStructures = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, LibraryBook> _books = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, InventoryCategory> _invCategories = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, InventoryItem> _invItems = new(StringComparer.OrdinalIgnoreCase);
    private int _nextClassSort;

    public async Task<ImportResult> RunAsync(ImportDataset ds, List<Dictionary<string, string?>> rows, bool dryRun, CancellationToken ct)
    {
        await PrepareAsync(ds.Key, ct);
        var total = 0;
        for (var i = 0; i < rows.Count; i++)
        {
            var r = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var kv in rows[i]) r[kv.Key] = (kv.Value ?? "").Trim();
            if (r.Values.All(string.IsNullOrWhiteSpace)) continue;
            total++;
            try { Handle(ds.Key, r); }
            catch (RowError e) { _errors.Add(new ImportRowIssue(i + 2, e.Message)); }
        }
        if (_newClasses > 0) _notes.Add($"{_newClasses} new class(es) will be created.");
        if (_newSections > 0) _notes.Add($"{_newSections} new section(s) will be created.");
        if (_newDepartments > 0) _notes.Add($"{_newDepartments} new department(s) will be created.");
        if (_newDesignations > 0) _notes.Add($"{_newDesignations} new designation(s) will be created.");
        if (_newFeeHeads > 0) _notes.Add($"{_newFeeHeads} new fee head(s) will be created.");
        if (_newInvCategories > 0) _notes.Add($"{_newInvCategories} new inventory categor(ies) will be created.");
        if (_newGuardians > 0) _notes.Add($"{_newGuardians} new guardian(s) will be created.");
        if (_skipped > 0 && !opt.UpdateExisting) _notes.Add($"{_skipped} row(s) already exist and were left unchanged. Turn on 'Update existing records' to change them.");
        if (_errors.Count > 0 && !opt.SkipBadRows) _notes.Add("Nothing is saved while any row has an error. Fix the file, or choose 'Import the good rows and skip the bad ones'.");
        return new ImportResult(ds.Key, dryRun, false, total, _created, _updated, _skipped, _errors, _notes);
    }

    // ---------- loading ----------

    private async Task PrepareAsync(string key, CancellationToken ct)
    {
        bool Needs(params string[] keys) => keys.Contains(key);

        if (Needs("academic-years", "students", "fee-structure"))
            _years = await db.AcademicYears.Where(y => y.SchoolId == sid && y.TenantId == tid).ToListAsync(ct);

        if (Needs("classes", "sections", "students", "fee-structure"))
        {
            var classes = await db.Classes.Where(c => c.SchoolId == sid && c.TenantId == tid).ToListAsync(ct);
            foreach (var c in classes) _classes[c.Name.Trim()] = c;
            _nextClassSort = classes.Count == 0 ? 1 : classes.Max(c => c.SortOrder) + 1;
        }
        if (Needs("sections", "students"))
        {
            var sections = await db.Sections.Where(s => s.TenantId == tid && s.Class!.SchoolId == sid).ToListAsync(ct);
            foreach (var s in sections) _sections[$"{s.ClassId}|{s.Name.Trim()}"] = s;
        }
        if (Needs("subjects"))
            foreach (var s in await db.Subjects.Where(s => s.SchoolId == sid && s.TenantId == tid).ToListAsync(ct))
                _subjects[s.Code.Trim()] = s;
        if (Needs("departments", "staff"))
            foreach (var d in await db.Departments.Where(d => d.SchoolId == sid && d.TenantId == tid).ToListAsync(ct))
                _departments[d.Name.Trim()] = d;
        if (Needs("designations", "staff"))
            foreach (var d in await db.Designations.Where(d => d.SchoolId == sid && d.TenantId == tid).ToListAsync(ct))
                _designations[d.Name.Trim()] = d;
        if (Needs("staff"))
        {
            foreach (var e in await db.Employees.Where(e => e.SchoolId == sid && e.TenantId == tid).ToListAsync(ct))
                _employees[e.EmployeeCode.Trim()] = e;
            // Codes of removed staff still occupy the unique index, so include them when checking clashes.
            foreach (var code in await db.Employees.IgnoreQueryFilters()
                         .Where(e => e.SchoolId == sid && e.TenantId == tid).Select(e => e.EmployeeCode).ToListAsync(ct))
                _employeeCodesUsed.Add(code.Trim());
        }
        if (Needs("students"))
        {
            foreach (var s in await db.Students.Where(s => s.SchoolId == sid && s.TenantId == tid).ToListAsync(ct))
                _students[s.StudentCode.Trim()] = s;
            foreach (var code in await db.Students.IgnoreQueryFilters()
                         .Where(s => s.SchoolId == sid && s.TenantId == tid).Select(s => s.StudentCode).ToListAsync(ct))
                _studentCodesUsed.Add(code.Trim());
            foreach (var g in await db.Guardians.Where(g => g.TenantId == tid).ToListAsync(ct))
                if (!string.IsNullOrWhiteSpace(g.Phone)) _guardians[g.Phone.Trim()] = g;
        }
        if (Needs("fee-categories", "fee-structure"))
            foreach (var f in await db.FeeCategories.Where(f => f.SchoolId == sid && f.TenantId == tid).ToListAsync(ct))
                _feeHeads[f.Name.Trim()] = f;
        if (Needs("fee-structure"))
            foreach (var f in await db.FeeStructures.Where(f => f.SchoolId == sid && f.TenantId == tid).ToListAsync(ct))
                _feeStructures[$"{f.AcademicYearId}|{f.ClassId}|{f.FeeCategoryId}"] = f;
        if (Needs("library-books"))
            foreach (var b in await db.LibraryBooks.Where(b => b.SchoolId == sid && b.TenantId == tid).ToListAsync(ct))
                _books[BookKey(b.Isbn, b.Title, b.Author)] = b;
        if (Needs("inventory-items"))
        {
            foreach (var c in await db.InventoryCategories.Where(c => c.SchoolId == sid && c.TenantId == tid).ToListAsync(ct))
                _invCategories[c.Name.Trim()] = c;
            foreach (var i in await db.InventoryItems.Where(i => i.SchoolId == sid && i.TenantId == tid).ToListAsync(ct))
                _invItems[ItemKey(i.CategoryId, i.Sku, i.Name)] = i;
        }
    }

    private void Handle(string key, Dictionary<string, string> r)
    {
        switch (key)
        {
            case "academic-years": AcademicYearRow(r); break;
            case "classes": ClassRow(r); break;
            case "sections": SectionRow(r); break;
            case "subjects": SubjectRow(r); break;
            case "departments": DepartmentRow(r); break;
            case "designations": DesignationRow(r); break;
            case "staff": StaffRow(r); break;
            case "students": StudentRow(r); break;
            case "fee-categories": FeeHeadRow(r); break;
            case "fee-structure": FeeStructureRow(r); break;
            case "library-books": BookRow(r); break;
            case "inventory-items": InventoryRow(r); break;
            default: throw new RowError("This kind of data cannot be imported.");
        }
    }

    // ---------- row handlers ----------

    private void AcademicYearRow(Dictionary<string, string> r)
    {
        var name = Req(r, "name", "Year name");
        var start = ReqDate(r, "startDate", "Start date");
        var end = ReqDate(r, "endDate", "End date");
        if (end <= start) throw new RowError("End date must be after the start date.");
        var current = Truthy(Get(r, "isCurrent"));
        var existing = _years.FirstOrDefault(y => string.Equals(y.Name.Trim(), name, StringComparison.OrdinalIgnoreCase));
        if (existing is not null)
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.StartDate = start; existing.EndDate = end; existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            if (current) SetCurrent(existing);
            _updated++;
            return;
        }
        var year = new AcademicYear { TenantId = tid, SchoolId = sid, Name = name, StartDate = start, EndDate = end, CreatedBy = actor };
        db.AcademicYears.Add(year);
        _years.Add(year);
        if (current) SetCurrent(year);
        _created++;
    }

    private void SetCurrent(AcademicYear year)
    {
        foreach (var y in _years) y.IsCurrent = ReferenceEquals(y, year);
    }

    private void ClassRow(Dictionary<string, string> r)
    {
        var name = Req(r, "name", "Class name");
        var sort = OptInt(r, "sortOrder", "Sort order");
        var stage = StageOf(Get(r, "stage"));
        if (_classes.TryGetValue(name, out var existing))
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            if (sort.HasValue) existing.SortOrder = sort.Value;
            if (stage is not null) existing.Stage = stage;
            existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }
        var row = new Class { TenantId = tid, SchoolId = sid, Name = name, SortOrder = sort ?? _nextClassSort++, Stage = stage, CreatedBy = actor };
        db.Classes.Add(row);
        _classes[name] = row;
        _created++;
    }

    private void SectionRow(Dictionary<string, string> r)
    {
        var className = Req(r, "className", "Class name");
        var name = Req(r, "name", "Section name");
        var capacity = OptInt(r, "capacity", "Capacity") ?? 40;
        if (capacity <= 0) throw new RowError("Capacity must be above zero.");
        if (!_classes.TryGetValue(className, out var cls))
            throw new RowError($"Class '{className}' does not exist. Import classes first.");
        var key = $"{cls.Id}|{name}";
        if (_sections.TryGetValue(key, out var existing))
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.Capacity = capacity; existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }
        var row = new Section { TenantId = tid, ClassId = cls.Id, Name = name, Capacity = capacity, CreatedBy = actor };
        db.Sections.Add(row);
        _sections[key] = row;
        _created++;
    }

    private void SubjectRow(Dictionary<string, string> r)
    {
        var name = Req(r, "name", "Subject name");
        var code = Req(r, "code", "Subject code");
        var language = Truthy(Get(r, "isLanguage"));
        if (_subjects.TryGetValue(code, out var existing))
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.Name = name; existing.IsLanguage = language; existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }
        var row = new Subject { TenantId = tid, SchoolId = sid, Name = name, Code = code, IsLanguage = language, CreatedBy = actor };
        db.Subjects.Add(row);
        _subjects[code] = row;
        _created++;
    }

    private void DepartmentRow(Dictionary<string, string> r)
    {
        var name = Req(r, "name", "Department name");
        if (_departments.ContainsKey(name)) { _skipped++; return; }
        var row = new Department { TenantId = tid, SchoolId = sid, Name = name, CreatedBy = actor };
        db.Departments.Add(row);
        _departments[name] = row;
        _created++;
    }

    private void DesignationRow(Dictionary<string, string> r)
    {
        var name = Req(r, "name", "Designation name");
        if (_designations.ContainsKey(name)) { _skipped++; return; }
        var row = new Designation { TenantId = tid, SchoolId = sid, Name = name, CreatedBy = actor };
        db.Designations.Add(row);
        _designations[name] = row;
        _created++;
    }

    private void StaffRow(Dictionary<string, string> r)
    {
        var first = Req(r, "firstName", "First name");
        var last = Get(r, "lastName");
        if (last.Length == 0 && first.Contains(' '))
        {
            var cut = first.LastIndexOf(' ');
            last = first[(cut + 1)..].Trim();
            first = first[..cut].Trim();
        }
        var email = Get(r, "email");
        if (email.Length > 0 && (!email.Contains('@') || email.Contains(' '))) throw new RowError($"Email '{email}' is not valid.");
        var phone = CleanPhone(Get(r, "phone"), "Phone");
        var joining = ReqDate(r, "joiningDate", "Joining date");
        var salary = OptDecimal(r, "basicSalary", "Basic salary") ?? 0m;
        var status = ParseStatus<EmployeeStatus>(Get(r, "status"), EmployeeStatus.Active, []);
        var code = Get(r, "employeeCode");
        var deptName = Get(r, "department");
        var desigName = Get(r, "designation");

        Department? dept = null;
        if (deptName.Length > 0 && !_departments.TryGetValue(deptName, out dept) && !opt.CreateMissing)
            throw new RowError($"Department '{deptName}' does not exist. Import it first or turn on 'Create missing records'.");
        Designation? desig = null;
        if (desigName.Length > 0 && !_designations.TryGetValue(desigName, out desig) && !opt.CreateMissing)
            throw new RowError($"Designation '{desigName}' does not exist. Import it first or turn on 'Create missing records'.");

        Employee? existing = null;
        if (code.Length > 0) _employees.TryGetValue(code, out existing);
        else if (email.Length > 0) existing = _employees.Values.FirstOrDefault(e => string.Equals(e.Email, email, StringComparison.OrdinalIgnoreCase));
        if (existing is null && code.Length > 0 && _employeeCodesUsed.Contains(code))
            throw new RowError($"Employee code '{code}' was used before by a removed record. Use another code.");

        if (deptName.Length > 0 && dept is null)
        {
            dept = new Department { TenantId = tid, SchoolId = sid, Name = deptName, CreatedBy = actor };
            db.Departments.Add(dept); _departments[deptName] = dept; _newDepartments++;
        }
        if (desigName.Length > 0 && desig is null)
        {
            desig = new Designation { TenantId = tid, SchoolId = sid, Name = desigName, CreatedBy = actor };
            db.Designations.Add(desig); _designations[desigName] = desig; _newDesignations++;
        }

        if (existing is not null)
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.FirstName = first; existing.LastName = last;
            if (email.Length > 0) existing.Email = email;
            if (phone.Length > 0) existing.Phone = phone;
            if (dept is not null) existing.DepartmentId = dept.Id;
            if (desig is not null) existing.DesignationId = desig.Id;
            existing.JoiningDate = joining; existing.BasicSalary = salary; existing.Status = status;
            existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }

        if (code.Length == 0) code = NextCode("EMP-", _employeeCodesUsed, 4);
        var row = new Employee
        {
            TenantId = tid, SchoolId = sid, EmployeeCode = code, FirstName = first, LastName = last,
            Email = email.Length > 0 ? email : null, Phone = phone.Length > 0 ? phone : null,
            DepartmentId = dept?.Id, DesignationId = desig?.Id, JoiningDate = joining,
            BasicSalary = salary, Status = status, CreatedBy = actor
        };
        db.Employees.Add(row);
        _employees[code] = row;
        _employeeCodesUsed.Add(code);
        _created++;
    }

    private void StudentRow(Dictionary<string, string> r)
    {
        var first = Req(r, "firstName", "First name");
        var last = Get(r, "lastName");
        if (last.Length == 0 && first.Contains(' '))
        {
            var cut = first.LastIndexOf(' ');
            last = first[(cut + 1)..].Trim();
            first = first[..cut].Trim();
        }
        var dob = ReqDate(r, "dateOfBirth", "Date of birth");
        if (dob > DateOnly.FromDateTime(DateTime.UtcNow)) throw new RowError("Date of birth cannot be in the future.");
        var className = Req(r, "class", "Class");
        var sectionName = Req(r, "section", "Section");
        var roll = Get(r, "rollNumber");
        var status = ParseStatus<StudentStatus>(Get(r, "status"), StudentStatus.Active, [StudentStatus.Enquiry]);
        var code = Get(r, "admissionNo");

        var guardians = new List<(string First, string Last, string Relation, string Phone, string Email)>();
        foreach (var n in new[] { "1", "2" })
        {
            var gName = Get(r, $"guardian{n}Name");
            var gPhone = CleanPhone(Get(r, $"guardian{n}Phone"), $"Guardian {n} phone");
            var gEmail = Get(r, $"guardian{n}Email");
            if (gName.Length == 0 && gPhone.Length == 0 && gEmail.Length == 0) continue;
            if (gName.Length == 0) throw new RowError($"Guardian {n} name is missing.");
            if (gPhone.Length < 8) throw new RowError($"Guardian {n} needs a phone number of at least 8 digits.");
            if (gEmail.Length > 0 && (!gEmail.Contains('@') || gEmail.Contains(' '))) throw new RowError($"Guardian {n} email is not valid.");
            var cut = gName.LastIndexOf(' ');
            var gFirst = cut > 0 ? gName[..cut].Trim() : gName;
            var gLast = cut > 0 ? gName[(cut + 1)..].Trim() : "";
            var relation = Get(r, $"guardian{n}Relation");
            guardians.Add((gFirst, gLast, relation.Length > 0 ? relation : "Guardian", gPhone, gEmail));
        }

        Student? existing = null;
        if (code.Length > 0) _students.TryGetValue(code, out existing);
        if (existing is null && code.Length > 0 && _studentCodesUsed.Contains(code))
            throw new RowError($"Admission number '{code}' was used before by a removed record. Use another number.");

        if (existing is not null)
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.FirstName = first; existing.LastName = last; existing.DateOfBirth = dob; existing.Status = status;
            existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }

        var yearName = Get(r, "academicYear");
        var year = yearName.Length == 0
            ? _years.FirstOrDefault(y => y.IsCurrent) ?? throw new RowError("No current academic year is set. Import academic years, or name the year in this row.")
            : _years.FirstOrDefault(y => string.Equals(y.Name.Trim(), yearName, StringComparison.OrdinalIgnoreCase))
              ?? throw new RowError($"Academic year '{yearName}' does not exist.");

        if (!_classes.TryGetValue(className, out var cls) && !opt.CreateMissing)
            throw new RowError($"Class '{className}' does not exist. Import classes first or turn on 'Create missing records'.");
        Section? sec = null;
        if (cls is not null && !_sections.TryGetValue($"{cls.Id}|{sectionName}", out sec) && !opt.CreateMissing)
            throw new RowError($"Section '{sectionName}' does not exist in {className}. Import sections first or turn on 'Create missing records'.");
        if (cls is null && !opt.CreateMissing)
            throw new RowError($"Class '{className}' does not exist.");

        // Everything is valid; from here on we only add.
        if (cls is null)
        {
            cls = new Class { TenantId = tid, SchoolId = sid, Name = className, SortOrder = _nextClassSort++, CreatedBy = actor };
            db.Classes.Add(cls); _classes[className] = cls; _newClasses++;
        }
        if (sec is null)
        {
            sec = new Section { TenantId = tid, ClassId = cls.Id, Name = sectionName, Capacity = 40, CreatedBy = actor };
            db.Sections.Add(sec); _sections[$"{cls.Id}|{sectionName}"] = sec; _newSections++;
        }

        if (code.Length == 0) code = NextCode($"STU-{DateTime.UtcNow.Year}-", _studentCodesUsed, 4);
        var student = new Student
        {
            TenantId = tid, SchoolId = sid, StudentCode = code, FirstName = first, LastName = last,
            DateOfBirth = dob, Status = status, CreatedBy = actor
        };
        student.Enrollments.Add(new StudentEnrollment
        {
            TenantId = tid, AcademicYearId = year.Id, ClassId = cls.Id, SectionId = sec.Id,
            RollNumber = roll.Length > 0 ? roll : null, EffectiveFrom = DateOnly.FromDateTime(DateTime.UtcNow), CreatedBy = actor
        });
        var primary = true;
        foreach (var g in guardians)
        {
            if (!_guardians.TryGetValue(g.Phone, out var guardian))
            {
                guardian = new Guardian
                {
                    TenantId = tid, FirstName = g.First, LastName = g.Last, Phone = g.Phone,
                    Email = g.Email.Length > 0 ? g.Email : null, CreatedBy = actor
                };
                db.Guardians.Add(guardian);
                _guardians[g.Phone] = guardian;
                _newGuardians++;
            }
            student.Guardians.Add(new StudentGuardian
            {
                TenantId = tid, GuardianId = guardian.Id, Relationship = g.Relation, IsPrimary = primary,
                ReceivesNotifications = true, CreatedBy = actor
            });
            primary = false;
        }
        db.Students.Add(student);
        _students[code] = student;
        _studentCodesUsed.Add(code);
        _created++;
    }

    private void FeeHeadRow(Dictionary<string, string> r)
    {
        var name = Req(r, "name", "Fee head name");
        if (_feeHeads.ContainsKey(name)) { _skipped++; return; }
        var row = new FeeCategory { TenantId = tid, SchoolId = sid, Name = name, CreatedBy = actor };
        db.FeeCategories.Add(row);
        _feeHeads[name] = row;
        _created++;
    }

    private void FeeStructureRow(Dictionary<string, string> r)
    {
        var className = Req(r, "class", "Class");
        var headName = Req(r, "feeCategory", "Fee head");
        var amount = OptDecimal(r, "amount", "Amount") ?? throw new RowError("Amount is required.");
        if (amount <= 0) throw new RowError("Amount must be above zero.");
        var yearName = Get(r, "academicYear");
        var year = yearName.Length == 0
            ? _years.FirstOrDefault(y => y.IsCurrent) ?? throw new RowError("No current academic year is set. Name the year in this row.")
            : _years.FirstOrDefault(y => string.Equals(y.Name.Trim(), yearName, StringComparison.OrdinalIgnoreCase))
              ?? throw new RowError($"Academic year '{yearName}' does not exist.");
        if (!_classes.TryGetValue(className, out var cls)) throw new RowError($"Class '{className}' does not exist.");
        if (!_feeHeads.TryGetValue(headName, out var head))
        {
            if (!opt.CreateMissing) throw new RowError($"Fee head '{headName}' does not exist. Import fee heads first or turn on 'Create missing records'.");
            head = new FeeCategory { TenantId = tid, SchoolId = sid, Name = headName, CreatedBy = actor };
            db.FeeCategories.Add(head); _feeHeads[headName] = head; _newFeeHeads++;
        }
        var key = $"{year.Id}|{cls.Id}|{head.Id}";
        if (_feeStructures.TryGetValue(key, out var existing))
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.Amount = amount; existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }
        var row = new FeeStructure
        {
            TenantId = tid, SchoolId = sid, AcademicYearId = year.Id, ClassId = cls.Id,
            FeeCategoryId = head.Id, Amount = amount, CreatedBy = actor
        };
        db.FeeStructures.Add(row);
        _feeStructures[key] = row;
        _created++;
    }

    private void BookRow(Dictionary<string, string> r)
    {
        var title = Req(r, "title", "Title");
        var author = Get(r, "author");
        var isbn = Get(r, "isbn");
        var category = Get(r, "category");
        var copies = OptInt(r, "copies", "Copies") ?? throw new RowError("Copies is required.");
        if (copies < 1) throw new RowError("Copies must be at least 1.");
        var key = BookKey(isbn, title, author);
        if (_books.TryGetValue(key, out var existing))
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            var issued = existing.TotalCopies - existing.AvailableCopies;
            if (copies < issued) throw new RowError($"{issued} copies are on loan, so the total cannot be below {issued}.");
            existing.TotalCopies = copies; existing.AvailableCopies = copies - issued;
            if (category.Length > 0) existing.Category = category;
            existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }
        var row = new LibraryBook
        {
            TenantId = tid, SchoolId = sid, Title = title, Author = author.Length > 0 ? author : null,
            Isbn = isbn.Length > 0 ? isbn : null, Category = category.Length > 0 ? category : null,
            TotalCopies = copies, AvailableCopies = copies, CreatedBy = actor
        };
        db.LibraryBooks.Add(row);
        _books[key] = row;
        _created++;
    }

    private void InventoryRow(Dictionary<string, string> r)
    {
        var catName = Req(r, "category", "Category");
        var name = Req(r, "name", "Item name");
        var sku = Get(r, "sku");
        var unit = Get(r, "unit");
        var stock = OptDecimal(r, "openingStock", "Opening stock") ?? 0m;
        var reorder = OptDecimal(r, "reorderLevel", "Reorder level") ?? 0m;
        if (!_invCategories.TryGetValue(catName, out var cat))
        {
            if (!opt.CreateMissing) throw new RowError($"Category '{catName}' does not exist. Turn on 'Create missing records'.");
            cat = new InventoryCategory { TenantId = tid, SchoolId = sid, Name = catName, CreatedBy = actor };
            db.InventoryCategories.Add(cat); _invCategories[catName] = cat; _newInvCategories++;
        }
        var key = ItemKey(cat.Id, sku, name);
        if (_invItems.TryGetValue(key, out var existing))
        {
            if (!opt.UpdateExisting) { _skipped++; return; }
            existing.ReorderLevel = reorder;
            if (unit.Length > 0) existing.Unit = unit;
            existing.UpdatedBy = actor; existing.UpdatedAt = DateTime.UtcNow;
            _updated++;
            return;
        }
        var row = new InventoryItem
        {
            TenantId = tid, SchoolId = sid, CategoryId = cat.Id, Name = name, Sku = sku.Length > 0 ? sku : null,
            Unit = unit.Length > 0 ? unit : "Unit", OpeningStock = stock, ReorderLevel = reorder, CreatedBy = actor
        };
        db.InventoryItems.Add(row);
        _invItems[key] = row;
        _created++;
    }

    // ---------- helpers ----------

    private static string BookKey(string? isbn, string title, string? author) =>
        !string.IsNullOrWhiteSpace(isbn) ? $"isbn:{isbn.Trim()}" : $"title:{title.Trim()}|{(author ?? "").Trim()}";

    private static string ItemKey(Guid categoryId, string? sku, string name) =>
        !string.IsNullOrWhiteSpace(sku) ? $"sku:{sku.Trim()}" : $"name:{categoryId}|{name.Trim()}";

    private static string Get(Dictionary<string, string> r, string key) =>
        r.TryGetValue(key, out var v) ? v.Trim() : "";

    private static string Req(Dictionary<string, string> r, string key, string label)
    {
        var v = Get(r, key);
        if (v.Length == 0) throw new RowError($"{label} is required.");
        return v;
    }

    private static bool Truthy(string v) =>
        v.Equals("yes", StringComparison.OrdinalIgnoreCase) || v.Equals("y", StringComparison.OrdinalIgnoreCase)
        || v.Equals("true", StringComparison.OrdinalIgnoreCase) || v == "1" || v.Equals("current", StringComparison.OrdinalIgnoreCase);

    private DateOnly ReqDate(Dictionary<string, string> r, string key, string label)
    {
        var v = Req(r, key, label);
        return ParseDate(v) ?? throw new RowError($"{label} '{v}' is not a valid date for the chosen date format.");
    }

    private DateOnly? ParseDate(string v)
    {
        string[] common = ["yyyy-MM-dd", "yyyy/MM/dd", "d MMM yyyy", "d-MMM-yyyy", "d MMMM yyyy"];
        string[] dmy = ["d/M/yyyy", "d-M-yyyy", "d.M.yyyy"];
        string[] mdy = ["M/d/yyyy", "M-d-yyyy", "M.d.yyyy"];
        var formats = common.Concat(string.Equals(opt.DateFormat, "mdy", StringComparison.OrdinalIgnoreCase) ? mdy : dmy).ToArray();
        // Spreadsheets sometimes append a time to a date.
        var text = v.Contains(' ') && v.Contains(':') ? v.Split(' ')[0] : v;
        return DateOnly.TryParseExact(text, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            && d.Year >= 1900 && d.Year <= 2100 ? d : null;
    }

    private static int? OptInt(Dictionary<string, string> r, string key, string label)
    {
        var v = Get(r, key);
        if (v.Length == 0) return null;
        if (!int.TryParse(v, NumberStyles.Integer, CultureInfo.InvariantCulture, out var n))
            throw new RowError($"{label} '{v}' must be a whole number.");
        return n;
    }

    private static decimal? OptDecimal(Dictionary<string, string> r, string key, string label)
    {
        var v = Get(r, key).Replace(",", "");
        if (v.Length == 0) return null;
        if (!decimal.TryParse(v, NumberStyles.Number, CultureInfo.InvariantCulture, out var n) || n < 0)
            throw new RowError($"{label} '{Get(r, key)}' must be a number that is not negative.");
        return n;
    }

    private static string CleanPhone(string v, string label)
    {
        if (v.Length == 0) return "";
        if (v.Contains("E+", StringComparison.OrdinalIgnoreCase))
            throw new RowError($"{label} '{v}' looks like scientific notation. Format the phone column as Text in the spreadsheet and save again.");
        return v.Replace(" ", "").Replace("-", "");
    }

    private static string? StageOf(string v)
    {
        if (v.Length == 0) return null;
        string[] stages = ["Pre-primary", "Primary", "Middle", "High", "Senior secondary"];
        return stages.FirstOrDefault(s => string.Equals(s, v, StringComparison.OrdinalIgnoreCase))
               ?? throw new RowError($"Stage '{v}' must be one of: {string.Join(", ", stages)}.");
    }

    private static T ParseStatus<T>(string v, T fallback, T[] rejected) where T : struct, Enum
    {
        if (v.Length == 0) return fallback;
        if (!Enum.TryParse<T>(v.Replace(" ", "").Replace("-", ""), true, out var s) || rejected.Contains(s))
            throw new RowError($"Status '{v}' is not valid. Use one of: {string.Join(", ", Enum.GetNames<T>().Where(n => !rejected.Select(x => x.ToString()).Contains(n)))}.");
        return s;
    }

    private static string NextCode(string prefix, HashSet<string> used, int width)
    {
        var n = used.Count + 1;
        string code;
        do { code = $"{prefix}{n++.ToString().PadLeft(width, '0')}"; } while (used.Contains(code));
        return code;
    }
}
