using System.Globalization;
using System.Numerics;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>One table of results as ngspice writes it: the value of every variable at every point.</summary>
internal sealed record RawPlot(string Name, IReadOnlyDictionary<string, Complex[]> Values)
{
    private const string NameLine = "Plotname:";
    private const string VariableCount = "No. Variables:";
    private const string PointCount = "No. Points:";

    /// <summary>The tables in an output. One that stops halfway is left out.</summary>
    public static IEnumerable<RawPlot> ReadAll(string output)
    {
        for (var start = output.IndexOf(NameLine, StringComparison.Ordinal); start >= 0;)
        {
            var next = output.IndexOf(NameLine, start + NameLine.Length, StringComparison.Ordinal);
            if (Read(output.AsSpan(start, (next < 0 ? output.Length : next) - start)) is { } plot)
            {
                yield return plot;
            }

            start = next;
        }
    }

    private static RawPlot? Read(ReadOnlySpan<char> text)
    {
        var name = AfterLabel(text, NameLine).ToString();
        var names = text.IndexOf("\nVariables:", StringComparison.Ordinal);
        var values = text.IndexOf("\nValues:", StringComparison.Ordinal);
        if (names < 0 || values < names
            || !int.TryParse(AfterLabel(text, VariableCount), CultureInfo.InvariantCulture, out var variables)
            || !int.TryParse(AfterLabel(text, PointCount), CultureInfo.InvariantCulture, out var points))
        {
            return null;
        }

        // Each is listed as its number, its name and its kind.
        var listed = text[names..values].ToString().Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Skip(1).Select(line => line.Split('\t', ' ')).Where(words => words.Length > 1).Select(words => words[1]).ToList();
        var table = listed.Select(_ => new Complex[points]).ToList();
        var rest = text[(values + "\nValues:".Length)..];
        for (var point = 0; point < points; point++)
        {
            if (!int.TryParse(NextWord(ref rest), CultureInfo.InvariantCulture, out var number) || number != point)
            {
                return null;
            }

            foreach (var column in table)
            {
                var word = NextWord(ref rest);
                if (word.IsEmpty)
                {
                    return null;
                }

                column[point] = ReadValue(word);
            }
        }

        return listed.Count == variables && listed.Distinct().Count() == variables
            ? new(name, listed.Zip(table).ToDictionary(column => column.First, column => column.Second))
            : null;
    }

    private static ReadOnlySpan<char> AfterLabel(ReadOnlySpan<char> text, string label)
    {
        var start = text.IndexOf(label, StringComparison.Ordinal);
        if (start < 0)
        {
            return [];
        }

        var line = text[(start + label.Length)..];
        var end = line.IndexOf('\n');
        return (end < 0 ? line : line[..end]).Trim();
    }

    private static ReadOnlySpan<char> NextWord(ref ReadOnlySpan<char> text)
    {
        text = text.TrimStart();
        var end = text.IndexOfAny(" \t\r\n");
        var word = end < 0 ? text : text[..end];
        text = text[word.Length..];
        return word;
    }

    /// <summary>A complex one is written as "1.5,-2". What is no number becomes NaN, for who checks the answer.</summary>
    private static Complex ReadValue(ReadOnlySpan<char> word)
    {
        var comma = word.IndexOf(',');
        return comma < 0 ? Number(word) : new Complex(Number(word[..comma]), Number(word[(comma + 1)..]));

        static double Number(ReadOnlySpan<char> text) =>
            double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ? number : double.NaN;
    }
}
