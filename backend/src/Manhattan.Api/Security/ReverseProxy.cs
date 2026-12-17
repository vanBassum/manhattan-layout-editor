using Microsoft.AspNetCore.HttpOverrides;

namespace Manhattan.Api.Security;

internal static class ReverseProxy
{
    /// <summary>
    /// Takes the address and the scheme of the caller from the proxy in front. Only from a proxy in
    /// ReverseProxy:KnownNetworks: anybody can send such a header. Without any the headers are not read at all, as no known
    /// proxies means to the framework that everybody is one.
    /// </summary>
    public static IServiceCollection AddReverseProxy(this IServiceCollection services, IConfiguration configuration) =>
        services.Configure<ForwardedHeadersOptions>(options =>
        {
            var networks = configuration.GetSection("ReverseProxy:KnownNetworks").Get<string[]>() ?? [];
            options.ForwardedHeaders = networks.Length > 0
                ? ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
                : ForwardedHeaders.None;
            options.KnownProxies.Clear();
            options.KnownIPNetworks.Clear();
            foreach (var network in networks)
            {
                options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
            }
        });
}
