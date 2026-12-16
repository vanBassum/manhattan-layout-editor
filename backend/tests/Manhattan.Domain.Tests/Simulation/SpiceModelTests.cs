using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class SpiceModelTests
{
    private static SpiceModel Parse(string text) => SpiceModel.Parse(text, "Test");

    [Fact]
    public void Reads_a_model_as_it_is_in_a_library()
    {
        var model = Parse("""
            * From the datasheet
            .model BD140 PNP(IS=120f BF = 113, VAF=140 ; the rest
            + CJE=220p RC=10m Vceo=80 mfg=Philips)
            """);

        Assert.Equal(("BD140", ModelKind.Pnp), (model.Name, model.Kind));
        Assert.Equal(
            [new("BF", 113), new("CJE", 220e-12), new("IS", 120e-15), new("RC", 0.01), new("VAF", 140)], model.Parameters);
        Assert.Equal(["VCEO", "MFG"], model.Unused);
    }

    [Theory]
    [InlineData("2.39E-14", 2.39e-14)]
    [InlineData("1Meg", 1e6)]
    [InlineData("1M", 1e-3)]
    [InlineData("5u", 5e-6)]
    [InlineData("10F", 10e-15)]
    [InlineData(".7V", 0.7)]
    public void Reads_numbers_as_SPICE_does(string text, double value) =>
        Assert.Equal(value, Parse($".model X D IS={text}").Parameters["IS"]);

    [Theory]
    [InlineData(".control\nshell rm -rf /\n.endc", "Only one .model")]
    [InlineData(".model X NPN(IS=1f)\n.control\nshell ls\n.endc", "Only one .model")]
    [InlineData(".model X NPN(IS=1f) shell ls", "no parameter")]
    [InlineData(".model X NPN(IS={shell})", "no number")]
    [InlineData(".control", "A model looks like")]
    [InlineData(".subckt X 1 2 3", "A model looks like")]
    [InlineData(".model X NMOS(KP=1)", "NMOS")]
    [InlineData(".model X NPN(LEVEL=4 IS=1f)", "level 4")]
    [InlineData(".model X NPN(IS=1f IS=2f)", "IS twice")]
    [InlineData(".model X NPN(Vceo=80)", "no parameters")]
    [InlineData(".model X D(Ron=0.1 Vfwd=0.6)", "idealised")]
    public void Refuses_everything_else(string text, string reason) =>
        Assert.Contains(reason, Assert.Throws<DomainException>(() => Parse(text)).Message, StringComparison.Ordinal);
}
