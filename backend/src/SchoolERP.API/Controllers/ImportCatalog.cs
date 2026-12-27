namespace SchoolERP.API.Controllers;

/// <summary>One column of an import file.</summary>
public record ImportField(string Key, string Label, bool Required, string Help, string Example, string Example2);

/// <summary>One kind of master data that can be imported, with its columns and sample rows.</summary>
public record ImportDataset(string Key, string Label, string Description, int Order, ImportField[] Fields);

/// <summary>
/// Single source of truth for what can be imported. The screen, the column mapping and the sample
/// files are all built from this list, so they can never drift apart.
/// </summary>
public static class ImportCatalog
{
    private static ImportField F(string key, string label, bool required, string help, string ex1, string ex2 = "") =>
        new(key, label, required, help, ex1, ex2 == "" ? ex1 : ex2);

    public static readonly ImportDataset[] All =
    [
        new("academic-years", "Academic years", "Sessions such as 2026-27. Import these first.", 1,
        [
            F("name", "Year name", true, "Unique name, e.g. 2026-27", "2026-27", "2027-28"),
            F("startDate", "Start date", true, "First day of the session", "2026-04-01", "2027-04-01"),
            F("endDate", "End date", true, "Last day of the session", "2027-03-31", "2028-03-31"),
            F("isCurrent", "Is current", false, "Yes for the running session; only one can be current", "Yes", "No"),
        ]),
        new("classes", "Classes", "Grade or standard names and their order.", 2,
        [
            F("name", "Class name", true, "e.g. Grade 5, Nursery, LKG", "Nursery", "Grade 1"),
            F("sortOrder", "Sort order", false, "Number used to order classes; lower comes first", "1", "2"),
            F("stage", "Stage", false, "Pre-primary, Primary, Middle, High or Senior secondary", "Pre-primary", "Primary"),
        ]),
        new("sections", "Sections", "Divisions inside each class. The class must exist already.", 3,
        [
            F("className", "Class name", true, "Must match an existing class", "Nursery", "Grade 1"),
            F("name", "Section name", true, "e.g. A, B, Blue", "A", "A"),
            F("capacity", "Capacity", false, "Seats in the section; 40 if blank", "30", "40"),
        ]),
        new("subjects", "Subjects", "Subjects taught in the school.", 4,
        [
            F("name", "Subject name", true, "e.g. Mathematics", "Mathematics", "Hindi"),
            F("code", "Subject code", true, "Short unique code", "MATH", "HIN"),
            F("isLanguage", "Is language", false, "Yes for a language subject", "No", "Yes"),
        ]),
        new("departments", "Departments", "Staff departments.", 5,
        [
            F("name", "Department name", true, "e.g. Primary Wing, Administration", "Primary Wing", "Administration"),
        ]),
        new("designations", "Designations", "Staff job titles.", 6,
        [
            F("name", "Designation name", true, "e.g. Teacher, Accountant", "Teacher", "Accountant"),
        ]),
        new("staff", "Staff", "Teachers and other employees. Departments and designations are matched by name.", 7,
        [
            F("employeeCode", "Employee code", false, "Your existing ID. Left blank, the system makes EMP-0001 style codes", "T-101", "T-102"),
            F("firstName", "First name", true, "", "Meera", "Arun"),
            F("lastName", "Last name", false, "If blank, the last word of the first name is used", "Sharma", "Nair"),
            F("email", "Email", false, "", "meera@example.com", "arun@example.com"),
            F("phone", "Phone", false, "Format the column as text so leading digits are kept", "9876543210", "9876500001"),
            F("department", "Department", false, "Matched by name", "Primary Wing", "Administration"),
            F("designation", "Designation", false, "Matched by name", "Teacher", "Accountant"),
            F("joiningDate", "Joining date", true, "Date the person joined", "2020-06-15", "2018-04-02"),
            F("basicSalary", "Basic salary", false, "Monthly basic pay; 0 if blank", "32000", "28000"),
            F("status", "Status", false, "Active, Probation, OnLeave, Inactive... Active if blank", "Active", "Active"),
        ]),
        new("students", "Students", "Students with their class, section and up to two guardians. Existing admission numbers are kept.", 8,
        [
            F("admissionNo", "Admission number", false, "Your existing number. Left blank, the system makes STU-2026-0001 style codes", "ADM-2301", "ADM-2302"),
            F("firstName", "First name", true, "", "Riya", "Kabir"),
            F("lastName", "Last name", false, "If blank, the last word of the first name is used", "Patel", "Singh"),
            F("dateOfBirth", "Date of birth", true, "Use the date format you pick on the screen", "2018-08-14", "2017-02-03"),
            F("class", "Class", true, "Must match a class name", "Nursery", "Grade 1"),
            F("section", "Section", true, "Must match a section name in that class", "A", "A"),
            F("rollNumber", "Roll number", false, "", "1", "2"),
            F("academicYear", "Academic year", false, "Matched by name; the current year if blank", "2026-27", "2026-27"),
            F("status", "Status", false, "Active, Inactive, TransferredOut, Graduated... Active if blank", "Active", "Active"),
            F("guardian1Name", "Guardian 1 name", false, "Full name", "Neha Patel", "Rahul Singh"),
            F("guardian1Relation", "Guardian 1 relationship", false, "Mother, Father, Guardian...", "Mother", "Father"),
            F("guardian1Phone", "Guardian 1 phone", false, "Required when a name is given. Also used to find an existing guardian", "9876543210", "9876500002"),
            F("guardian1Email", "Guardian 1 email", false, "", "neha@example.com", "rahul@example.com"),
            F("guardian2Name", "Guardian 2 name", false, "", "Amit Patel", ""),
            F("guardian2Relation", "Guardian 2 relationship", false, "", "Father", ""),
            F("guardian2Phone", "Guardian 2 phone", false, "", "9876500003", ""),
            F("guardian2Email", "Guardian 2 email", false, "", "", ""),
        ]),
        new("fee-categories", "Fee heads", "Names of fee heads such as Tuition or Transport.", 9,
        [
            F("name", "Fee head name", true, "", "Tuition", "Transport"),
        ]),
        new("fee-structure", "Fee structure", "Amount of each fee head for each class and year.", 10,
        [
            F("class", "Class", true, "Must match a class name", "Nursery", "Grade 1"),
            F("feeCategory", "Fee head", true, "Matched by name", "Tuition", "Tuition"),
            F("amount", "Amount", true, "Per instalment cycle used by your fee plan", "12000", "15000"),
            F("academicYear", "Academic year", false, "Matched by name; the current year if blank", "2026-27", "2026-27"),
        ]),
        new("library-books", "Library books", "Book catalogue with number of copies.", 11,
        [
            F("title", "Title", true, "", "Wings of Fire", "Panchatantra"),
            F("author", "Author", false, "", "A P J Abdul Kalam", "Vishnu Sharma"),
            F("isbn", "ISBN", false, "Used to find an existing book", "9788173711466", ""),
            F("category", "Category", false, "", "Biography", "Stories"),
            F("copies", "Copies", true, "Whole number, at least 1", "3", "5"),
        ]),
        new("inventory-items", "Inventory items", "Stock items with opening quantity.", 12,
        [
            F("category", "Category", true, "Created if it does not exist and the option is on", "Stationery", "Sports"),
            F("name", "Item name", true, "", "Notebook 200 pages", "Football"),
            F("sku", "SKU", false, "Used to find an existing item", "NB-200", "FB-01"),
            F("unit", "Unit", false, "Unit if blank", "Piece", "Piece"),
            F("openingStock", "Opening stock", false, "Quantity on hand today", "250", "12"),
            F("reorderLevel", "Reorder level", false, "Warn when stock falls to this", "50", "3"),
        ]),
    ];

    public static ImportDataset? Find(string key) =>
        All.FirstOrDefault(d => string.Equals(d.Key, key, StringComparison.OrdinalIgnoreCase));
}
