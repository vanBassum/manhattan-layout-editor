using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;

namespace Manhattan.Infrastructure.Simulation;

/// <summary>One table of real numbers: every variable at every point.</summary>
internal sealed record BinaryPlot(string Name, IReadOnlyDictionary<string, double[]> Values);

/// <summary>
/// Reads the tables that ngspice writes as bytes, while they come in. A measurement over the time is far too much for text.
/// </summary>
internal sealed class BinaryPlots(Stream output)
{
    private const string NameLine = "Plotname:";
    private const string VariableCount = "No. Variables:";
    private const string PointCount = "No. Points:";
    private const int MaxLine = 4096;

    private readonly byte[] _buffer = new byte[1 << 16];
    private int _start;
    private int _end;

    /// <summary>Everything that is no table, such as messages.</summary>
    public StringBuilder Rest { get; } = new();

    /// <summary>The tables up to the end. One that stops halfway is left out.</summary>
    public async IAsyncEnumerable<BinaryPlot> ReadAllAsync([System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken)
    {
        string? name = null;
        var (variables, points) = (0, 0);
        List<string>? names = null;
        while (await ReadLineAsync(cancellationToken) is { } line)
        {
            if (line.StartsWith(NameLine, StringComparison.Ordinal))
            {
                (name, names) = (line[NameLine.Length..].Trim(), null);
            }
            else if (name is null)
            {
                Rest.Append(line).Append('\n');
            }
            else if (line.StartsWith(VariableCount, StringComparison.Ordinal))
            {
                variables = int.Parse(line[VariableCount.Length..], CultureInfo.InvariantCulture);
            }
            else if (line.StartsWith(PointCount, StringComparison.Ordinal))
            {
                points = int.Parse(line[PointCount.Length..], CultureInfo.InvariantCulture);
            }
            else if (line.StartsWith("Variables:", StringComparison.Ordinal))
            {
                names = [];
            }
            else if (line.StartsWith("Binary:", StringComparison.Ordinal))
            {
                var table = await ReadTableAsync(variables, points, cancellationToken);
                if (table is not null && names?.Count == variables)
                {
                    yield return new(name, names.Zip(table).ToDictionary(column => column.First, column => column.Second));
                }

                name = null;
            }
            else
            {
                // Each is listed as its number, its name and its kind.
                names?.Add(line.Split('\t', StringSplitOptions.RemoveEmptyEntries)[1]);
            }
        }
    }

    /// <returns>A column for every variable. Null when it ends before all of it was there.</returns>
    private async Task<double[][]?> ReadTableAsync(int variables, int points, CancellationToken cancellationToken)
    {
        var table = Enumerable.Range(0, variables).Select(_ => new double[points]).ToArray();
        var row = new byte[variables * sizeof(double)];
        for (var point = 0; point < points; point++)
        {
            if (!await ReadExactlyAsync(row, cancellationToken))
            {
                return null;
            }

            for (var k = 0; k < variables; k++)
            {
                table[k][point] = MemoryMarshal.Read<double>(row.AsSpan(k * sizeof(double)));
            }
        }

        return table;
    }

    private async ValueTask<bool> ReadExactlyAsync(byte[] into, CancellationToken cancellationToken)
    {
        for (var done = 0; done < into.Length;)
        {
            if (_start == _end && !await FillAsync(cancellationToken))
            {
                return false;
            }

            var count = Math.Min(into.Length - done, _end - _start);
            _buffer.AsSpan(_start, count).CopyTo(into.AsSpan(done));
            (_start, done) = (_start + count, done + count);
        }

        return true;
    }

    /// <returns>Null at the end.</returns>
    private async ValueTask<string?> ReadLineAsync(CancellationToken cancellationToken)
    {
        var line = new List<byte>();
        while (_start < _end || await FillAsync(cancellationToken))
        {
            var end = Array.IndexOf(_buffer, (byte)'\n', _start, _end - _start);
            line.AddRange(_buffer.AsSpan(_start, (end < 0 ? _end : end) - _start));
            _start = end < 0 ? _end : end + 1;
            if (end >= 0)
            {
                return Encoding.UTF8.GetString([.. line]).TrimEnd('\r');
            }

            if (line.Count > MaxLine)
            {
                line.Clear(); // no line of a header is this long
            }
        }

        return line.Count > 0 ? Encoding.UTF8.GetString([.. line]) : null;
    }

    private async ValueTask<bool> FillAsync(CancellationToken cancellationToken)
    {
        (_start, _end) = (0, await output.ReadAsync(_buffer, cancellationToken));
        return _end > 0;
    }
}
