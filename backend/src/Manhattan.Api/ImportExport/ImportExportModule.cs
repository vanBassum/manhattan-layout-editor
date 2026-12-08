namespace Manhattan.Api.ImportExport;

/// <summary>Where WP-IO (imports and exports) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class ImportExportModule
{
    public static IServiceCollection AddManhattanImportExport(this IServiceCollection services) => services;

    public static IEndpointRouteBuilder MapImportExport(this IEndpointRouteBuilder endpoints) => endpoints;
}
