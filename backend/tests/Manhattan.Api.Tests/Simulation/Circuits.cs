using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Api.Tests.Simulation;

internal static class Circuits
{
    /// <summary>Parts as "R1 resistor 10k IN OUT": with a net for every pin in order.</summary>
    public static Design Of(params string[] parts) => parts.Aggregate(Design.Empty, (design, line) =>
    {
        var words = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return design.AddPart(new(words[0], words[1])
        {
            Value = words[2],
            Nets = words.Skip(3).Index().ToDictionary(net => $"{net.Index + 1}", net => net.Item),
        });
    });

    public static Design WithModel(this Design design, string value, string text) =>
        design.SetModel(value, SpiceModel.Parse(text, "Test"));

    /// <summary>A Sziklai output stage that the old editor simulated as well, at 27 °C.</summary>
    public static readonly Design OutputStage = Of(
        "R1 resistor 12k V+ B1", "R11 resistor 12k B2 V-", "C1 capacitor 2.2uF VIN B1", "R6 resistor 10k B1 BB",
        "RV1 trimmer 10k BB B2 B2", "Q3 npn-cbe BC546 B1 BB B2",
        "R2 resistor 22 B1 Q1B", "Q1 npn-cbe BC546 Q1C Q1B Q1E", "R4 resistor 10 Q2B Q1C", "R3 resistor 47 V+ Q2B",
        "Q2 pnp-ecb BD140 V+ O1 Q2B", "R5 resistor 27 Q1E O1", "R12 resistor 0.5Ω O1 VOUT",
        "R13 resistor 0.5Ω VOUT O2", "R8 resistor 27 O2 Q4E", "R7 resistor 22 B2 Q4B", "Q4 pnp-cbe BC556 Q4C Q4B Q4E",
        "R9 resistor 10 Q4C Q5B", "R10 resistor 47 Q5B V-", "Q5 npn-ecb BD139 V- O2 Q5B", "RL1 resistor 8Ω VOUT GND")
        .SetSource("V+", 12).SetSource("V-", -12).SetSource("VIN", 0).SetTrimmer("RV1", 42.05).SetEnvironment(new(27))
        .WithTransistors();

    /// <summary>
    /// The stage that came out of earlier work as the best, at 25 °C. At rest its output transistors carry 6.2 and 6.7 mA, so
    /// a small signal goes through all four transistors.
    /// </summary>
    public static readonly Design CandidateP = Of(
        "I1 current-source 2mA V+ B1", "I2 current-source 1906.89uA B2 V-", "C1 electrolytic 220uF VIN B1", "R14 resistor 10k B1 GND",
        "R6 resistor 4.7k BB B1", "RV1 trimmer 10k BB B2 B2", "Q3 npn-cbe BC546 B1 BB B2", "C6 capacitor 100nF B1 B2",
        "R2 resistor 22 B1 Q1B", "Q1 npn-cbe BC546 Q1C Q1B Q1E", "R4 resistor 10 Q2B Q1C", "R3 resistor 47 Q2B V+",
        "Q2 pnp-ecb BD140 V+ O1 Q2B", "R5 resistor 4.7 O1 Q1E", "R12 resistor 0.5Ω VOUT O1",
        "R13 resistor 0.5Ω O2 VOUT", "R8 resistor 4.7 O2 Q4E", "R7 resistor 22 B2 Q4B", "Q4 pnp-cbe BC556 Q4C Q4B Q4E",
        "R9 resistor 10 Q4C Q5B", "R10 resistor 47 V- Q5B", "Q5 npn-ecb BD139 V- O2 Q5B", "RL1 resistor 8Ω GND VOUT",
        "C2 capacitor 100nF GND V+", "C3 electrolytic 220uF V+ GND", "C4 capacitor 100nF V- GND", "C5 electrolytic 220uF GND V-")
        .SetSource("V+", 12).SetSource("V-", -12).SetSource("VIN", 0).SetTrimmer("RV1", 35.05).SetEnvironment(new(25))
        .WithTransistors();

    private static Design WithTransistors(this Design design) => design
        .WithModel("BC546", """
            .model BC546 NPN(IS=2.39E-14 NF=1.008 ISE=3.55E-15 NE=1.541 BF=294.3 IKF=0.1357 VAF=63.2 NR=1.004
            + ISC=6.27E-14 NC=1.243 BR=7.946 IKR=0.1144 VAR=25.9 RB=1 IRB=1.00E-06 RBM=1 RE=0.4683 RC=0.85
            + XTB=0 EG=1.11 XTI=3 CJE=1.36E-11 VJE=0.65 MJE=0.3279 TF=4.39E-10 XTF=120 VTF=2.643 ITF=0.7495
            + PTF=0 CJC=3.73E-12 VJC=0.3997 MJC=0.2955 XCJC=0.6193 TR=1.00E-32 CJS=0 VJS=0.75 MJS=0.333 FC=0.9579)
            """)
        .WithModel("BC556", """
            .model BC556 PNP(IS=3.83E-14 NF=1.008 ISE=1.22E-14 NE=1.528 BF=344.4 IKF=0.08039 VAF=21.11 NR=1.005
            + ISC=2.85E-13 NC=1.28 BR=14.84 IKR=0.047 VAR=32.02 RB=1 IRB=1.00E-06 RBM=1 RE=0.6202 RC=0.5713
            + XTB=0 EG=1.11 XTI=3 CJE=1.23E-11 VJE=0.6106 MJE=0.378 TF=5.60E-10 XTF=3.414 VTF=5.23 ITF=0.1483
            + PTF=0 CJC=1.08E-11 VJC=0.1022 MJC=0.3563 XCJC=0.6288 TR=1.00E-32 CJS=0 VJS=0.75 MJS=0.333 FC=0.8027)
            """)
        .WithModel("BD140", """
            .model BD140 PNP(IS=120f BF=113 VAF=140 IKF=1.5 ISE=1000f NE=1.5 NF=1 RB=5 RC=0.01 RE=0.1 CJE=220p MJE=0.35
            + VJE=0.7 CJC=68p MJC=0.35 VJC=0.6 XCJC=0.5 FC=0.5 TF=320p XTF=10000 VTF=35 ITF=20 TR=100n BR=25 IKR=0.1
            + EG=1.2 XTB=1.5 XTI=3 NC=1.4 ISC=7p NR=1.0 VAR=8 IRB=0.01 RBM=0.01)
            """)
        .WithModel("BD139", """
            .model BD139 NPN(IS=150f BF=260 VAF=99 IKF=1.2 ISE=70f NE=1.2 NF=1.0 RB=5 RC=0.01 RE=0.08 CJE=293p MJE=0.33
            + VJE=0.67 CJC=49p MJC=0.39 VJC=0.52 FC=0.5 TF=585p XTF=10000 VTF=35 ITF=20 TR=10n BR=78 IKR=0.14
            + EG=1.21 XTB=1.14 XTI=3 NC=1.45 ISC=19p NR=1.0 VAR=7.5 IRB=0.03 RBM=0.001 XCJC=0.53)
            """);
}
