using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/public/{schoolCode}/cms")]
public class PublicCmsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetSite(string schoolCode, CancellationToken ct)
    {
        var tenant = await db.Tenants.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Slug == schoolCode.Trim().ToLowerInvariant()
                && t.IsActive && !t.IsDeleted, ct);
        if (tenant is null) return NotFound();

        var school = await db.Schools.AsNoTracking()
            .Where(s => s.TenantId == tenant.Id && !s.IsDeleted)
            .OrderBy(s => s.Name)
            .FirstOrDefaultAsync(ct);
        if (school is null) return NotFound();

        var branding = await db.CmsBrandings.AsNoTracking()
            .FirstOrDefaultAsync(b => b.TenantId == tenant.Id
                && b.SchoolId == school.Id && !b.IsDeleted, ct);
        var pages = await db.CmsPages.AsNoTracking()
            .Where(p => p.TenantId == tenant.Id && p.SchoolId == school.Id
                && p.Status == "Published" && !p.IsDeleted)
            .Select(p => new { p.Id, p.Title, p.Slug, p.MetaDescription, p.ContentJson, p.PublishedAt })
            .ToListAsync(ct);
        var banners = await db.CmsBanners.AsNoTracking()
            .Where(b => b.TenantId == tenant.Id && b.SchoolId == school.Id
                && b.IsActive && !b.IsDeleted)
            .OrderBy(b => b.SortOrder)
            .Select(b => new { b.Id, b.Title, b.Subtitle, b.ImageUrl, b.LinkUrl, b.CampusId })
            .ToListAsync(ct);
        var gallery = await db.CmsGalleryItems.AsNoTracking()
            .Where(g => g.TenantId == tenant.Id && g.SchoolId == school.Id
                && !g.IsHidden && !g.IsDeleted)
            .OrderBy(g => g.SortOrder)
            .Select(g => new { g.Id, g.Title, g.Caption, g.MediaUrl, g.MediaType, g.ThumbnailUrl, g.Album, g.CampusId })
            .ToListAsync(ct);
        var events = await db.CmsEvents.AsNoTracking()
            .Where(e => e.TenantId == tenant.Id && e.SchoolId == school.Id
                && e.Status == "Published" && !e.IsDeleted)
            .OrderBy(e => e.EventDate)
            .Select(e => new { e.Id, e.Title, e.Description, e.ImageUrl, e.EventDate, e.Location, e.CampusId })
            .ToListAsync(ct);
        var navigation = await db.CmsNavMenus.AsNoTracking()
            .Include(m => m.Items)
            .Where(m => m.TenantId == tenant.Id && m.SchoolId == school.Id && !m.IsDeleted)
            .Select(m => new
            {
                m.Location,
                items = m.Items.Where(i => !i.IsDeleted).OrderBy(i => i.SortOrder)
                    .Select(i => new { i.Id, i.Label, i.Url, i.PageId, i.SortOrder, i.ParentId })
            })
            .ToListAsync(ct);

        return Ok(new
        {
            school = new { school.Id, school.Name, school.LogoUrl, school.PrimaryColor, school.Locale, school.Currency },
            branding,
            pages,
            banners,
            gallery,
            events,
            navigation
        });
    }

    [HttpGet("pages/{slug}")]
    public async Task<IActionResult> GetPage(string schoolCode, string slug, CancellationToken ct)
    {
        var tenant = await db.Tenants.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Slug == schoolCode.Trim().ToLowerInvariant()
                && t.IsActive && !t.IsDeleted, ct);
        if (tenant is null) return NotFound();
        var page = await db.CmsPages.AsNoTracking()
            .Where(p => p.TenantId == tenant.Id
                && p.Slug == slug.Trim().ToLowerInvariant()
                && p.Status == "Published" && !p.IsDeleted)
            .Select(p => new
            {
                p.Id,
                p.Title,
                p.Slug,
                p.MetaDescription,
                p.ContentJson,
                p.PublishedAt,
                p.CampusId
            })
            .FirstOrDefaultAsync(ct);
        return page is null ? NotFound() : Ok(page);
    }
}
