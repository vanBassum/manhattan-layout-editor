using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Limits;

/// <summary>How much a part has of one thing at every step of a measurement over the time, for a limit to judge.</summary>
/// <param name="seconds">When each step is. It begins at 0, also when only what comes later is looked at.</param>
/// <param name="values">Above 0 it goes the way that the limit is about.</param>
/// <param name="isEitherWay">Whether it counts just as much the other way.</param>
/// <param name="first">The first step that is looked at.</param>
/// <param name="cycle">After how long every signal starts again, in s. Null when that is not seen twice.</param>
public sealed class LoadCourse(double[] seconds, double[] values, bool isEitherWay, int first, double? cycle)
{
    /// <summary>Two periods are the same when their averages differ less than this part of what there is.</summary>
    private const double Alike = 0.01;

    /// <summary>The last moment, in s.</summary>
    public double End => seconds[^1];

    public double? Cycle => cycle;

    /// <summary>How much there is at a step. Below 0 it goes the way that the limit is not about.</summary>
    public double At(int k) => isEitherWay ? Math.Abs(values[k]) : values[k];

    public double TimeOf(int k) => seconds[k];

    /// <summary>The step that is looked at with the most.</summary>
    internal int Highest
    {
        get
        {
            var highest = first;
            for (var k = first; k < values.Length; k++)
            {
                highest = At(k) > At(highest) ? k : highest;
            }

            return highest;
        }
    }

    /// <summary>The steps after each other that are looked at and that are too much.</summary>
    internal IReadOnlyList<Stretch> Where(Func<double, bool> isTooMuch)
    {
        List<Stretch> stretches = [];
        for (var k = first; k < values.Length; k++)
        {
            var begin = k;
            while (k < values.Length && isTooMuch(At(k)))
            {
                k++;
            }

            if (k > begin)
            {
                stretches.Add(new(seconds[begin], seconds[k - 1]));
            }
        }

        return stretches;
    }

    /// <summary>The averages over the last period and over the one before. Null when they differ, or when there are no periods.</summary>
    internal (double Last, double Before)? Averages()
    {
        if (cycle is not { } period)
        {
            return null;
        }

        double Over(double from, Func<int, double> value) => TimeAverage.Of(seconds, value, Math.Max(0, from), Math.Min(from + period, End));
        var (last, before) = (Over(End - period, k => values[k]), Over(End - (2 * period), k => values[k]));
        return Math.Abs(last - before) <= Alike * Over(End - period, k => Math.Abs(values[k]))
            ? isEitherWay ? (Math.Abs(last), Math.Abs(before)) : (last, before)
            : null;
    }

    /// <summary>The stretches of all of the measurement with more than this, from where a line between two steps goes through it.</summary>
    internal IReadOnlyList<Stretch> Above(double level)
    {
        List<Stretch> stretches = [];
        double? begin = At(0) > level ? 0 : null;
        for (var k = 1; k < values.Length; k++)
        {
            if (At(k) > level == begin is not null)
            {
                continue;
            }

            var crossed = seconds[k - 1] + ((seconds[k] - seconds[k - 1]) * (level - At(k - 1)) / (At(k) - At(k - 1)));
            if (begin is { } from)
            {
                stretches.Add(new(from, crossed));
            }

            begin = begin is null ? crossed : null;
        }

        return begin is { } last ? [.. stretches, new(last, End)] : stretches;
    }

    /// <summary>How long the longest pulse takes. Null when one is there from the start or does not end.</summary>
    internal double? LongestOf(IReadOnlyList<Stretch> pulses)
    {
        // What is cut off at the end was there as a whole one period earlier.
        var isCut = pulses[^1].To >= End;
        return pulses[0].From <= 0 || (isCut && (pulses.Count == 1 || pulses[^1].Length >= cycle))
            ? null
            : pulses.Max(pulse => pulse.Length);
    }

    /// <summary>The part of a period that there is a pulse, in percent, of the period with the most of them.</summary>
    internal double DutyCycleOf(IReadOnlyList<Stretch> pulses)
    {
        var period = cycle!.Value;
        var parts = new double[(int)Math.Floor((End / period) + 1e-9)];
        foreach (var pulse in pulses)
        {
            // From the end, as the last periods are whole.
            for (var k = Math.Max(0, (int)Math.Floor((End - pulse.To) / period)); k < parts.Length && End - (k * period) > pulse.From; k++)
            {
                var (from, to) = (End - ((k + 1) * period), End - (k * period));
                parts[k] += Math.Max(0, Math.Min(to, pulse.To) - Math.Max(from, pulse.From)) / period;
            }
        }

        return 100 * parts.Max();
    }
}

/// <summary>From a moment to another, in s.</summary>
public readonly record struct Stretch(double From, double To)
{
    public double Length => To - From;
}
