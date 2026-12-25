using System;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SchoolERP.Infrastructure.Data;

#nullable disable

namespace SchoolERP.Infrastructure.Migrations
{
    /// <summary>
    /// One mark row per student, subject and examination. Older duplicate rows (the newest is kept)
    /// are marked deleted first so the index can be created; nothing is physically removed.
    /// </summary>
    [DbContext(typeof(AppDbContext))]
    [Migration("20261225180000_AddMarkEntryUniqueIndex")]
    public partial class AddMarkEntryUniqueIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
UPDATE ""MarkEntries"" SET ""IsDeleted"" = true
WHERE ""Id"" IN (
    SELECT ""Id"" FROM (
        SELECT ""Id"", ROW_NUMBER() OVER (
            PARTITION BY ""TenantId"", ""ExaminationId"", ""StudentId"", ""SubjectId""
            ORDER BY ""UpdatedAt"" DESC, ""Id"") AS rn
        FROM ""MarkEntries"" WHERE ""IsDeleted"" = false) ranked
    WHERE ranked.rn > 1);");

            migrationBuilder.CreateIndex(
                name: "IX_MarkEntries_TenantId_ExaminationId_StudentId_SubjectId",
                table: "MarkEntries",
                columns: new[] { "TenantId", "ExaminationId", "StudentId", "SubjectId" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_MarkEntries_TenantId_ExaminationId_StudentId_SubjectId",
                table: "MarkEntries");
        }
    }
}
