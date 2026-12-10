using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record SavePageRequest(string Title, string Slug, string? MetaDescription, string? ContentJson, Guid? CampusId);
public record PublishPageRequest(DateTime? ScheduledAt);
public record SaveBannerRequest(string Title, string? Subtitle, string? ImageUrl, string? LinkUrl, int SortOrder, bool IsActive, Guid? CampusId);
public record SaveGalleryItemRequest(string Title, string? Caption, string MediaUrl, string MediaType, string? ThumbnailUrl, string? Album, int SortOrder, Guid? CampusId);
public record SaveCmsEventRequest(string Title, string? Description, string? ImageUrl, DateOnly EventDate, string? Location, Guid? CampusId);
public record SaveNavMenuRequest(string Location, List<SaveNavItemRequest> Items);
public record SaveNavItemRequest(string Label, string? Url, Guid? PageId, int SortOrder, Guid? ParentId);
public record SaveBrandingRequest(string? LogoUrl, string? FaviconUrl, string? PrimaryColor, string? SecondaryColor, string? FontFamily, string? HeroTagline, string? AboutText, string? ContactEmail, string? ContactPhone, string? Address, string? FacebookUrl, string? TwitterUrl, string? YoutubeUrl, string? InstagramUrl);

[ApiController]
[Route("api/schools/{schoolId:guid}/cms")]
[Authorize(Roles = RoleNames.Leadership)]
public class CmsController(AppDbContext db) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tid")!);

    private async Task<bool> SchoolBelongsToTenant(Guid schoolId, CancellationToken ct) =>
        await db.Schools.AnyAsync(s => s.Id == schoolId && s.TenantId == TenantId && !s.IsDeleted, ct);

    // ── Dashboard ────────────────────────────────────────────────────────────

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        return Ok(new
        {
            pages = await db.CmsPages.CountAsync(p => p.SchoolId == schoolId && !p.IsDeleted, ct),
            publishedPages = await db.CmsPages.CountAsync(p => p.SchoolId == schoolId && p.Status == "Published" && !p.IsDeleted, ct),
            banners = await db.CmsBanners.CountAsync(b => b.SchoolId == schoolId && !b.IsDeleted, ct),
            galleryItems = await db.CmsGalleryItems.CountAsync(g => g.SchoolId == schoolId && !g.IsDeleted, ct),
            events = await db.CmsEvents.CountAsync(e => e.SchoolId == schoolId && !e.IsDeleted, ct),
        });
    }

    // ── Branding ─────────────────────────────────────────────────────────────

    [HttpGet("branding")]
    public async Task<IActionResult> GetBranding(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var branding = await db.CmsBrandings.FirstOrDefaultAsync(b => b.SchoolId == schoolId && !b.IsDeleted, ct);
        return Ok(branding);
    }

    [HttpPut("branding")]
    public async Task<IActionResult> SaveBranding(Guid schoolId, [FromBody] SaveBrandingRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var branding = await db.CmsBrandings.FirstOrDefaultAsync(b => b.SchoolId == schoolId && !b.IsDeleted, ct);
        if (branding is null)
        {
            branding = new CmsBranding { TenantId = TenantId, SchoolId = schoolId };
            db.CmsBrandings.Add(branding);
        }
        branding.LogoUrl = req.LogoUrl;
        branding.FaviconUrl = req.FaviconUrl;
        branding.PrimaryColor = req.PrimaryColor;
        branding.SecondaryColor = req.SecondaryColor;
        branding.FontFamily = req.FontFamily;
        branding.HeroTagline = req.HeroTagline;
        branding.AboutText = req.AboutText;
        branding.ContactEmail = req.ContactEmail;
        branding.ContactPhone = req.ContactPhone;
        branding.Address = req.Address;
        branding.FacebookUrl = req.FacebookUrl;
        branding.TwitterUrl = req.TwitterUrl;
        branding.YoutubeUrl = req.YoutubeUrl;
        branding.InstagramUrl = req.InstagramUrl;
        await db.SaveChangesAsync(ct);
        return Ok(branding);
    }

    // ── Pages ─────────────────────────────────────────────────────────────────

    [HttpGet("pages")]
    public async Task<IActionResult> GetPages(Guid schoolId, [FromQuery] string? status, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var query = db.CmsPages.Where(p => p.SchoolId == schoolId && !p.IsDeleted);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(p => p.Status == status);
        var pages = await query.OrderByDescending(p => p.UpdatedAt)
            .Select(p => new { p.Id, p.Title, p.Slug, p.Status, p.PublishedAt, p.ScheduledAt, p.Revision, p.CampusId, p.UpdatedAt })
            .ToListAsync(ct);
        return Ok(pages);
    }

    [HttpGet("pages/{id:guid}")]
    public async Task<IActionResult> GetPage(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        return page is null ? NotFound() : Ok(page);
    }

    [HttpPost("pages")]
    public async Task<IActionResult> CreatePage(Guid schoolId, [FromBody] SavePageRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        if (string.IsNullOrWhiteSpace(req.Title) || string.IsNullOrWhiteSpace(req.Slug))
            return BadRequest(new { error = "Title and slug are required." });

        var slug = req.Slug.Trim().ToLowerInvariant();
        if (await db.CmsPages.AnyAsync(p => p.SchoolId == schoolId && p.Slug == slug && !p.IsDeleted, ct))
            return Conflict(new { error = "A page with this slug already exists." });

        var page = new CmsPage
        {
            TenantId = TenantId, SchoolId = schoolId, CampusId = req.CampusId,
            Title = req.Title.Trim(), Slug = slug,
            MetaDescription = req.MetaDescription, ContentJson = req.ContentJson,
            Status = "Draft", Revision = 1
        };
        db.CmsPages.Add(page);
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Title, page.Slug, page.Status });
    }

    [HttpPut("pages/{id:guid}")]
    public async Task<IActionResult> UpdatePage(Guid schoolId, Guid id, [FromBody] SavePageRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();

        // Save revision before updating
        db.CmsPageRevisions.Add(new CmsPageRevision
        {
            TenantId = TenantId, PageId = page.Id,
            ContentJson = page.ContentJson, Revision = page.Revision,
            SavedBy = User.FindFirstValue(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Email) ?? "admin"
        });

        page.Title = req.Title.Trim();
        page.MetaDescription = req.MetaDescription;
        page.ContentJson = req.ContentJson;
        page.CampusId = req.CampusId;
        page.Revision++;
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Title, page.Slug, page.Status, page.Revision });
    }

    [HttpPost("pages/{id:guid}/submit-review")]
    public async Task<IActionResult> SubmitPageForReview(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        page.Status = "InReview";
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Status, page.Revision });
    }

    [HttpPost("pages/{id:guid}/approve")]
    [Authorize(Roles = "OrganizationAdmin,PlatformSuperAdmin,SchoolAdmin")]
    public async Task<IActionResult> ApprovePage(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        if (page.Status != "InReview") return BadRequest(new { error = "Only a page in review can be approved." });
        page.Status = "Approved";
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Status });
    }

    [HttpPost("pages/{id:guid}/publish")]
    public async Task<IActionResult> PublishPage(Guid schoolId, Guid id, [FromBody] PublishPageRequest? req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        if (page.Status != "Approved") return BadRequest(new { error = "Submit the page for review and approval before publishing." });

        if (req?.ScheduledAt.HasValue == true)
        {
            if (req.ScheduledAt.Value <= DateTime.UtcNow)
                return BadRequest(new { error = "Scheduled publishing time must be in the future." });
            page.ScheduledAt = req.ScheduledAt;
            page.Status = "Scheduled";
        }
        else
        {
            page.Status = "Published";
            page.PublishedAt = DateTime.UtcNow;
            page.PublishedBy = User.FindFirstValue(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Email);
        }
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Status, page.PublishedAt, page.ScheduledAt });
    }

    [HttpPost("pages/{id:guid}/unpublish")]
    public async Task<IActionResult> UnpublishPage(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        page.Status = "Draft";
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Status });
    }

    [HttpPost("pages/{id:guid}/archive")]
    public async Task<IActionResult> ArchivePage(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        page.Status = "Archived";
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Status });
    }

    [HttpGet("pages/{id:guid}/revisions")]
    public async Task<IActionResult> GetRevisions(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var revisions = await db.CmsPageRevisions
            .Where(r => r.PageId == id && !r.IsDeleted)
            .OrderByDescending(r => r.Revision)
            .Select(r => new { r.Id, r.Revision, r.SavedBy, r.CreatedAt })
            .ToListAsync(ct);
        return Ok(revisions);
    }

    [HttpPost("pages/{id:guid}/revisions/{revisionId:guid}/restore")]
    public async Task<IActionResult> RestoreRevision(Guid schoolId, Guid id, Guid revisionId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        var rev = await db.CmsPageRevisions.FirstOrDefaultAsync(r => r.Id == revisionId && r.PageId == id, ct);
        if (rev is null) return NotFound();
        page.ContentJson = rev.ContentJson;
        page.Status = "Draft";
        page.Revision++;
        await db.SaveChangesAsync(ct);
        return Ok(new { page.Id, page.Status, page.Revision });
    }

    [HttpDelete("pages/{id:guid}")]
    public async Task<IActionResult> DeletePage(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var page = await db.CmsPages.FirstOrDefaultAsync(p => p.Id == id && p.SchoolId == schoolId && !p.IsDeleted, ct);
        if (page is null) return NotFound();
        page.IsDeleted = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Page deleted." });
    }

    // ── Banners ───────────────────────────────────────────────────────────────

    [HttpGet("banners")]
    public async Task<IActionResult> GetBanners(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var banners = await db.CmsBanners
            .Where(b => b.SchoolId == schoolId && !b.IsDeleted)
            .OrderBy(b => b.SortOrder)
            .ToListAsync(ct);
        return Ok(banners);
    }

    [HttpPost("banners")]
    public async Task<IActionResult> CreateBanner(Guid schoolId, [FromBody] SaveBannerRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var banner = new CmsBanner
        {
            TenantId = TenantId, SchoolId = schoolId, CampusId = req.CampusId,
            Title = req.Title.Trim(), Subtitle = req.Subtitle, ImageUrl = req.ImageUrl,
            LinkUrl = req.LinkUrl, SortOrder = req.SortOrder, IsActive = req.IsActive
        };
        db.CmsBanners.Add(banner);
        await db.SaveChangesAsync(ct);
        return Ok(banner);
    }

    [HttpPut("banners/{id:guid}")]
    public async Task<IActionResult> UpdateBanner(Guid schoolId, Guid id, [FromBody] SaveBannerRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var banner = await db.CmsBanners.FirstOrDefaultAsync(b => b.Id == id && b.SchoolId == schoolId && !b.IsDeleted, ct);
        if (banner is null) return NotFound();
        banner.Title = req.Title.Trim(); banner.Subtitle = req.Subtitle; banner.ImageUrl = req.ImageUrl;
        banner.LinkUrl = req.LinkUrl; banner.SortOrder = req.SortOrder; banner.IsActive = req.IsActive;
        banner.CampusId = req.CampusId;
        await db.SaveChangesAsync(ct);
        return Ok(banner);
    }

    [HttpDelete("banners/{id:guid}")]
    public async Task<IActionResult> DeleteBanner(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var banner = await db.CmsBanners.FirstOrDefaultAsync(b => b.Id == id && b.SchoolId == schoolId && !b.IsDeleted, ct);
        if (banner is null) return NotFound();
        banner.IsDeleted = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Banner deleted." });
    }

    // ── Gallery ───────────────────────────────────────────────────────────────

    [HttpGet("gallery")]
    public async Task<IActionResult> GetGallery(Guid schoolId, [FromQuery] string? album, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var query = db.CmsGalleryItems.Where(g => g.SchoolId == schoolId && !g.IsDeleted);
        if (!string.IsNullOrWhiteSpace(album)) query = query.Where(g => g.Album == album);
        var items = await query.OrderBy(g => g.SortOrder).ToListAsync(ct);
        return Ok(items);
    }

    [HttpPost("gallery")]
    public async Task<IActionResult> AddGalleryItem(Guid schoolId, [FromBody] SaveGalleryItemRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var item = new CmsGalleryItem
        {
            TenantId = TenantId, SchoolId = schoolId, CampusId = req.CampusId,
            Title = req.Title.Trim(), Caption = req.Caption, MediaUrl = req.MediaUrl,
            MediaType = req.MediaType, ThumbnailUrl = req.ThumbnailUrl,
            Album = req.Album, SortOrder = req.SortOrder
        };
        db.CmsGalleryItems.Add(item);
        await db.SaveChangesAsync(ct);
        return Ok(item);
    }

    [HttpPut("gallery/{id:guid}")]
    public async Task<IActionResult> UpdateGalleryItem(Guid schoolId, Guid id, [FromBody] SaveGalleryItemRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var item = await db.CmsGalleryItems.FirstOrDefaultAsync(g => g.Id == id && g.SchoolId == schoolId && !g.IsDeleted, ct);
        if (item is null) return NotFound();
        item.Title = req.Title.Trim(); item.Caption = req.Caption; item.MediaUrl = req.MediaUrl;
        item.MediaType = req.MediaType; item.ThumbnailUrl = req.ThumbnailUrl;
        item.Album = req.Album; item.SortOrder = req.SortOrder; item.CampusId = req.CampusId;
        await db.SaveChangesAsync(ct);
        return Ok(item);
    }

    [HttpPost("gallery/{id:guid}/hide")]
    public async Task<IActionResult> HideGalleryItem(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var item = await db.CmsGalleryItems.FirstOrDefaultAsync(g => g.Id == id && g.SchoolId == schoolId && !g.IsDeleted, ct);
        if (item is null) return NotFound();
        item.IsHidden = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { item.Id, item.IsHidden });
    }

    [HttpPost("gallery/{id:guid}/restore")]
    public async Task<IActionResult> RestoreGalleryItem(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var item = await db.CmsGalleryItems.FirstOrDefaultAsync(g => g.Id == id && g.SchoolId == schoolId && !g.IsDeleted, ct);
        if (item is null) return NotFound();
        item.IsHidden = false;
        await db.SaveChangesAsync(ct);
        return Ok(new { item.Id, item.IsHidden });
    }

    [HttpDelete("gallery/{id:guid}")]
    public async Task<IActionResult> DeleteGalleryItem(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var item = await db.CmsGalleryItems.FirstOrDefaultAsync(g => g.Id == id && g.SchoolId == schoolId && !g.IsDeleted, ct);
        if (item is null) return NotFound();
        item.IsDeleted = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Gallery item deleted." });
    }

    // ── Events ────────────────────────────────────────────────────────────────

    [HttpGet("events")]
    public async Task<IActionResult> GetEvents(Guid schoolId, [FromQuery] string? status, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var query = db.CmsEvents.Where(e => e.SchoolId == schoolId && !e.IsDeleted);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(e => e.Status == status);
        var events = await query.OrderByDescending(e => e.EventDate).ToListAsync(ct);
        return Ok(events);
    }

    [HttpPost("events")]
    public async Task<IActionResult> CreateEvent(Guid schoolId, [FromBody] SaveCmsEventRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var ev = new CmsEvent
        {
            TenantId = TenantId, SchoolId = schoolId, CampusId = req.CampusId,
            Title = req.Title.Trim(), Description = req.Description, ImageUrl = req.ImageUrl,
            EventDate = req.EventDate, Location = req.Location, Status = "Draft"
        };
        db.CmsEvents.Add(ev);
        await db.SaveChangesAsync(ct);
        return Ok(ev);
    }

    [HttpPut("events/{id:guid}")]
    public async Task<IActionResult> UpdateEvent(Guid schoolId, Guid id, [FromBody] SaveCmsEventRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var ev = await db.CmsEvents.FirstOrDefaultAsync(e => e.Id == id && e.SchoolId == schoolId && !e.IsDeleted, ct);
        if (ev is null) return NotFound();
        ev.Title = req.Title.Trim(); ev.Description = req.Description; ev.ImageUrl = req.ImageUrl;
        ev.EventDate = req.EventDate; ev.Location = req.Location; ev.CampusId = req.CampusId;
        await db.SaveChangesAsync(ct);
        return Ok(ev);
    }

    [HttpPost("events/{id:guid}/publish")]
    public async Task<IActionResult> PublishEvent(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var ev = await db.CmsEvents.FirstOrDefaultAsync(e => e.Id == id && e.SchoolId == schoolId && !e.IsDeleted, ct);
        if (ev is null) return NotFound();
        ev.Status = "Published"; ev.PublishedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Ok(new { ev.Id, ev.Status, ev.PublishedAt });
    }

    [HttpDelete("events/{id:guid}")]
    public async Task<IActionResult> DeleteEvent(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var ev = await db.CmsEvents.FirstOrDefaultAsync(e => e.Id == id && e.SchoolId == schoolId && !e.IsDeleted, ct);
        if (ev is null) return NotFound();
        ev.IsDeleted = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Event deleted." });
    }

    // ── Navigation ────────────────────────────────────────────────────────────

    [HttpGet("navigation")]
    public async Task<IActionResult> GetNavigation(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var menus = await db.CmsNavMenus
            .Include(m => m.Items)
            .Where(m => m.SchoolId == schoolId && !m.IsDeleted)
            .ToListAsync(ct);
        return Ok(menus);
    }

    [HttpPut("navigation/{location}")]
    public async Task<IActionResult> SaveNavigation(Guid schoolId, string location, [FromBody] SaveNavMenuRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return Forbid();
        var menu = await db.CmsNavMenus.Include(m => m.Items)
            .FirstOrDefaultAsync(m => m.SchoolId == schoolId && m.Location == location && !m.IsDeleted, ct);

        if (menu is null)
        {
            menu = new CmsNavMenu { TenantId = TenantId, SchoolId = schoolId, Location = location };
            db.CmsNavMenus.Add(menu);
        }
        else
        {
            foreach (var item in menu.Items) item.IsDeleted = true;
        }

        foreach (var item in req.Items)
        {
            menu.Items.Add(new CmsNavItem
            {
                TenantId = TenantId, MenuId = menu.Id,
                Label = item.Label, Url = item.Url, PageId = item.PageId,
                SortOrder = item.SortOrder, ParentId = item.ParentId
            });
        }
        await db.SaveChangesAsync(ct);
        return Ok(menu);
    }
}
