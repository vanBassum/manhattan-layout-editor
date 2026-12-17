namespace Manhattan.Application.Simulation;

/// <summary>The time that a measurement of many parts has for all of them together.</summary>
internal sealed class TimeBudget(TimeProvider clock, TimeSpan limit)
{
    private readonly long _start = clock.GetTimestamp();

    /// <returns>Null when there is not enough time left to finish the work.</returns>
    public async Task<T?> DoWithinAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken cancellationToken)
        where T : class
    {
        var left = limit - clock.GetElapsedTime(_start);
        if (left <= TimeSpan.Zero)
        {
            return null;
        }

        using var end = new CancellationTokenSource(left, clock);
        using var either = CancellationTokenSource.CreateLinkedTokenSource(end.Token, cancellationToken);
        try
        {
            return await work(either.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return null;
        }
    }
}
