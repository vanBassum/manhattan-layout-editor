using Microsoft.AspNetCore.HttpOverrides;

namespace Manhattan.Api.Security;

internal static class ReverseProxy
{
    /// <summary>
    /// Takes the address and the scheme of the caller from the proxy in front. Only from a proxy in
    /// ReverseProxy:KnownNetworks: anybody can send such a header.
    /// </summary>
    public static IServiceCollection AddReverseProxy(this IServiceCollection services, IConfiguration configuration) =>
        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.KnownProxies.Clear();
            options.KnownIPNetworks.Clear();
            foreach (var network in configuration.GetSection("ReverseProxy:KnownNetworks").Get<string[]>() ?? [])
            {
                options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
            }
        });
}
