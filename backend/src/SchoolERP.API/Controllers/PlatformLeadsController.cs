using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SchoolERP.Infrastructure.Services;

namespace SchoolERP.API.Controllers;

public record LeadNoteRequest(string Note, string? Action);

/// <summary>Sales leads for the software owner. Platform administrators only; school staff tokens are rejected.</summary>
[ApiController]
[Route("api/platform/leads")]
[Authorize(Policy = "PlatformAdmin")]
public class PlatformLeadsController(LeadService leads) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? status, [FromQuery] string? search, [FromQuery] bool dueOnly = false, CancellationToken ct = default) =>
        Ok(await leads.ListAsync(status, search, dueOnly, ct));

    [HttpGet("stats")]
    public async Task<IActionResult> Stats(CancellationToken ct) => Ok(await leads.StatsAsync(ct));

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var item = await leads.GetAsync(id, ct);
        return item is null ? NotFound(new { error = "Lead not found." }) : Ok(item);
    }

    [HttpPost]
    public Task<IActionResult> Create([FromBody] CreateLeadRequest body, CancellationToken ct) =>
        Run(async () => await leads.CreateAsync(body, Actor(), ct));

    [HttpPut("{id:guid}")]
    public Task<IActionResult> Update(Guid id, [FromBody] UpdateLeadRequest body, CancellationToken ct) =>
        Run(async () => await leads.UpdateAsync(id, body, Actor(), ct));

    [HttpPost("{id:guid}/notes")]
    public Task<IActionResult> AddNote(Guid id, [FromBody] LeadNoteRequest body, CancellationToken ct) =>
        Run(async () => { await leads.AddNoteAsync(id, body.Note, body.Action, Actor(), ct); return new { ok = true }; });

    private async Task<IActionResult> Run(Func<Task<object>> action)
    {
        try { return Ok(await action()); }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
    }

    private string Actor() => User.FindFirstValue(JwtRegisteredClaimNames.Email) ?? "platform";
}
