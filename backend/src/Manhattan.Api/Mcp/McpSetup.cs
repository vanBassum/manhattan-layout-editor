using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using Manhattan.Api.Access;
using Manhattan.Api.Security;
using Manhattan.Application.Projects;
using Manhattan.Domain;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Manhattan.Api.Mcp;

/// <summary>The MCP server on /api/mcp: how an AI assistant makes and changes designs.</summary>
internal static class McpSetup
{
    public const string Path = "/api/mcp";

    /// <summary>Sent to every client that connects. Some leave it out, so the tools say what they need themselves as well.</summary>
    private const string Instructions =
        """
        Manhattan Layout Editor: design circuits and the Manhattan-style boards they are built on. A board is copper cut into
        islands, one per net. Parts lie on top without holes; each lead is bent to the island of its net.

        How to work:
        1. list_projects or create_project. Read the design with get_schematic and get_board; look at it with screenshot.
        2. Change it with edit_design: any number of edits in one call, made together or not at all, and undone together.
        3. Every change names the version it is based on. When it is refused because the design changed, read it again first.
        4. Every answer lists the problems that are left. Look at a screenshot before you call something finished.

        The schematic decides what is connected. Draw it first, then use the edit update_board to take the connections over,
        then lay out the islands, and then place the parts with their leads on them.

        To measure a circuit, put supplies, trimmer positions and models on it with edit_design, and then use a tool that
        starts with measure_. get_bench says what is still missing. To see a measurement as the user sees it, use plot;
        screenshot with at shows one point of it in the schematic.

        Coordinates: x to the right, y down, rotation clockwise. The schematic is in grid steps of 0.1 inch, whole numbers.
        The board is in mm.
        """;

    public static IServiceCollection AddMcp(this IServiceCollection services)
    {
        var json = new JsonSerializerOptions(McpJsonUtilities.DefaultOptions)
        {
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
            // The answers go to a model and not into a web page: no need to write Ω as \u03A9.
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        };
        Json.Configure(json);

        services.AddMcpServer(options =>
            {
                options.ServerInfo = new() { Name = "manhattan", Title = "Manhattan Layout Editor", Version = Revision.Current };
                options.ServerInstructions = Instructions;
            })
            .WithHttpTransport(options => options.Stateless = true)
            .WithTools<ProjectTools>(json)
            .WithTools<DesignTools>(json)
            .WithTools<SimulationTools>(json)
            .WithRequestFilters(filters => filters.AddCallToolFilter(next => async (request, cancellationToken) =>
            {
                try
                {
                    return await next(request, cancellationToken);
                }
                catch (Exception problem) when (Explain(problem) is { } explanation)
                {
                    return new CallToolResult { IsError = true, Content = [new TextContentBlock { Text = explanation }] };
                }
            }));
        services.PostConfigure<McpServerOptions>(options =>
        {
            foreach (var tool in options.ToolCollection ?? [])
            {
                tool.ProtocolTool.InputSchema = ToolSchema.WithShortEdits(
                    ToolSchema.WriteOut(tool.ProtocolTool.InputSchema), SimulationTools.Temporary);
                if (tool.ProtocolTool.Name != SimulationTools.MeasureSweepTool)
                {
                    tool.ProtocolTool.InputSchema = ToolSchema.WithShortSweeps(tool.ProtocolTool.InputSchema);
                }
            }
        });
        return services;
    }

    public static void MapDesignMcp(this IEndpointRouteBuilder endpoints) =>
        endpoints.MapMcp(Path)
            .RequireAuthorization(AiTokenHandler.Policy).WithMetadata(new IgnoresCookies()).ExcludeFromDescription();

    /// <summary>What the assistant can do something about. Anything else is our fault, and only goes to the log.</summary>
    private static string? Explain(Exception problem) => problem switch
    {
        DomainException or NotFoundException or VersionConflictException => problem.Message,
        _ => InputProblem.Explain(problem) is { } explanation ? $"{explanation} Nothing was changed." : null,
    };
}
