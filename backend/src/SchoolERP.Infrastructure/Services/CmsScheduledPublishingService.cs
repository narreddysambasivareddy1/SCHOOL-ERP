using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.Infrastructure.Services;

public sealed class CmsScheduledPublishingService(
    IServiceScopeFactory scopeFactory,
    ILogger<CmsScheduledPublishingService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var now = DateTime.UtcNow;
                var pages = await db.CmsPages
                    .Where(p => p.Status == "Scheduled"
                        && p.ScheduledAt != null
                        && p.ScheduledAt <= now
                        && !p.IsDeleted)
                    .ToListAsync(stoppingToken);

                foreach (var page in pages)
                {
                    page.Status = "Published";
                    page.PublishedAt = now;
                    page.ScheduledAt = null;
                    page.PublishedBy = "scheduled-publisher";
                }
                if (pages.Count > 0)
                    await db.SaveChangesAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Scheduled CMS publishing failed.");
            }

            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        }
    }
}
