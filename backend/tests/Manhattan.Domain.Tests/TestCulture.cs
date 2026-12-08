using System.Globalization;
using System.Runtime.CompilerServices;

namespace Manhattan.Domain.Tests;

/// <summary>
/// MANHATTAN_TEST_CULTURE runs the whole suite under another culture (ci.sh: nl-NL and tr-TR), so code
/// that depends on the culture fails here and not in production (main plan §11.2 #4).
/// </summary>
static class TestCulture
{
    public static string? Requested => Environment.GetEnvironmentVariable("MANHATTAN_TEST_CULTURE") is { Length: > 0 } name ? name : null;

    [ModuleInitializer]
    internal static void Apply()
    {
        if (Requested is not { } name) return;
        var culture = CultureInfo.GetCultureInfo(name);
        CultureInfo.DefaultThreadCurrentCulture = culture;
        CultureInfo.DefaultThreadCurrentUICulture = culture;
        CultureInfo.CurrentCulture = culture;
        CultureInfo.CurrentUICulture = culture;
    }
}

public class TestCultureTests
{
    [Fact]
    public void The_requested_culture_is_the_current_one()
    {
        Assert.Equal(TestCulture.Requested ?? CultureInfo.CurrentCulture.Name, CultureInfo.CurrentCulture.Name);
    }
}
