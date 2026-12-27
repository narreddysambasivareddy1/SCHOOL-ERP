using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record SaveLibraryBookRequest(string Title, string? Author, string? Isbn, string? Category, int TotalCopies);
public record IssueLibraryBookRequest(Guid BookId, Guid StudentId, DateOnly DueOn);
public record SaveInventoryCategoryRequest(string Name);
public record SaveInventoryItemRequest(Guid CategoryId, string Name, string? Sku, string Unit, decimal OpeningStock, decimal ReorderLevel);
public record SaveInventoryMovementRequest(Guid ItemId, string MovementType, decimal Quantity, string? Reference, string? Notes);

[ApiController]
[Route("api/schools/{schoolId}/library")]
[Authorize]
public class LibraryController(AppDbContext db) : ControllerBase
{
    [HttpGet("books")]
    public async Task<IActionResult> GetBooks(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var rows = await db.LibraryBooks
            .Where(x => x.TenantId == tenantId && x.SchoolId == schoolId)
            .OrderBy(x => x.Title)
            .Select(x => new { x.Id, x.Title, x.Author, x.Isbn, x.Category, x.TotalCopies, x.AvailableCopies })
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("books")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> SaveBook(Guid schoolId, SaveLibraryBookRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (string.IsNullOrWhiteSpace(req.Title) || req.TotalCopies < 0)
            return BadRequest(new { error = "Title and a non-negative copy count are required." });
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var book = new LibraryBook
        {
            TenantId = tenantId,
            SchoolId = schoolId,
            Title = req.Title.Trim(),
            Author = req.Author?.Trim(),
            Isbn = req.Isbn?.Trim(),
            Category = req.Category?.Trim(),
            TotalCopies = req.TotalCopies,
            AvailableCopies = req.TotalCopies
        };
        db.LibraryBooks.Add(book);
        await db.SaveChangesAsync(ct);
        return Ok(new { book.Id, book.Title, book.TotalCopies, book.AvailableCopies });
    }

    [HttpGet("issues")]
    public async Task<IActionResult> GetIssues(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var rows = await db.LibraryIssues
            .Where(x => x.TenantId == tenantId && x.SchoolId == schoolId)
            .Include(x => x.Book).Include(x => x.Student)
            .OrderByDescending(x => x.IssuedOn)
            .Select(x => new
            {
                x.Id,
                bookTitle = x.Book!.Title,
                studentName = x.Student!.FirstName + " " + x.Student!.LastName,
                x.IssuedOn,
                x.DueOn,
                x.ReturnedOn,
                x.FineAmount
            })
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("issues")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> IssueBook(Guid schoolId, IssueLibraryBookRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var book = await db.LibraryBooks.FirstOrDefaultAsync(x =>
            x.Id == req.BookId && x.TenantId == tenantId && x.SchoolId == schoolId, ct);
        if (book is null) return NotFound();
        if (book.AvailableCopies <= 0) return Conflict(new { error = "No copies are available." });
        var student = await db.Students.FirstOrDefaultAsync(x =>
            x.Id == req.StudentId && x.TenantId == tenantId && x.SchoolId == schoolId, ct);
        if (student is null) return NotFound();
        if (req.DueOn < DateOnly.FromDateTime(DateTime.UtcNow))
            return BadRequest(new { error = "Due date cannot be in the past." });

        db.LibraryIssues.Add(new LibraryIssue
        {
            TenantId = tenantId,
            SchoolId = schoolId,
            BookId = book.Id,
            StudentId = student.Id,
            IssuedOn = DateOnly.FromDateTime(DateTime.UtcNow),
            DueOn = req.DueOn
        });
        book.AvailableCopies--;
        await db.SaveChangesAsync(ct);
        return Ok(new { bookId = book.Id, studentId = student.Id, dueOn = req.DueOn });
    }

    [HttpPost("issues/{issueId}/return")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> ReturnBook(Guid schoolId, Guid issueId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var issue = await db.LibraryIssues.Include(x => x.Book).FirstOrDefaultAsync(x =>
            x.Id == issueId && x.TenantId == tenantId && x.SchoolId == schoolId, ct);
        if (issue is null) return NotFound();
        if (issue.ReturnedOn.HasValue) return Conflict(new { error = "This issue has already been returned." });
        issue.ReturnedOn = DateOnly.FromDateTime(DateTime.UtcNow);
        if (issue.Book is not null && issue.Book.AvailableCopies < issue.Book.TotalCopies)
            issue.Book.AvailableCopies++;
        await db.SaveChangesAsync(ct);
        return Ok(new { issue.Id, issue.ReturnedOn });
    }
}

[ApiController]
[Route("api/schools/{schoolId}/inventory")]
[Authorize]
public class InventoryController(AppDbContext db) : ControllerBase
{
    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        return Ok(await db.InventoryCategories
            .Where(x => x.TenantId == tenantId && x.SchoolId == schoolId)
            .OrderBy(x => x.Name)
            .Select(x => new { x.Id, x.Name })
            .ToListAsync(ct));
    }

    [HttpPost("categories")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> SaveCategory(Guid schoolId, SaveInventoryCategoryRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (string.IsNullOrWhiteSpace(req.Name)) return BadRequest(new { error = "Category name is required." });
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var category = new InventoryCategory { TenantId = tenantId, SchoolId = schoolId, Name = req.Name.Trim() };
        db.InventoryCategories.Add(category);
        await db.SaveChangesAsync(ct);
        return Ok(new { category.Id, category.Name });
    }

    [HttpGet("items")]
    public async Task<IActionResult> GetItems(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var items = await db.InventoryItems
            .Where(x => x.TenantId == tenantId && x.SchoolId == schoolId)
            .Include(x => x.Category)
            .OrderBy(x => x.Name)
            .ToListAsync(ct);
        var movements = await db.InventoryMovements
            .Where(x => x.TenantId == tenantId && x.SchoolId == schoolId)
            .GroupBy(x => x.ItemId)
            .Select(g => new
            {
                ItemId = g.Key,
                Balance = g.Sum(x => x.MovementType == "In" ? x.Quantity : -x.Quantity)
            })
            .ToListAsync(ct);
        var balances = movements.ToDictionary(x => x.ItemId, x => x.Balance);
        return Ok(items.Select(x => new
        {
            x.Id,
            x.Name,
            x.Sku,
            x.Unit,
            x.ReorderLevel,
            category = x.Category!.Name,
            stock = x.OpeningStock + (balances.TryGetValue(x.Id, out var balance) ? balance : 0)
        }));
    }

    [HttpPost("items")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> SaveItem(Guid schoolId, SaveInventoryItemRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (string.IsNullOrWhiteSpace(req.Name) || req.OpeningStock < 0 || req.ReorderLevel < 0)
            return BadRequest(new { error = "Name and non-negative stock levels are required." });
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var category = await db.InventoryCategories.FirstOrDefaultAsync(x =>
            x.Id == req.CategoryId && x.TenantId == tenantId && x.SchoolId == schoolId, ct);
        if (category is null) return NotFound();
        var item = new InventoryItem
        {
            TenantId = tenantId,
            SchoolId = schoolId,
            CategoryId = category.Id,
            Name = req.Name.Trim(),
            Sku = req.Sku?.Trim(),
            Unit = string.IsNullOrWhiteSpace(req.Unit) ? "Unit" : req.Unit.Trim(),
            OpeningStock = req.OpeningStock,
            ReorderLevel = req.ReorderLevel
        };
        db.InventoryItems.Add(item);
        await db.SaveChangesAsync(ct);
        return Ok(new { item.Id, item.Name, stock = item.OpeningStock });
    }

    [HttpPost("movements")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> SaveMovement(Guid schoolId, SaveInventoryMovementRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (req.Quantity <= 0 || (req.MovementType != "In" && req.MovementType != "Out"))
            return BadRequest(new { error = "Movement type must be In or Out and quantity must be positive." });
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var item = await db.InventoryItems.FirstOrDefaultAsync(x =>
            x.Id == req.ItemId && x.TenantId == tenantId && x.SchoolId == schoolId, ct);
        if (item is null) return NotFound();
        var balance = item.OpeningStock + await db.InventoryMovements
            .Where(x => x.TenantId == tenantId && x.SchoolId == schoolId && x.ItemId == item.Id)
            .SumAsync(x => x.MovementType == "In" ? x.Quantity : -x.Quantity, ct);
        if (req.MovementType == "Out" && balance - req.Quantity < 0)
            return Conflict(new { error = "Insufficient stock for this movement." });
        db.InventoryMovements.Add(new InventoryMovement
        {
            TenantId = tenantId,
            SchoolId = schoolId,
            ItemId = item.Id,
            MovementType = req.MovementType,
            Quantity = req.Quantity,
            Reference = req.Reference?.Trim(),
            Notes = req.Notes?.Trim()
        });
        await db.SaveChangesAsync(ct);
        return Ok(new { item.Id, item.Name, movement = req.MovementType, req.Quantity });
    }
}
