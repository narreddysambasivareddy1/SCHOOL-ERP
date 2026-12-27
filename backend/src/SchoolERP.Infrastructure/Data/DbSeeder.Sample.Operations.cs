using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Data;

// SAMPLE SCHOOL - operations: library, inventory and transport. Invented demo data only.
public static partial class DbSeeder
{
    private static DateTime OpsUtc(DateOnly d, int hour, int minute) =>
        DateTime.SpecifyKind(d.ToDateTime(new TimeOnly(hour, minute)), DateTimeKind.Utc);

    // (title, author, category)
    private static readonly (string Title, string Author, string Category)[] OpsBooks =
    [
        ("The Very Hungry Caterpillar", "Eric Carle", "Story Books (Nursery-Grade 2)"),
        ("Brown Bear, Brown Bear, What Do You See?", "Bill Martin Jr.", "Story Books (Nursery-Grade 2)"),
        ("Goodnight Moon", "Margaret Wise Brown", "Story Books (Nursery-Grade 2)"),
        ("The Gruffalo", "Julia Donaldson", "Story Books (Nursery-Grade 2)"),
        ("Where the Wild Things Are", "Maurice Sendak", "Story Books (Nursery-Grade 2)"),
        ("Green Eggs and Ham", "Dr. Seuss", "Story Books (Nursery-Grade 2)"),
        ("The Cat in the Hat", "Dr. Seuss", "Story Books (Nursery-Grade 2)"),
        ("Panchatantra for Little Ones", "Anant Pai", "Story Books (Nursery-Grade 2)"),
        ("Tales of Tenali Raman", "Kamala Chandrakant", "Story Books (Nursery-Grade 2)"),
        ("Akbar and Birbal Stories", "Anant Pai", "Story Books (Nursery-Grade 2)"),
        ("The Tortoise and the Hare", "Aesop", "Story Books (Nursery-Grade 2)"),
        ("Chhota Bheem and the Magic Mango", "Green Gold Team", "Story Books (Nursery-Grade 2)"),
        ("Hanuman and the Sun", "Devdutt Pattanaik", "Story Books (Nursery-Grade 2)"),
        ("My First Book of Animals", "Priya Kuriyan", "Story Books (Nursery-Grade 2)"),
        ("Rhymes for Tiny Tots", "Usha Rani", "Story Books (Nursery-Grade 2)"),
        ("The Little Red Hen", "Paul Galdone", "Story Books (Nursery-Grade 2)"),
        ("Gappu Rani Stories", "Sudha Murty", "Story Books (Nursery-Grade 2)"),
        ("The Elephant and the Mouse", "Ruskin Bond", "Story Books (Nursery-Grade 2)"),
        ("Oxford Illustrated Dictionary", "Oxford Editors", "Reference"),
        ("Concise Oxford English Dictionary", "Oxford Editors", "Reference"),
        ("Children's World Atlas", "National Geographic", "Reference"),
        ("Encyclopaedia for Young Learners", "DK Publishing", "Reference"),
        ("Atlas of India", "Survey of India", "Reference"),
        ("Thesaurus for Students", "Collins Editors", "Reference"),
        ("Hindi-English Dictionary", "Bhargava Editors", "Reference"),
        ("Telugu-English Dictionary", "C. P. Brown", "Reference"),
        ("General Knowledge Almanac", "Manohar Pandey", "Reference"),
        ("Mathematics Dictionary for Schools", "R. S. Aggarwal", "Reference"),
        ("The Book of Why: Science Questions", "Neil Ardley", "Science"),
        ("Wonders of the Human Body", "DK Publishing", "Science"),
        ("A Brief History of Time for Kids", "Stephen Hawking", "Science"),
        ("Fun with Chemistry Experiments", "Vikram Sarabhai Centre", "Science"),
        ("The Wonder Book of Space", "Patrick Moore", "Science"),
        ("Dinosaurs and Fossils", "Usborne Editors", "Science"),
        ("Our Environment: Trees and Plants", "NCERT Editors", "Science"),
        ("Physics Around Us", "H. C. Verma", "Science"),
        ("Dr. APJ Abdul Kalam: Wings of Fire (Young Readers)", "A. P. J. Abdul Kalam", "Science"),
        ("How Things Work", "Louis Bloomfield", "Science"),
        ("Insects and Spiders", "Usborne Editors", "Science"),
        ("The Oceans", "National Geographic", "Science"),
        ("Discovery of India (Abridged)", "Jawaharlal Nehru", "History"),
        ("Glimpses of World History (Abridged)", "Jawaharlal Nehru", "History"),
        ("The Story of Indian Freedom", "Bipan Chandra", "History"),
        ("Ancient India for Children", "Romila Thapar", "History"),
        ("Mughal Empire Illustrated", "Abraham Eraly", "History"),
        ("Shivaji the Great", "Anant Pai", "History"),
        ("Rani Lakshmibai", "Anant Pai", "History"),
        ("Mahatma Gandhi: My Experiments with Truth (Young Edition)", "M. K. Gandhi", "History"),
        ("The Story of Civilisation", "Will Durant", "History"),
        ("Heroes of the Freedom Struggle", "Rajmohan Gandhi", "History"),
        ("Harry Potter and the Philosopher's Stone", "J. K. Rowling", "Fiction"),
        ("Charlie and the Chocolate Factory", "Roald Dahl", "Fiction"),
        ("Matilda", "Roald Dahl", "Fiction"),
        ("The Jungle Book", "Rudyard Kipling", "Fiction"),
        ("Alice's Adventures in Wonderland", "Lewis Carroll", "Fiction"),
        ("Treasure Island", "R. L. Stevenson", "Fiction"),
        ("Malgudi Days", "R. K. Narayan", "Fiction"),
        ("The Blue Umbrella", "Ruskin Bond", "Fiction"),
        ("Swami and Friends", "R. K. Narayan", "Fiction"),
        ("Famous Five: Five on a Treasure Island", "Enid Blyton", "Fiction"),
        ("The Secret Seven", "Enid Blyton", "Fiction"),
        ("Gulliver's Travels (Abridged)", "Jonathan Swift", "Fiction"),
        ("The Adventures of Tom Sawyer", "Mark Twain", "Fiction"),
        ("Wise and Otherwise", "Sudha Murty", "Fiction"),
        ("The Hobbit", "J. R. R. Tolkien", "Fiction"),
        ("Chandamama Kathalu", "Chakrapani", "Telugu"),
        ("Pedda Bala Siksha", "Gorrepati Venkata Subbaiah", "Telugu"),
        ("Telugu Neethi Kathalu", "Vemuri Venkateswara Rao", "Telugu"),
        ("Bala Ramayanam", "Valmiki (Telugu Retelling)", "Telugu"),
        ("Amaravathi Kathalu", "Satyam Sankaramanchi", "Telugu"),
        ("Vemana Satakam for Children", "Vemana", "Telugu"),
        ("Premchand Ki Kahaniyan", "Munshi Premchand", "Hindi"),
        ("Panchatantra Ki Kahaniyan", "Vishnu Sharma", "Hindi"),
        ("Hindi Bal Kavita Sangrah", "Harivansh Rai Bachchan", "Hindi"),
        ("Gunahon Ka Devta (Abridged)", "Dharamvir Bharati", "Hindi"),
        ("Hitopadesh Ki Kathayein", "Narayan Pandit", "Hindi"),
        ("Tenali Rama Ki Kahaniyan", "Anant Pai", "Hindi"),
        ("Champak", "Delhi Press", "Magazines"),
        ("Tinkle", "ACK Media", "Magazines"),
        ("National Geographic Kids", "National Geographic", "Magazines"),
        ("Science Reporter", "CSIR", "Magazines"),
        ("Children's World", "Children's Book Trust", "Magazines"),
        ("Pratiyogita Darpan", "Upkar Prakashan", "Magazines"),
        ("Competition Success Review", "CSR Editors", "Magazines"),
        ("Bal Bharati", "NCERT", "Magazines"),
    ];

    // (category, name, sku, unit, opening, reorder, target stock now)
    private static readonly (string Cat, string Name, string Sku, string Unit, int Open, int Reorder, int Target)[] OpsItems =
    [
        ("Stationery", "A4 Copier Paper (500 sheets)", "STA-001", "Ream", 120, 40, 85),
        ("Stationery", "Blue Ball Pens", "STA-002", "Box", 60, 15, 12),
        ("Stationery", "Black Ball Pens", "STA-003", "Box", 40, 10, 22),
        ("Stationery", "Whiteboard Markers", "STA-004", "Box", 50, 12, 9),
        ("Stationery", "Chalk Sticks (white)", "STA-005", "Box", 80, 20, 46),
        ("Stationery", "Stapler Pins", "STA-006", "Box", 100, 25, 64),
        ("Stationery", "Notebooks 172 pages", "STA-007", "Piece", 800, 200, 540),
        ("Stationery", "Registers (Attendance)", "STA-008", "Piece", 60, 15, 28),
        ("Furniture", "Student Desk (2-seater)", "FUR-001", "Piece", 400, 20, 398),
        ("Furniture", "Student Chair", "FUR-002", "Piece", 800, 40, 790),
        ("Furniture", "Teacher Table", "FUR-003", "Piece", 45, 5, 44),
        ("Furniture", "Steel Almirah", "FUR-004", "Piece", 20, 3, 2),
        ("Furniture", "Whiteboard 6x4 ft", "FUR-005", "Piece", 35, 4, 33),
        ("Sports Equipment", "Football (size 5)", "SPT-001", "Piece", 25, 8, 6),
        ("Sports Equipment", "Cricket Bat", "SPT-002", "Piece", 20, 5, 14),
        ("Sports Equipment", "Cricket Ball (leather)", "SPT-003", "Piece", 40, 12, 18),
        ("Sports Equipment", "Badminton Racket", "SPT-004", "Piece", 24, 6, 5),
        ("Sports Equipment", "Skipping Rope", "SPT-005", "Piece", 60, 15, 41),
        ("Sports Equipment", "Volleyball", "SPT-006", "Piece", 12, 4, 9),
        ("Lab Equipment", "Beaker 250 ml", "LAB-001", "Piece", 80, 20, 52),
        ("Lab Equipment", "Test Tubes", "LAB-002", "Box", 30, 8, 7),
        ("Lab Equipment", "Microscope", "LAB-003", "Piece", 12, 3, 11),
        ("Lab Equipment", "Bunsen Burner", "LAB-004", "Piece", 15, 4, 13),
        ("Lab Equipment", "Safety Goggles", "LAB-005", "Piece", 60, 15, 38),
        ("Cleaning Supplies", "Floor Cleaner (5 L)", "CLN-001", "Can", 40, 10, 8),
        ("Cleaning Supplies", "Phenyl (1 L)", "CLN-002", "Bottle", 80, 20, 47),
        ("Cleaning Supplies", "Hand Wash Liquid (5 L)", "CLN-003", "Can", 30, 8, 19),
        ("Cleaning Supplies", "Brooms", "CLN-004", "Piece", 60, 15, 33),
        ("Cleaning Supplies", "Garbage Bags (large)", "CLN-005", "Pack", 100, 25, 60),
        ("Electronics", "Desktop Computer", "ELE-001", "Piece", 40, 4, 39),
        ("Electronics", "Projector", "ELE-002", "Piece", 10, 2, 10),
        ("Electronics", "LED Tube Light", "ELE-003", "Piece", 150, 30, 24),
        ("Electronics", "Ceiling Fan", "ELE-004", "Piece", 90, 10, 87),
        ("Electronics", "Wireless Microphone", "ELE-005", "Piece", 8, 2, 7),
        ("Uniform and Books", "School Uniform Shirt (assorted)", "UNI-001", "Piece", 500, 100, 310),
        ("Uniform and Books", "School Uniform Pant/Skirt (assorted)", "UNI-002", "Piece", 500, 100, 82),
        ("Uniform and Books", "School Tie", "UNI-003", "Piece", 300, 60, 175),
        ("Uniform and Books", "Class 10 Textbook Set", "UNI-004", "Set", 120, 30, 64),
        ("Uniform and Books", "Class 5 Textbook Set", "UNI-005", "Set", 150, 30, 22),
        ("Uniform and Books", "Nursery Activity Kit", "UNI-006", "Kit", 100, 25, 71),
        ("Uniform and Books", "School Diary", "UNI-007", "Piece", 700, 150, 420),
    ];

    private static async Task SeedSampleOperationsAsync(AppDbContext db, SampleContext ctx)
    {
        var tenantId = ctx.TenantId; var schoolId = ctx.SchoolId;
        await SeedSampleLibraryAsync(db, ctx, tenantId, schoolId);
        await SeedSampleInventoryAsync(db, ctx, tenantId, schoolId);
        await SeedSampleTransportAsync(db, ctx, tenantId, schoolId);
    }

    private static async Task SeedSampleLibraryAsync(AppDbContext db, SampleContext ctx, Guid tenantId, Guid schoolId)
    {
        var rng = ctx.NewRng(50);
        var existingIsbns = await db.LibraryBooks.Where(b => b.SchoolId == schoolId && b.Isbn != null).Select(b => b.Isbn!).ToListAsync();
        var isbnSet = new HashSet<string>(existingIsbns);
        var books = new List<LibraryBook>();
        var seq = 1;

        void AddBook(string title, string author, string category)
        {
            string isbn;
            do { isbn = $"978-81-{7000 + seq * 7:D4}-{seq % 10}"; seq++; } while (isbnSet.Contains(isbn));
            isbnSet.Add(isbn);
            var copies = 3 + rng.Next(0, 5);
            var b = new LibraryBook
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Title = title, Author = author, Isbn = isbn,
                Category = category, TotalCopies = copies, AvailableCopies = copies, CreatedBy = ctx.CreatedBy
            };
            books.Add(b);
        }

        foreach (var (t, a, c) in OpsBooks) AddBook(t, a, c);

        // Textbooks for Grades 1-10, plus language readers.
        var textSubjects = new[] { "Mathematics", "English Reader", "Science", "Social Studies" };
        for (var g = 1; g <= 10; g++)
        {
            foreach (var s in textSubjects)
            {
                if (g <= 2 && (s == "Science" || s == "Social Studies")) continue;
                AddBook($"Grade {g} {s} Textbook", g <= 5 ? "SCERT Telangana" : "NCERT", "Textbooks");
            }
        }
        for (var g = 3; g <= 10; g += 1)
        {
            if (g % 2 == 1) AddBook($"Grade {g} Telugu Vachakam", "SCERT Telangana", "Textbooks");
            else AddBook($"Grade {g} Hindi Pustak", "NCERT", "Textbooks");
        }

        // Issues
        var students = ctx.Students;
        var issues = new List<LibraryIssue>();
        if (students.Count > 0 && books.Count > 0)
        {
            var today = ctx.Today;
            var outBooks = new HashSet<Guid>();
            var pairs = new HashSet<(Guid, Guid)>();
            for (var i = 0; i < 60; i++)
            {
                var st = students[rng.Next(students.Count)];
                LibraryBook bk;
                var guard = 0;
                do { bk = books[rng.Next(books.Count)]; guard++; }
                while ((pairs.Contains((bk.Id, st.StudentId)) || (i < 15 && outBooks.Contains(bk.Id))) && guard < 50);
                pairs.Add((bk.Id, st.StudentId));

                DateOnly issued, due; DateOnly? returned = null; decimal fine = 0;
                if (i < 6)
                {   // overdue and still out: due 2-18 days ago
                    var over = 2 + i * 3;
                    due = today.AddDays(-over); issued = due.AddDays(-14);
                }
                else if (i < 15)
                {   // currently out, not yet due
                    issued = today.AddDays(-rng.Next(0, 10)); due = issued.AddDays(14);
                    if (due < today) due = today.AddDays(2);
                }
                else
                {   // returned, some late with fine at Rs 2 per day
                    issued = today.AddDays(-rng.Next(20, 100)); due = issued.AddDays(14);
                    var late = i % 7 == 0 ? rng.Next(1, 8) : 0;
                    returned = due.AddDays(late > 0 ? late : -rng.Next(0, 6));
                    if (returned > today) returned = today;
                    fine = late * 2m;
                }
                if (returned is null) { outBooks.Add(bk.Id); bk.AvailableCopies--; }
                issues.Add(new LibraryIssue
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, BookId = bk.Id, StudentId = st.StudentId,
                    IssuedOn = issued, DueOn = due, ReturnedOn = returned, FineAmount = fine, CreatedBy = ctx.CreatedBy
                });
            }
        }
        db.LibraryBooks.AddRange(books);
        await db.SaveChangesAsync();
        db.LibraryIssues.AddRange(issues);
        await db.SaveChangesAsync();
    }

    private static async Task SeedSampleInventoryAsync(AppDbContext db, SampleContext ctx, Guid tenantId, Guid schoolId)
    {
        var rng = ctx.NewRng(51);
        var cats = await db.InventoryCategories.Where(c => c.SchoolId == schoolId).ToListAsync();
        foreach (var name in OpsItems.Select(i => i.Cat).Distinct())
        {
            if (cats.Any(x => string.Equals(x.Name, name, StringComparison.OrdinalIgnoreCase))) continue;
            var c = new InventoryCategory { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = name, CreatedBy = ctx.CreatedBy };
            db.InventoryCategories.Add(c); cats.Add(c);
        }
        await db.SaveChangesAsync();

        var existingSkus = await db.InventoryItems.Where(i => i.SchoolId == schoolId && i.Sku != null).Select(i => i.Sku!).ToListAsync();
        var skuSet = new HashSet<string>(existingSkus, StringComparer.OrdinalIgnoreCase);
        var items = new List<InventoryItem>();
        var moves = new List<InventoryMovement>();
        var today = ctx.Today;

        foreach (var d in OpsItems)
        {
            if (skuSet.Contains(d.Sku)) continue;
            var cat = cats.First(x => string.Equals(x.Name, d.Cat, StringComparison.OrdinalIgnoreCase));
            var item = new InventoryItem
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, CategoryId = cat.Id, Name = d.Name, Sku = d.Sku,
                Unit = d.Unit, OpeningStock = d.Open, ReorderLevel = d.Reorder, CreatedBy = ctx.CreatedBy
            };
            items.Add(item);

            // Plan movements so that opening + in - out == target.
            var ins = new List<int>();
            var inCount = rng.Next(0, 3);
            for (var k = 0; k < inCount; k++) ins.Add(Math.Max(1, d.Open / 4 + rng.Next(0, Math.Max(1, d.Open / 6))));
            var total = d.Open + ins.Sum();
            if (total < d.Target) ins.Add(d.Target - total);
            total = d.Open + ins.Sum();
            var outTotal = total - d.Target;
            var outs = new List<int>();
            if (outTotal > 0)
            {
                var parts = Math.Min(outTotal, rng.Next(3, 6));
                var remaining = outTotal;
                for (var k = 0; k < parts; k++)
                {
                    var q = k == parts - 1 ? remaining : Math.Max(1, Math.Min(remaining - (parts - k - 1), remaining / (parts - k) + rng.Next(-1, 2)));
                    outs.Add(q); remaining -= q;
                }
            }
            string[] inRefs = ["PO-" + d.Sku, "Vendor delivery", "Donation"];
            string[] outRefs = ["Issued to staff room", "Issued to class", "Lab requisition", "Sports dept", "Office use", "Annual day"];
            foreach (var q in ins)
                moves.Add(new InventoryMovement
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, ItemId = item.Id, MovementType = "In", Quantity = q,
                    Reference = $"{inRefs[rng.Next(inRefs.Length)]}-{rng.Next(100, 999)}", Notes = "Stock received",
                    CreatedAt = OpsUtc(today.AddDays(-rng.Next(2, 90)), 10, rng.Next(0, 59)), CreatedBy = ctx.CreatedBy
                });
            foreach (var q in outs)
                moves.Add(new InventoryMovement
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, ItemId = item.Id, MovementType = "Out", Quantity = q,
                    Reference = outRefs[rng.Next(outRefs.Length)], Notes = "Stock issued",
                    CreatedAt = OpsUtc(today.AddDays(-rng.Next(1, 85)), 11, rng.Next(0, 59)), CreatedBy = ctx.CreatedBy
                });
        }
        db.InventoryItems.AddRange(items);
        await db.SaveChangesAsync();
        db.InventoryMovements.AddRange(moves);
        await db.SaveChangesAsync();
    }

    private static async Task SeedSampleTransportAsync(AppDbContext db, SampleContext ctx, Guid tenantId, Guid schoolId)
    {
        var rng = ctx.NewRng(52);
        var today = ctx.Today;

        // Drivers: SMP-D employees (created here only if the people seeder has not made them).
        var drivers = await db.Employees.Where(e => e.SchoolId == schoolId && e.EmployeeCode.StartsWith("SMP-D")).OrderBy(e => e.EmployeeCode).ToListAsync();
        if (drivers.Count < 5)
        {
            var dept = await db.Departments.FirstOrDefaultAsync(d => d.SchoolId == schoolId && d.Name == "Transport");
            var desig = await db.Designations.FirstOrDefaultAsync(d => d.SchoolId == schoolId && d.Name == "Driver");
            string[][] names = [["Ramulu", "Yadav"], ["Srinivas", "Goud"], ["Mahesh", "Kumar"], ["Abdul", "Rahim"], ["Narsimha", "Rao"], ["Bhaskar", "Reddy"]];
            for (var i = 0; i < names.Length && drivers.Count < 6; i++)
            {
                var code = $"SMP-D{i + 1:D2}";
                if (drivers.Any(d => d.EmployeeCode == code)) continue;
                var e = new Employee
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, EmployeeCode = code, FirstName = names[i][0], LastName = names[i][1],
                    Email = $"{names[i][0]}.{names[i][1]}@sample.school.edu".ToLowerInvariant(), Phone = $"9848{10000 + i * 137:D6}",
                    DepartmentId = dept?.Id, DesignationId = desig?.Id, JoiningDate = today.AddYears(-3 - i % 4),
                    Status = EmployeeStatus.Active, BasicSalary = 22000 + i * 500, CreatedBy = ctx.CreatedBy
                };
                db.Employees.Add(e); ctx.Employees.Add(e); drivers.Add(e);
            }
            await db.SaveChangesAsync();
        }

        // Vehicles
        var vehicles = await db.Vehicles.Where(v => v.SchoolId == schoolId).ToListAsync();
        var newVehicles = new (string Reg, int Cap, int InsDays, int FitDays)[]
        {
            ("TS09 AB 1234", 40, 220, 180), ("TS09 CD 5678", 32, 18, 150), ("TS10 EF 2468", 48, 310, 9), ("TS08 GH 1357", 28, 140, 260)
        };
        foreach (var nv in newVehicles)
        {
            if (vehicles.Any(x => string.Equals(x.RegistrationNumber, nv.Reg, StringComparison.OrdinalIgnoreCase))) continue;
            var v = new Vehicle
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, RegistrationNumber = nv.Reg, Capacity = nv.Cap,
                InsuranceExpiry = today.AddDays(nv.InsDays), FitnessExpiry = today.AddDays(nv.FitDays), IsActive = true, CreatedBy = ctx.CreatedBy
            };
            db.Vehicles.Add(v); vehicles.Add(v);
        }

        // Routes: (name, stops [name, minutes after 06:30, lat, lng])
        var routeDefs = new (string Name, (string Stop, double Lat, double Lng)[] Stops, int StartMin)[]
        {
            ("Route 2 - Kukatpally", [("Kukatpally Housing Board", 17.4948, 78.3996), ("KPHB Phase 4", 17.4890, 78.3880), ("Moosapet", 17.4720, 78.4300), ("Balanagar", 17.4690, 78.4440), ("Erragadda", 17.4560, 78.4400), ("Ameerpet Metro", 17.4375, 78.4483)], 6 * 60 + 25),
            ("Route 3 - Secunderabad", [("Secunderabad Station", 17.4344, 78.5013), ("Paradise Circle", 17.4416, 78.4863), ("Begumpet", 17.4440, 78.4640), ("Prakash Nagar", 17.4430, 78.4590), ("Rasoolpura", 17.4420, 78.4780), ("Punjagutta", 17.4260, 78.4520)], 6 * 60 + 30),
            ("Route 4 - Madhapur", [("Hitech City", 17.4435, 78.3772), ("Madhapur Main Road", 17.4486, 78.3908), ("Kondapur", 17.4600, 78.3640), ("Gachibowli", 17.4401, 78.3489), ("Raidurg", 17.4290, 78.3830), ("Jubilee Hills Check Post", 17.4319, 78.4070), ("Film Nagar", 17.4150, 78.4050)], 6 * 60 + 20),
            ("Route 5 - LB Nagar", [("LB Nagar Circle", 17.3457, 78.5522), ("Kothapet", 17.3660, 78.5430), ("Dilsukhnagar", 17.3688, 78.5247), ("Malakpet", 17.3760, 78.5100), ("Nampally", 17.3850, 78.4690)], 6 * 60 + 35),
            ("Route 6 - Uppal", [("Uppal Ring Road", 17.4010, 78.5590), ("Habsiguda", 17.4170, 78.5400), ("Tarnaka", 17.4280, 78.5330), ("Mettuguda", 17.4380, 78.5170), ("Tarbund", 17.4500, 78.5000), ("Bowenpally", 17.4700, 78.4800)], 6 * 60 + 15),
        };
        var routes = await db.Routes.Where(r => r.SchoolId == schoolId).ToListAsync();
        foreach (var rd in routeDefs)
        {
            if (routes.Any(r => string.Equals(r.Name, rd.Name, StringComparison.OrdinalIgnoreCase))) continue;
            var route = new Route { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = rd.Name, IsActive = true, CreatedBy = ctx.CreatedBy };
            db.Routes.Add(route); routes.Add(route);
            for (var i = 0; i < rd.Stops.Length; i++)
            {
                var mins = rd.StartMin + i * 9 + rng.Next(0, 3);
                db.RouteStops.Add(new RouteStop
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, RouteId = route.Id, Name = rd.Stops[i].Stop, StopOrder = i + 1,
                    PickupTime = new TimeOnly(mins / 60, mins % 60), Latitude = rd.Stops[i].Lat, Longitude = rd.Stops[i].Lng, CreatedBy = ctx.CreatedBy
                });
            }
        }
        await db.SaveChangesAsync();

        // Trips for the last 14 days (school days), one per route per day.
        if (drivers.Count == 0 || vehicles.Count == 0 || routes.Count == 0) return;
        var activeVehicles = vehicles.Where(v => v.IsActive).ToList();
        if (activeVehicles.Count == 0) return;
        var from = today.AddDays(-14);
        var existingTrips = await db.Trips.Where(t => t.SchoolId == schoolId && t.TripDate >= from)
            .Select(t => new { t.RouteId, t.TripDate }).ToListAsync();
        var tripKeys = new HashSet<(Guid, DateOnly)>(existingTrips.Select(t => (t.RouteId, t.TripDate)));
        var usedToday = 0;
        foreach (var day in ctx.SchoolDays(from, today))
        {
            for (var r = 0; r < routes.Count; r++)
            {
                if (tripKeys.Contains((routes[r].Id, day))) continue;
                var veh = activeVehicles[r % activeVehicles.Count];
                var drv = drivers[r % drivers.Count];
                var startMin = rng.Next(0, 12);
                var isToday = day == today;
                var started = OpsUtc(day, 1, 0).AddMinutes(30 + startMin);   // about 06:30 IST
                if (isToday && usedToday >= 3) continue;
                if (isToday) usedToday++;
                db.Trips.Add(new Trip
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, RouteId = routes[r].Id, VehicleId = veh.Id, DriverId = drv.Id,
                    TripDate = day, StartedAt = started, EndedAt = isToday ? null : started.AddMinutes(55 + rng.Next(0, 20)),
                    IsActive = isToday, CreatedBy = ctx.CreatedBy
                });
            }
        }
        await db.SaveChangesAsync();
    }
}
