using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Manhattan.Application.Projects;

/// <summary>
/// Tells who is looking that a project changed, whoever changed it. It only says which one: what it became is there to
/// read. This works within one process, so there can be one backend at a time.
/// </summary>
public sealed class ProjectChanges
{
    private readonly ConcurrentDictionary<Channel<Guid>, bool> _listeners = new();

    internal void Publish(Guid projectId)
    {
        foreach (var listener in _listeners.Keys)
        {
            listener.Writer.TryWrite(projectId);
        }
    }

    /// <summary>The ids of the projects that change from now on, until the token is cancelled.</summary>
    /// <remarks>Listens from the moment it is called, and not only once somebody starts to read.</remarks>
    public IAsyncEnumerable<Guid> Listen(CancellationToken cancellationToken)
    {
        var listener = Channel.CreateUnbounded<Guid>();
        _listeners.TryAdd(listener, true);
        cancellationToken.Register(() =>
        {
            _listeners.TryRemove(listener, out _);
            listener.Writer.TryComplete();
        });
        return ReadAsync(listener);
    }

    /// <summary>Who stops reading by itself does not listen any more either.</summary>
    private async IAsyncEnumerable<Guid> ReadAsync(Channel<Guid> listener)
    {
        try
        {
            await foreach (var projectId in listener.Reader.ReadAllAsync(CancellationToken.None))
            {
                yield return projectId;
            }
        }
        finally
        {
            _listeners.TryRemove(listener, out _);
        }
    }
}
