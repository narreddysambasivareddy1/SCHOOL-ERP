using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SchoolERP.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddEnrollmentCampus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CampusId",
                table: "StudentEnrollments",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_StudentEnrollments_CampusId",
                table: "StudentEnrollments",
                column: "CampusId");

            migrationBuilder.AddForeignKey(
                name: "FK_StudentEnrollments_Campuses_CampusId",
                table: "StudentEnrollments",
                column: "CampusId",
                principalTable: "Campuses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_StudentEnrollments_Campuses_CampusId",
                table: "StudentEnrollments");

            migrationBuilder.DropIndex(
                name: "IX_StudentEnrollments_CampusId",
                table: "StudentEnrollments");

            migrationBuilder.DropColumn(
                name: "CampusId",
                table: "StudentEnrollments");
        }
    }
}
