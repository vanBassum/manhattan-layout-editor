using System.Globalization;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Limits;

/// <summary>
/// What a limit says about a measurement over the time. A voltage is too much at one moment already. A current and a power that a
/// part can take all the time may be more for a moment: how much, depends on how fast it warms up, which a datasheet does not
/// say in one number. So only their average can be too much, and above the limit for a moment is unknown.
/// </summary>
public sealed partial record Limit
{
    /// <param name="celsius">How warm the air is.</param>
    /// <param name="continuous">For a peak: what the part can take of the same thing all the time. Above that it is a pulse.</param>
    public CourseVerdict Judge(LoadCourse course, double celsius, Limit? continuous = null)
    {
        var highest = course.Highest;
        var (outcome, allowed, doubt) = Judge(course.At(highest), celsius);
        var anywhere = new CourseVerdict(
            outcome, course.At(highest), allowed, doubt, course.TimeOf(highest), false,
            outcome == LimitOutcome.Exceeded ? course.Where(actual => IsTooMuch(actual, allowed)) : []);
        return LimitKinds.ContinuousOf(Kind) is not null ? JudgePulses(course, anywhere, continuous)
            : LimitKinds.UnitOf(Kind) == "V" || outcome != LimitOutcome.Exceeded ? anywhere
            : JudgeAverage(course, anywhere);
    }

    private CourseVerdict JudgeAverage(LoadCourse course, CourseVerdict anywhere)
    {
        const string above = "It is above it for a part of the time.";
        if (course.Averages() is not { } averages)
        {
            return anywhere.Unknown(course.Cycle is null
                ? $"{above} There is no average, as the signals do not repeat twice in this measurement."
                : $"{above} There is no average yet, as the last two periods differ. Measure longer.");
        }

        return IsTooMuch(averages.Last, anywhere.Allowed) && IsTooMuch(averages.Before, anywhere.Allowed)
            ? anywhere with { Actual = averages.Last, IsAverage = true, Stretches = [new(course.End - course.Cycle!.Value, course.End)] }
            : anywhere.Unknown($"{above} The average over a period is {WithUnit(averages.Last)}.");
    }

    private CourseVerdict JudgePulses(LoadCourse course, CourseVerdict anywhere, Limit? continuous)
    {
        if (continuous is null)
        {
            return anywhere.Unknown("What it can take all the time is not known, so nothing tells what a pulse is.");
        }

        var pulses = course.Above((continuous.Max * (1 + Slack)) + Slack);
        if (pulses.Count == 0)
        {
            return anywhere;
        }

        var above = $"It is above the {WithUnit(continuous.Max)} that it can take all the time.";
        if (Pulse is not { Seconds: { } longest, DutyCycle: { } most })
        {
            return anywhere.Unknown($"{above} For which {(Pulse?.Seconds is null ? Pulse?.DutyCycle is null ? "pulses" : "length of a pulse" : "duty cycle")} the peak is given, is not known.");
        }

        if (course.Averages() is null)
        {
            return anywhere.Unknown(course.Cycle is null
                ? $"{above} The duty cycle is not known, as the signals do not repeat twice in this measurement."
                : $"{above} The duty cycle is not known yet, as the last two periods differ. Measure longer.");
        }

        if (course.LongestOf(pulses) is not { } length)
        {
            return anywhere.Unknown($"{above} How long that takes is not known: it begins or ends outside the measurement.");
        }

        var dutyCycle = course.DutyCycleOf(pulses);
        return length > longest * (1 + Slack) || dutyCycle > most * (1 + Slack)
            ? anywhere.Unknown(
                $"{above} That takes up to {Quantity.Text(length, "s")} with a duty cycle of {Percent(dutyCycle)}, and the peak is given for at most {Quantity.Text(longest, "s")} and {Percent(most)}.")
            : anywhere;
    }

    private string WithUnit(double actual) => Quantity.Text(actual, LimitKinds.UnitOf(Kind));

    private static string Percent(double value) => $"{value.ToString("G3", CultureInfo.InvariantCulture)}%";
}

/// <param name="Actual">The most at any moment, or the average when that is too much.</param>
/// <param name="Allowed">The most that is allowed at this temperature.</param>
/// <param name="Doubt">Why it cannot be said, when it is unknown.</param>
/// <param name="Seconds">When there is the most, in s.</param>
/// <param name="Stretches">When it is too much. For an average that is the period that it is of. None when it is not exceeded.</param>
public sealed record CourseVerdict(
    LimitOutcome Outcome, double Actual, double Allowed, string? Doubt, double Seconds, bool IsAverage, IReadOnlyList<Stretch> Stretches)
{
    internal CourseVerdict Unknown(string doubt) => this with { Outcome = LimitOutcome.Unknown, Doubt = doubt, Stretches = [] };
}
