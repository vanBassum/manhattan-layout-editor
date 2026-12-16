using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Manhattan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProjectVersions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "current_version",
                table: "projects",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "deleted_at",
                table: "projects",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "last_version",
                table: "projects",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.CreateTable(
                name: "project_versions",
                columns: table => new
                {
                    project_id = table.Column<Guid>(type: "uuid", nullable: false),
                    number = table.Column<int>(type: "integer", nullable: false),
                    parent = table.Column<int>(type: "integer", nullable: true),
                    design = table.Column<string>(type: "jsonb", nullable: false),
                    summary = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_project_versions", x => new { x.project_id, x.number });
                    table.ForeignKey(
                        name: "FK_project_versions_projects_project_id",
                        column: x => x.project_id,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            // A project was only a name until now: it starts with an empty design.
            migrationBuilder.Sql(
                """
                INSERT INTO project_versions (project_id, number, parent, design, summary, created_at)
                SELECT id, 1, NULL,
                    '{"format":1,"library":[],"parts":[],"wires":[],"labels":[],"isolation":0.4,"islands":[]}'::jsonb,
                    'Empty design', created_at
                FROM projects;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "project_versions");

            migrationBuilder.DropColumn(
                name: "current_version",
                table: "projects");

            migrationBuilder.DropColumn(
                name: "deleted_at",
                table: "projects");

            migrationBuilder.DropColumn(
                name: "last_version",
                table: "projects");
        }
    }
}
