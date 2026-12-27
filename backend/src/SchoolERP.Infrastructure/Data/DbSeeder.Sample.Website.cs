using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
namespace SchoolERP.Infrastructure.Data;

// SAMPLE SCHOOL: public website content (pages, banners, gallery, events, navigation, branding).
// Student documents are deliberately not seeded: each row must point at a real stored file, and none exist for sample students.
public static partial class DbSeeder
{
    private static async Task SeedSampleWebsiteAsync(AppDbContext db, SampleContext ctx)
    {
        var tenantId = ctx.TenantId; var schoolId = ctx.SchoolId;
        var rng = ctx.NewRng(60);
        var now = DateTime.UtcNow;

        string Json(string heading, params string[] paras) =>
            System.Text.Json.JsonSerializer.Serialize(new
            {
                blocks = new object[]
                {
                    new { type = "heading", text = heading },
                    new { type = "paragraph", text = string.Join("\n\n", paras) }
                }
            });

        // (slug, title, meta description, heading, paragraphs)
        var pageDefs = new (string Slug, string Title, string Meta, string Heading, string[] Body)[]
        {
            ("home", "Home", "Welcome to our school: nurturing curious, confident learners from Nursery to Grade 10.",
                "Welcome to our school",
                ["We are a co-educational day school for Nursery to Grade 10, where every child is known by name and encouraged to grow in mind, body and character.",
                 "Our small classes, caring teachers and balanced programme of academics, sports and the arts help children discover what they are good at and enjoy learning every day."]),
            ("about-us", "About Us", "Our story, vision and values.",
                "About our school",
                ["Our school began with a simple belief: children learn best when they feel safe, respected and curious. Today we are a community of students, teachers and parents working together.",
                 "Our vision is to develop thoughtful, responsible young people who love learning. Our values are respect, honesty, perseverance and care for others and for the environment."]),
            ("pre-primary", "Pre-Primary (Nursery to UKG)", "Play-based early years programme for ages 3 to 5.",
                "Pre-Primary: Nursery, LKG and UKG",
                ["Our early years programme is built around play, stories, songs and hands-on discovery. Children build language, early number sense, social skills and confidence in a warm, safe classroom.",
                 "Small groups, a teaching assistant in every room and regular communication with parents help each child settle happily."]),
            ("primary", "Primary School (Grades 1 to 5)", "Strong foundations in language, mathematics, science and the arts.",
                "Primary School: Grades 1 to 5",
                ["Primary students develop strong reading, writing and number skills through activity-based learning. Environmental studies, computers, art and physical education round out the day.",
                 "Regular assessments, reading programmes and student-led showcases keep learning joyful and visible to parents."]),
            ("middle-school", "Middle School (Grades 6 to 8)", "Concept-based learning that builds independence and curiosity.",
                "Middle School: Grades 6 to 8",
                ["In the middle years students move to subject teachers and begin to think more deeply. Science labs, projects, debates and clubs help them ask questions and work as a team.",
                 "Counselling support and mentoring help students manage the step up in independence."]),
            ("high-school", "High School (Grades 9 to 10)", "Focused preparation for board examinations with career guidance.",
                "High School: Grades 9 and 10",
                ["High school students receive focused academic support, regular practice tests and guidance for the board examinations, along with career counselling and leadership opportunities.",
                 "Remedial and enrichment classes make sure every student is supported, whatever their starting point."]),
            ("admissions", "Admissions", "How to apply, documents required and key dates.",
                "Admissions",
                ["Admissions are open for Nursery to Grade 9. Parents can enquire through the enquiry form on this website or visit the front office between 9:00 am and 3:00 pm on working days.",
                 "Please keep the birth certificate, previous report card (where applicable), address proof and recent photographs ready. Our admissions team will guide you through each step, including a friendly interaction with the child."]),
            ("facilities", "Facilities", "Classrooms, labs, library, playground and transport.",
                "Our facilities",
                ["Bright, well-ventilated classrooms, science and computer laboratories, a library with age-appropriate books, a play area for young children and a sports ground.",
                 "Safe school transport covers major routes in the city, with trained drivers and attendants on every bus."]),
            ("contact", "Contact Us", "Reach the school office.",
                "Contact us",
                ["Our front office is open Monday to Saturday from 9:00 am to 4:00 pm. You can call, email or visit us during these hours.",
                 "Use the enquiry form on the home page for admission questions and we will respond within two working days."]),
            ("fee-and-policies", "Fee and Policies", "Fee structure, payment options and school policies.",
                "Fee and policies",
                ["Fees are payable term-wise and can be paid at the school office or online through the parent portal. A fee structure for each grade is shared at the time of admission.",
                 "Our policies on attendance, uniform, anti-bullying, child safety and use of technology are shared with parents and available at the front office."]),
            ("careers", "Careers", "Join our team of teachers and staff.",
                "Careers",
                ["We welcome applications from passionate teachers and support staff who enjoy working with children.",
                 "Please send your resume to the school office email with the position name in the subject line. Shortlisted candidates will be contacted for a demo class and interview."]),
        };

        var slugs = pageDefs.Select(p => p.Slug).ToList();
        var existingPages = await db.CmsPages.IgnoreQueryFilters()
            .Where(p => p.TenantId == tenantId && p.SchoolId == schoolId && slugs.Contains(p.Slug)).ToListAsync();
        var pageIds = new Dictionary<string, Guid>();
        foreach (var d in pageDefs)
        {
            var ex = existingPages.FirstOrDefault(p => p.Slug == d.Slug);
            if (ex is not null) { if (!ex.IsDeleted) pageIds[d.Slug] = ex.Id; continue; }
            var content = Json(d.Heading, d.Body);
            var page = new CmsPage
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Title = d.Title, Slug = d.Slug,
                MetaDescription = d.Meta, ContentJson = content, Status = "Published", PublishedAt = now,
                PublishedBy = ctx.CreatedBy, Revision = 1, CreatedBy = ctx.CreatedBy
            };
            db.CmsPages.Add(page);
            pageIds[d.Slug] = page.Id;
            db.CmsPageRevisions.Add(new CmsPageRevision
            {
                Id = Guid.NewGuid(), TenantId = tenantId, PageId = page.Id, ContentJson = content, Revision = 1,
                SavedBy = ctx.CreatedBy, CreatedBy = ctx.CreatedBy
            });
        }
        await db.SaveChangesAsync();

        // Banners
        if (!await db.CmsBanners.AnyAsync(b => b.SchoolId == schoolId))
        {
            var banners = new (string Title, string Sub, string Link)[]
            {
                ("Admissions Open for the New Academic Year", "Nursery to Grade 9. Apply today and visit our campus. Enquire Now", "/admissions"),
                ("Learning That Goes Beyond the Classroom", "Science, sports, arts and leadership for every child. Explore Academics", "/primary"),
                ("A Safe, Caring and Joyful Campus", "Meet our teachers and see our facilities. Take a Tour", "/facilities"),
            };
            for (var i = 0; i < banners.Length; i++)
                db.CmsBanners.Add(new CmsBanner
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Title = banners[i].Title, Subtitle = banners[i].Sub,
                    ImageUrl = null, LinkUrl = banners[i].Link, SortOrder = i + 1, IsActive = true, CreatedBy = ctx.CreatedBy
                });
        }

        // Gallery
        if (!await db.CmsGalleryItems.AnyAsync(g => g.SchoolId == schoolId))
        {
            var albums = new (string Album, string[] Titles)[]
            {
                ("Annual Day", ["Welcome dance", "Chief guest address", "Prize distribution", "Class 5 skit"]),
                ("Sports Day", ["March past", "100 metre race", "Relay finals", "Tug of war"]),
                ("Science Fair", ["Working models", "Chemistry demonstration", "Young inventors", "Robotics corner"]),
            };
            var order = 1;
            foreach (var (album, titles) in albums)
                foreach (var t in titles)
                    db.CmsGalleryItems.Add(new CmsGalleryItem
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Title = t, Caption = album + ": " + t,
                        MediaUrl = "assets/logo.png", MediaType = "Image", ThumbnailUrl = null, Album = album,
                        IsHidden = false, SortOrder = order++, CreatedBy = ctx.CreatedBy
                    });
        }

        // Events (upcoming, published)
        if (!await db.CmsEvents.AnyAsync(e => e.SchoolId == schoolId))
        {
            var events = new (string Title, string Desc, int Days, string Place)[]
            {
                ("Parent-Teacher Meeting", "Meet class teachers and discuss your child's progress.", 10, "School auditorium"),
                ("Science Exhibition", "Student projects and working models from Grades 3 to 10.", 21, "Main building"),
                ("Annual Sports Day", "Track and field events, march past and prize distribution.", 35, "School ground"),
                ("Annual Day Celebration", "Cultural programme, awards and performances by every class.", 60, "School auditorium"),
                ("Admissions Open House", "Campus tour and a chat with the principal for prospective parents.", 14, "Front office"),
            };
            foreach (var e in events)
                db.CmsEvents.Add(new CmsEvent
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Title = e.Title, Description = e.Desc,
                    ImageUrl = null, EventDate = ctx.Today.AddDays(e.Days), Location = e.Place, Status = "Published",
                    PublishedAt = now, CreatedBy = ctx.CreatedBy
                });
        }

        // Navigation: Primary menu
        if (!await db.CmsNavMenus.AnyAsync(m => m.SchoolId == schoolId && m.Location == "Primary"))
        {
            var menu = new CmsNavMenu { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Location = "Primary", CreatedBy = ctx.CreatedBy };
            db.CmsNavMenus.Add(menu);
            await db.SaveChangesAsync();

            var order = 1;
            CmsNavItem Item(string label, string? slug, Guid? parent)
            {
                var it = new CmsNavItem
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, MenuId = menu.Id, Label = label,
                    Url = slug is null ? null : (slug == "home" ? "/" : "/" + slug),
                    PageId = slug is not null && pageIds.TryGetValue(slug, out var pid) ? pid : null,
                    SortOrder = order++, ParentId = parent, CreatedBy = ctx.CreatedBy
                };
                db.CmsNavItems.Add(it);
                return it;
            }
            Item("Home", "home", null);
            Item("About Us", "about-us", null);
            var acad = Item("Academics", null, null);
            Item("Pre-Primary", "pre-primary", acad.Id);
            Item("Primary", "primary", acad.Id);
            Item("Middle School", "middle-school", acad.Id);
            Item("High School", "high-school", acad.Id);
            Item("Admissions", "admissions", null);
            Item("Facilities", "facilities", null);
            Item("Fee and Policies", "fee-and-policies", null);
            Item("Careers", "careers", null);
            Item("Contact", "contact", null);
        }

        // Branding (unique per school)
        if (!await db.CmsBrandings.IgnoreQueryFilters().AnyAsync(b => b.SchoolId == schoolId))
        {
            db.CmsBrandings.Add(new CmsBranding
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, PrimaryColor = "#1E3A8A", SecondaryColor = "#F59E0B",
                FontFamily = "Poppins, sans-serif", HeroTagline = "Nurturing curious, confident learners from Nursery to Grade 10",
                AboutText = "A co-educational day school where every child is known, supported and inspired to learn.",
                ContactEmail = "info@sample.school.edu", ContactPhone = "9700000000", Address = "School Road, Sample City",
                CreatedBy = ctx.CreatedBy
            });
        }
        await db.SaveChangesAsync();
    }
}
