using Microsoft.EntityFrameworkCore;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Services;

namespace SchoolERP.Infrastructure.Data;

public static partial class DbSeeder
{
    // Sample finance: fee schedule per class, receipts for sample students, three payroll runs and balanced journals.
    // Receipt numbers follow the FeesController format: RCT-yyyyMMddHHmmss-{first 8 of student id}-{4 hex}.
    private static async Task SeedSampleFinanceAsync(AppDbContext db, SampleContext ctx)
    {
        var tenantId = ctx.TenantId; var schoolId = ctx.SchoolId; var by = ctx.CreatedBy;
        var hi = ctx.Today < ctx.YearEnd ? ctx.Today : ctx.YearEnd;
        if (hi < ctx.YearStart) hi = ctx.YearStart;
        DateOnly Clamp(DateOnly d) => d < ctx.YearStart ? ctx.YearStart : d > hi ? hi : d;
        DateTime At(DateOnly d, int hour, int minute) => new(d.Year, d.Month, d.Day, hour, minute, 0, DateTimeKind.Utc);

        // ---- 1. Fee categories ----
        var categories = await db.FeeCategories.Where(c => c.SchoolId == schoolId && c.TenantId == tenantId).ToListAsync();
        FeeCategory Category(string name)
        {
            var c = categories.FirstOrDefault(x => string.Equals(x.Name, name, StringComparison.OrdinalIgnoreCase));
            if (c is null)
            {
                c = new FeeCategory { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = name, CreatedBy = by };
                db.FeeCategories.Add(c);
                categories.Add(c);
            }
            return c;
        }
        var tuition = Category("Tuition Fee");
        Category("Transport Fee"); // optional per student, so it is not part of the class schedule
        var exam = Category("Examination Fee");
        var activity = Category("Activity Fee");
        var admission = Category("Admission Fee");
        var library = Category("Library Fee");
        await db.SaveChangesAsync();

        // ---- 2. Fee structures (skip class + category + year combinations that exist) ----
        var existingFees = await db.FeeStructures
            .Where(f => f.SchoolId == schoolId && f.TenantId == tenantId && f.AcademicYearId == ctx.AcademicYearId)
            .ToListAsync();
        var have = existingFees.Select(f => (f.ClassId, f.FeeCategoryId)).ToHashSet();
        var classTotals = existingFees.GroupBy(f => f.ClassId).ToDictionary(g => g.Key, g => g.Sum(f => f.Amount));
        void AddFee(Guid classId, FeeCategory cat, decimal amount)
        {
            if (amount <= 0 || have.Contains((classId, cat.Id))) return;
            have.Add((classId, cat.Id));
            db.FeeStructures.Add(new FeeStructure
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, AcademicYearId = ctx.AcademicYearId,
                ClassId = classId, FeeCategoryId = cat.Id, Amount = amount, CreatedBy = by
            });
            classTotals[classId] = classTotals.GetValueOrDefault(classId) + amount;
        }
        foreach (var cls in ctx.Classes)
        {
            var idx = cls.SortOrder + 2; // 0 (Nursery) .. 12 (Grade 10)
            AddFee(cls.Id, tuition, 18_000m + idx * 2_000m);
            AddFee(cls.Id, exam, 1_500m + idx * 250m);
            AddFee(cls.Id, activity, 1_000m + idx * 200m);
            if (cls.SortOrder is -2 or -1 or 1) AddFee(cls.Id, admission, 5_000m);
            if (cls.SortOrder >= 3) AddFee(cls.Id, library, 1_000m + (cls.SortOrder - 3) * 100m);
        }
        await db.SaveChangesAsync();

        // ---- 3. Payments ----
        var rng = ctx.NewRng(30);
        var methods = new (string Name, int Weight)[] { ("Cash", 25), ("UPI", 35), ("Card", 15), ("Cheque", 10), ("Bank transfer", 15) };
        string PickMethod()
        {
            var r = rng.Next(100); var acc = 0;
            foreach (var (n, w) in methods) { acc += w; if (r < acc) return n; }
            return "Cash";
        }
        var span = Math.Max(20, (hi.DayNumber - ctx.YearStart.DayNumber) / 3);
        var receiptSeq = 0;
        var successful = new List<(DateOnly Date, decimal Amount, string Method)>();
        var noPay = new List<(SampleStudent Student, decimal Total)>();

        foreach (var st in ctx.Students)
        {
            var total = classTotals.GetValueOrDefault(st.ClassId);
            if (total <= 0) continue;
            var roll = rng.NextDouble();
            decimal[] fractions; var isFull = false;
            if (roll < 0.55)
            {
                isFull = true;
                var o = rng.Next(100);
                fractions = o < 20 ? new[] { 1m } : o < 50 ? new[] { 0.5m, 0.5m } : new[] { 0.4m, 0.3m, 0.3m };
            }
            else if (roll < 0.80)
            {
                var options = new[] { new[] { 0.4m, 0.3m }, new[] { 0.5m }, new[] { 0.4m, 0.35m }, new[] { 0.6m } };
                fractions = options[rng.Next(options.Length)];
            }
            else if (roll < 0.92) fractions = new[] { 0.4m };
            else { noPay.Add((st, total)); continue; }

            decimal paidSoFar = 0m;
            var prev = ctx.YearStart;
            for (var k = 0; k < fractions.Length; k++)
            {
                var last = k == fractions.Length - 1;
                var amount = isFull && last ? total - paidSoFar : Math.Round(total * fractions[k] / 10m, 0) * 10m;
                if (amount <= 0 || paidSoFar + amount > total) break;
                var date = Clamp(ctx.YearStart.AddDays(k * span + rng.Next(3, 26)));
                if (last && rng.NextDouble() < 0.35)
                    date = Clamp(ctx.Today.AddDays(-rng.Next(0, Math.Max(1, Math.Min(ctx.Today.Day, 16)))));
                if (date < prev) date = prev;
                prev = date;
                var paidAt = At(date, rng.Next(9, 17), rng.Next(0, 60));
                var method = PickMethod();
                receiptSeq++;
                db.Payments.Add(new Payment
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, StudentId = st.StudentId, AcademicYearId = ctx.AcademicYearId,
                    Amount = amount, Status = PaymentStatus.Successful, Method = method,
                    ReceiptNumber = $"RCT-{paidAt:yyyyMMddHHmmss}-{st.StudentId.ToString()[..8]}-{receiptSeq:X4}",
                    PaidAt = paidAt, CreatedAt = paidAt, CreatedBy = by
                });
                paidSoFar += amount;
                successful.Add((date, amount, method));
            }
        }

        // A few failed and pending online attempts (they never count towards what is paid).
        for (var i = 0; i < Math.Min(7, noPay.Count); i++)
        {
            var (st, total) = noPay[i];
            var failed = i < 4;
            db.Payments.Add(new Payment
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, StudentId = st.StudentId, AcademicYearId = ctx.AcademicYearId,
                Amount = Math.Round(total * 0.4m / 10m, 0) * 10m, Status = failed ? PaymentStatus.Failed : PaymentStatus.Pending,
                Method = i % 2 == 0 ? "UPI" : "Card", GatewayOrderId = $"order_smp_{i + 1:D4}",
                PaidAt = null, ReceiptNumber = null, CreatedAt = At(Clamp(ctx.Today.AddDays(-(i + 1) * 3)), 11, 15), CreatedBy = by
            });
        }
        await db.SaveChangesAsync();

        // ---- 4. Payroll for the last 3 completed months ----
        var currentMonth = new DateOnly(ctx.Today.Year, ctx.Today.Month, 1);
        var staff = ctx.Employees.Where(e => e.BasicSalary > 0 && e.Status == EmployeeStatus.Active).ToList();
        var existingRuns = await db.PayrollRuns.Where(r => r.SchoolId == schoolId && r.TenantId == tenantId)
            .Select(r => new { r.PeriodYear, r.PeriodMonth }).ToListAsync();
        var newRuns = new List<(PayrollRun Run, DateOnly MonthStart)>();
        if (staff.Count > 0)
        {
            for (var i = 3; i >= 1; i--)
            {
                var m = currentMonth.AddMonths(-i);
                if (m.AddMonths(1).AddDays(-1) < ctx.YearStart) continue;
                if (existingRuns.Any(r => r.PeriodYear == m.Year && r.PeriodMonth == m.Month)) continue;
                var run = new PayrollRun
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, PeriodYear = m.Year, PeriodMonth = m.Month,
                    PeriodLabel = m.ToString("MMMM yyyy"), Status = "Finalized", FinalizedAt = At(m.AddDays(27), 10, 0), CreatedBy = by
                };
                foreach (var emp in staff)
                {
                    var c = PayrollCalculator.Compute(emp.BasicSalary);
                    run.Payslips.Add(new Payslip
                    {
                        Id = Guid.NewGuid(), TenantId = tenantId, EmployeeId = emp.Id,
                        Basic = c.Basic, Hra = c.Hra, Allowance = c.Allowance, Gross = c.Gross,
                        Pf = c.Pf, Esi = c.Esi, ProfessionalTax = c.ProfessionalTax, Tds = c.Tds, Net = c.Net, CreatedBy = by
                    });
                }
                run.EmployeeCount = run.Payslips.Count;
                run.GrossTotal = run.Payslips.Sum(p => p.Gross);
                run.PfTotal = run.Payslips.Sum(p => p.Pf);
                run.EsiTotal = run.Payslips.Sum(p => p.Esi);
                run.TdsTotal = run.Payslips.Sum(p => p.Tds);
                run.NetTotal = run.Payslips.Sum(p => p.Net);
                db.PayrollRuns.Add(run);
                newRuns.Add((run, m));
            }
            await db.SaveChangesAsync();
        }

        // ---- 5. Accounting ----
        var accounts = await db.ChartOfAccounts.Where(a => a.SchoolId == schoolId && a.TenantId == tenantId).ToListAsync();
        Guid Account(string code, string name, string type)
        {
            var a = accounts.FirstOrDefault(x => string.Equals(x.Code, code, StringComparison.OrdinalIgnoreCase));
            if (a is null)
            {
                a = new ChartOfAccount { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Code = code, Name = name, AccountType = type, IsActive = true, CreatedBy = by };
                db.ChartOfAccounts.Add(a);
                accounts.Add(a);
            }
            return a.Id;
        }
        var cash = Account("1010", "Cash in Hand", "Asset");
        var bank = Account("1020", "School Bank Account", "Asset");
        var statutory = Account("2010", "Statutory Dues Payable", "Liability");
        Account("3010", "General Fund", "Equity");
        var tuitionIncome = Account("4010", "Tuition Fee Income", "Income");
        var otherIncome = Account("4020", "Other Fee Income", "Income");
        var salaries = Account("5010", "Salaries and Wages", "Expense");
        var electricity = Account("5020", "Electricity", "Expense");
        var waterNet = Account("5030", "Water and Internet", "Expense");
        var repairs = Account("5040", "Repairs and Maintenance", "Expense");
        var stationery = Account("5050", "Stationery and Printing", "Expense");
        var fuel = Account("5060", "Transport Fuel", "Expense");

        if (!await db.CashBankAccounts.AnyAsync(a => a.SchoolId == schoolId && a.TenantId == tenantId && a.Name == "Cash in Hand"))
            db.CashBankAccounts.Add(new CashBankAccount { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = "Cash in Hand", AccountType = "Cash", OpeningBalance = 50_000m, IsActive = true, CreatedBy = by });
        if (!await db.CashBankAccounts.AnyAsync(a => a.SchoolId == schoolId && a.TenantId == tenantId && a.Name == "School Bank Account"))
            db.CashBankAccounts.Add(new CashBankAccount { Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, Name = "School Bank Account", AccountType = "Bank", AccountNumber = "XXXXXX4821", OpeningBalance = 2_500_000m, IsActive = true, CreatedBy = by });
        await db.SaveChangesAsync();

        var jrng = ctx.NewRng(31);
        var entrySeq = 0;
        void Post(DateOnly date, string description, Guid? runId, params (Guid Account, decimal Debit, decimal Credit, string Memo)[] lines)
        {
            var used = lines.Where(l => l.Debit > 0 || l.Credit > 0).ToList();
            if (used.Count < 2 || used.Sum(l => l.Debit) != used.Sum(l => l.Credit)) return; // keep every entry balanced
            entrySeq++;
            var entry = new AccountingJournalEntry
            {
                Id = Guid.NewGuid(), TenantId = tenantId, SchoolId = schoolId, EntryNumber = $"JE-SMP-{entrySeq:D4}",
                EntryDate = Clamp(date), Description = description, Status = "Posted", SourcePayrollRunId = runId, CreatedBy = by
            };
            foreach (var l in used)
                entry.Lines.Add(new AccountingJournalLine
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, AccountId = l.Account, Debit = l.Debit, Credit = l.Credit, Memo = l.Memo, CreatedBy = by
                });
            db.AccountingJournalEntries.Add(entry);
        }

        // Weekly fee receipts over the last three months
        var windowStart = currentMonth.AddMonths(-3);
        for (var ws = windowStart; ws <= hi; ws = ws.AddDays(7))
        {
            var we = ws.AddDays(6);
            var week = successful.Where(p => p.Date >= ws && p.Date <= we).ToList();
            if (week.Count == 0) continue;
            var cashTotal = week.Where(p => p.Method == "Cash").Sum(p => p.Amount);
            var bankTotal = week.Where(p => p.Method != "Cash").Sum(p => p.Amount);
            var all = cashTotal + bankTotal;
            var tuitionPart = Math.Round(all * 0.75m / 10m, 0) * 10m;
            Post(we < hi ? we : hi, $"Fee collection for week ending {(we < hi ? we : hi):dd MMM yyyy} ({week.Count} receipts)", null,
                (cash, cashTotal, 0m, "Cash receipts"), (bank, bankTotal, 0m, "UPI, card, cheque and transfer receipts"),
                (tuitionIncome, 0m, tuitionPart, "Tuition fee"), (otherIncome, 0m, all - tuitionPart, "Exam, activity and other fees"));
        }

        // Salary journals for the payroll runs created above
        foreach (var (run, m) in newRuns)
        {
            var date = m.AddMonths(1).AddDays(-1);
            Post(date, $"Salary for {run.PeriodLabel}", run.Id,
                (salaries, run.GrossTotal, 0m, "Gross salaries"),
                (bank, 0m, run.NetTotal, "Net salaries paid by bank transfer"),
                (statutory, 0m, run.GrossTotal - run.NetTotal, "PF, ESI, professional tax and TDS withheld"));
        }

        // Monthly running expenses
        decimal Amt(int low, int high) => Math.Round((decimal)(low + jrng.NextDouble() * (high - low)) / 100m, 0) * 100m;
        for (var i = 3; i >= 1; i--)
        {
            var m = currentMonth.AddMonths(-i);
            var label = m.ToString("MMMM yyyy");
            var e = Amt(38_000, 52_000); Post(m.AddDays(jrng.Next(4, 12)), $"Electricity bill - {label}", null, (electricity, e, 0m, "Electricity"), (bank, 0m, e, "Paid from bank"));
            var w = Amt(9_000, 14_000); Post(m.AddDays(jrng.Next(8, 16)), $"Water and internet charges - {label}", null, (waterNet, w, 0m, "Water and internet"), (bank, 0m, w, "Paid from bank"));
            var r = Amt(12_000, 35_000); Post(m.AddDays(jrng.Next(10, 22)), $"Building and classroom maintenance - {label}", null, (repairs, r, 0m, "Repairs"), (bank, 0m, r, "Paid from bank"));
            var s = Amt(6_000, 18_000); Post(m.AddDays(jrng.Next(12, 24)), $"Stationery and printing - {label}", null, (stationery, s, 0m, "Stationery"), (cash, 0m, s, "Paid in cash"));
            var f = Amt(25_000, 42_000); Post(m.AddDays(jrng.Next(1, 6)), $"School bus fuel - {label}", null, (fuel, f, 0m, "Diesel"), (bank, 0m, f, "Paid by fuel card"));
        }
        await db.SaveChangesAsync();
    }
}
