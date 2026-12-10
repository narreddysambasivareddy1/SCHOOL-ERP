using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record SaveAccountRequest(string Code, string Name, string AccountType, bool IsActive);
public record SaveCashAccountRequest(string Name, string AccountType, string? AccountNumber, decimal OpeningBalance, bool IsActive);
public record SaveJournalLineRequest(Guid AccountId, decimal Debit, decimal Credit, string? Memo);
public record SaveJournalEntryRequest(DateOnly EntryDate, string Description, List<SaveJournalLineRequest> Lines);

[ApiController]
[Route("api/schools/{schoolId}/accounting")]
[Authorize(Roles = RoleNames.FeesStaff)]
public class AccountingController(AppDbContext db, IAuditService audit) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tid")!);
    private string Actor => User.FindFirstValue(ClaimTypes.Email) ?? "unknown";
    private Task<bool> SchoolBelongsToTenant(Guid schoolId, CancellationToken ct) =>
        db.Schools.AnyAsync(s => s.Id == schoolId && s.TenantId == TenantId && !s.IsDeleted, ct);

    [HttpGet("accounts")]
    public async Task<IActionResult> Accounts(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        var rows = await db.ChartOfAccounts
            .Where(a => a.SchoolId == schoolId && a.TenantId == TenantId)
            .OrderBy(a => a.Code)
            .Select(a => new { a.Id, a.Code, a.Name, a.AccountType, a.IsActive })
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("accounts")]
    public async Task<IActionResult> SaveAccount(Guid schoolId, [FromBody] SaveAccountRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
            return BadRequest(new { error = "Account code and name are required." });
        var validTypes = new[] { "Asset", "Liability", "Equity", "Income", "Expense" };
        if (!validTypes.Contains(req.AccountType)) return BadRequest(new { error = "Invalid account type." });
        if (await db.ChartOfAccounts.AnyAsync(a => a.SchoolId == schoolId && a.TenantId == TenantId
            && a.Code == req.Code.Trim(), ct))
            return Conflict(new { error = "An account with this code already exists." });
        var account = new ChartOfAccount
        {
            TenantId = TenantId, SchoolId = schoolId, Code = req.Code.Trim().ToUpperInvariant(),
            Name = req.Name.Trim(), AccountType = req.AccountType, IsActive = req.IsActive
        };
        db.ChartOfAccounts.Add(account);
        await db.SaveChangesAsync(ct);
        await audit.LogAsync(TenantId, Actor, "AccountingAccountCreated", "ChartOfAccount", account.Id.ToString(), newValues: req);
        return Ok(new { account.Id, account.Code, account.Name, account.AccountType, account.IsActive });
    }

    [HttpGet("cash-accounts")]
    public async Task<IActionResult> CashAccounts(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        var rows = await db.CashBankAccounts
            .Where(a => a.SchoolId == schoolId && a.TenantId == TenantId)
            .OrderBy(a => a.Name)
            .Select(a => new { a.Id, a.Name, a.AccountType, a.AccountNumber, a.OpeningBalance, a.IsActive })
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("cash-accounts")]
    public async Task<IActionResult> SaveCashAccount(Guid schoolId, [FromBody] SaveCashAccountRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        if (string.IsNullOrWhiteSpace(req.Name)) return BadRequest(new { error = "Account name is required." });
        var account = new CashBankAccount
        {
            TenantId = TenantId, SchoolId = schoolId, Name = req.Name.Trim(),
            AccountType = req.AccountType.Trim(), AccountNumber = req.AccountNumber,
            OpeningBalance = req.OpeningBalance, IsActive = req.IsActive
        };
        db.CashBankAccounts.Add(account);
        await db.SaveChangesAsync(ct);
        await audit.LogAsync(TenantId, Actor, "CashBankAccountCreated", "CashBankAccount", account.Id.ToString(), newValues: req);
        return Ok(account);
    }

    [HttpGet("journals")]
    public async Task<IActionResult> Journals(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        var rows = await db.AccountingJournalEntries
            .Where(e => e.SchoolId == schoolId && e.TenantId == TenantId)
            .Include(e => e.Lines).ThenInclude(l => l.Account)
            .OrderByDescending(e => e.EntryDate).ThenByDescending(e => e.CreatedAt)
            .Select(e => new
            {
                e.Id, e.EntryNumber, e.EntryDate, e.Description, e.Status,
                debit = e.Lines.Sum(l => l.Debit),
                credit = e.Lines.Sum(l => l.Credit),
                lines = e.Lines.Select(l => new { l.Id, l.AccountId, accountCode = l.Account!.Code, accountName = l.Account.Name, l.Debit, l.Credit, l.Memo })
            })
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("journals")]
    public async Task<IActionResult> CreateJournal(Guid schoolId, [FromBody] SaveJournalEntryRequest req, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        if (string.IsNullOrWhiteSpace(req.Description)) return BadRequest(new { error = "Description is required." });
        if (req.Lines.Count < 2) return BadRequest(new { error = "A journal entry requires at least two lines." });

        var debit = req.Lines.Sum(l => l.Debit);
        var credit = req.Lines.Sum(l => l.Credit);
        if (debit <= 0 || credit <= 0 || debit != credit)
            return BadRequest(new { error = "Journal debits must equal credits." });

        var accountIds = req.Lines.Select(l => l.AccountId).Distinct().ToList();
        var validAccounts = await db.ChartOfAccounts.CountAsync(a =>
            a.SchoolId == schoolId && a.TenantId == TenantId && a.IsActive && accountIds.Contains(a.Id), ct);
        if (validAccounts != accountIds.Count) return BadRequest(new { error = "One or more accounts are invalid." });
        if (req.Lines.Any(l => l.Debit < 0 || l.Credit < 0 || (l.Debit > 0 && l.Credit > 0)))
            return BadRequest(new { error = "Each journal line must contain a debit or credit, but not both." });

        var entry = new AccountingJournalEntry
        {
            TenantId = TenantId, SchoolId = schoolId,
            EntryNumber = $"JE-{DateTime.UtcNow:yyyyMMddHHmmss}-{Guid.NewGuid():N}"[..24],
            EntryDate = req.EntryDate, Description = req.Description.Trim(),
            Status = "Posted", CreatedBy = Actor
        };
        foreach (var line in req.Lines)
        {
            entry.Lines.Add(new AccountingJournalLine
            {
                TenantId = TenantId, AccountId = line.AccountId,
                Debit = line.Debit, Credit = line.Credit, Memo = line.Memo
            });
        }
        db.AccountingJournalEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        await audit.LogAsync(TenantId, Actor, "JournalPosted", "AccountingJournalEntry", entry.Id.ToString(),
            newValues: new { entry.EntryNumber, debit, credit });
        return Ok(new { entry.Id, entry.EntryNumber, entry.Status, debit, credit });
    }

    [HttpGet("trial-balance")]
    public async Task<IActionResult> TrialBalance(Guid schoolId, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        if (!await SchoolBelongsToTenant(schoolId, ct)) return NotFound();
        var rows = await db.AccountingJournalLines
            .Where(l => l.TenantId == TenantId && l.JournalEntry!.SchoolId == schoolId
                && l.JournalEntry.Status == "Posted")
            .GroupBy(l => new { l.AccountId, l.Account!.Code, l.Account.Name, l.Account.AccountType })
            .Select(g => new
            {
                g.Key.AccountId,
                g.Key.Code,
                g.Key.Name,
                g.Key.AccountType,
                debit = g.Sum(l => l.Debit),
                credit = g.Sum(l => l.Credit)
            })
            .ToListAsync(ct);
        return Ok(rows.Select(r => new
        {
            r.AccountId, r.Code, r.Name, r.AccountType,
            debitBalance = r.AccountType is "Asset" or "Expense" ? r.debit - r.credit : 0m,
            creditBalance = r.AccountType is "Liability" or "Equity" or "Income" ? r.credit - r.debit : 0m
        }));
    }
}
