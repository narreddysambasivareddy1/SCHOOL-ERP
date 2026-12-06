using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SchoolERP.Infrastructure.Data;

#nullable disable

namespace SchoolERP.Infrastructure.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261206090000_AddCampusScopedUserRoles")]
public partial class AddCampusScopedUserRoles : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<Guid>(
            name: "CampusId",
            table: "UserRoles",
            type: "uuid",
            nullable: true);

        migrationBuilder.AddCheckConstraint(
            name: "CK_UserRoles_CampusRequiresSchool",
            table: "UserRoles",
            sql: "\"CampusId\" IS NULL OR \"SchoolId\" IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_UserRoles_CampusId",
            table: "UserRoles",
            column: "CampusId");

        migrationBuilder.AddForeignKey(
            name: "FK_UserRoles_Campuses_CampusId",
            table: "UserRoles",
            column: "CampusId",
            principalTable: "Campuses",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(name: "FK_UserRoles_Campuses_CampusId", table: "UserRoles");
        migrationBuilder.DropIndex(name: "IX_UserRoles_CampusId", table: "UserRoles");
        migrationBuilder.DropCheckConstraint(name: "CK_UserRoles_CampusRequiresSchool", table: "UserRoles");
        migrationBuilder.DropColumn(name: "CampusId", table: "UserRoles");
    }
}
