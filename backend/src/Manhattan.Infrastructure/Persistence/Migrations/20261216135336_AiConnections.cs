using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Manhattan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AiConnections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ai_clients",
                columns: table => new
                {
                    id = table.Column<string>(type: "text", nullable: false),
                    name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    redirect_uris = table.Column<string[]>(type: "text[]", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ai_clients", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "ai_connections",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    token_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    account_id = table.Column<Guid>(type: "uuid", nullable: false),
                    client_id = table.Column<string>(type: "text", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    expires_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    last_used_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ai_connections", x => x.id);
                    table.ForeignKey(
                        name: "FK_ai_connections_accounts_account_id",
                        column: x => x.account_id,
                        principalTable: "accounts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ai_connections_ai_clients_client_id",
                        column: x => x.client_id,
                        principalTable: "ai_clients",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ai_permissions",
                columns: table => new
                {
                    code_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                    client_id = table.Column<string>(type: "text", nullable: false),
                    account_id = table.Column<Guid>(type: "uuid", nullable: false),
                    redirect_uri = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    challenge = table.Column<string>(type: "text", nullable: false),
                    expires_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ai_permissions", x => x.code_hash);
                    table.ForeignKey(
                        name: "FK_ai_permissions_accounts_account_id",
                        column: x => x.account_id,
                        principalTable: "accounts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ai_permissions_ai_clients_client_id",
                        column: x => x.client_id,
                        principalTable: "ai_clients",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ai_connections_account_id",
                table: "ai_connections",
                column: "account_id");

            migrationBuilder.CreateIndex(
                name: "IX_ai_connections_client_id",
                table: "ai_connections",
                column: "client_id");

            migrationBuilder.CreateIndex(
                name: "IX_ai_connections_token_hash",
                table: "ai_connections",
                column: "token_hash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ai_permissions_account_id",
                table: "ai_permissions",
                column: "account_id");

            migrationBuilder.CreateIndex(
                name: "IX_ai_permissions_client_id",
                table: "ai_permissions",
                column: "client_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ai_connections");

            migrationBuilder.DropTable(
                name: "ai_permissions");

            migrationBuilder.DropTable(
                name: "ai_clients");
        }
    }
}
