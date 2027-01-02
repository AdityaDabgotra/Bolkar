using System.Diagnostics;
using System.Windows;

namespace Bolkar.Observe;

internal sealed record WindowIdentity(nint Handle, int Pid, long Started, string Image);
internal sealed record Metadata(string Id, int Role, Rect Bounds, bool Visible, bool? Password, int Depth);
internal sealed record Target(string Reference, int Role, Rect Bounds, int Depth);

internal interface ISource
{
    bool IsCurrent(WindowIdentity owner);
    IEnumerable<Metadata> Walk(WindowIdentity owner);
}

internal sealed class Scope(WindowIdentity owner, ISource source, Action<string>? diagnostic = null)
{
    private readonly object sync = new();
    private readonly Dictionary<string, string> references = new(StringComparer.Ordinal);
    private HashSet<string> blocked = new(StringComparer.OrdinalIgnoreCase);
    private long generation;
    private int running;

    internal nint Handle => owner.Handle;

    internal WindowIdentity Owner => owner;

    internal bool Active(Target target)
    {
        lock (sync) return Allowed(generation) && references.ContainsValue(target.Reference);
    }

    internal bool Matches(Target target, string runtimeId)
    {
        lock (sync)
        {
            var key = $"{target.Role}/{runtimeId}";
            return Allowed(generation) && references.TryGetValue(key, out var token) && token == target.Reference;
        }
    }

    internal void SetBlocked(IEnumerable<string> executables)
    {
        var names = new HashSet<string>(executables, StringComparer.OrdinalIgnoreCase);
        lock (sync)
        {
            blocked = names;
            generation++;
            references.Clear();
        }
    }

    private bool Allowed(long epoch)
    {
        lock (sync)
        {
            return epoch == generation && !blocked.Contains(owner.Image) &&
                !blocked.Contains(System.IO.Path.GetFileName(owner.Image));
        }
    }

    private Target[] Deny([System.Runtime.CompilerServices.CallerLineNumber] int line = 0)
    {
        diagnostic?.Invoke($"Observation denied at guard {line}");
        lock (sync)
        {
            generation++;
            references.Clear();
        }
        return [];
    }

    internal Target[] Read()
    {
        if (Interlocked.Exchange(ref running, 1) != 0) return Deny();
        try
        {
            long epoch;
            lock (sync) epoch = generation;
            if (!Allowed(epoch) || !source.IsCurrent(owner)) return Deny();
            var started = Stopwatch.GetTimestamp();
            var current = new Dictionary<string, Metadata>(StringComparer.Ordinal);
            foreach (var item in source.Walk(owner))
            {
                if (current.Count >= 128 || item.Depth is < 0 or > 12 || item.Password != false ||
                    item.Id.Length is 0 or > 256 || item.Role <= 0 || !current.TryAdd(item.Id, item) ||
                    !Allowed(epoch) || Stopwatch.GetElapsedTime(started).TotalMilliseconds > 2000)
                    return Deny();
                var bounds = item.Bounds;
                if (item.Visible && (bounds.IsEmpty || bounds.Width <= 0 || bounds.Height <= 0 ||
                    !double.IsFinite(bounds.X + bounds.Y + bounds.Width + bounds.Height))) return Deny();
            }
            if (!Allowed(epoch) || !source.IsCurrent(owner)) return Deny();
            lock (sync)
            {
                if (!Allowed(epoch)) return Deny();
                var next = new Dictionary<string, string>(StringComparer.Ordinal);
                var result = new List<Target>();
                foreach (var item in current.Values.Where(entry => entry.Visible))
                {
                    var key = $"{item.Role}/{item.Id}";
                    if (!references.TryGetValue(key, out var reference)) reference = Guid.NewGuid().ToString("N");
                    next.Add(key, reference);
                    result.Add(new Target(reference, item.Role, item.Bounds, item.Depth));
                }
                references.Clear();
                foreach (var pair in next) references.Add(pair.Key, pair.Value);
                return result.ToArray();
            }
        }
        catch (Exception error)
        {
            diagnostic?.Invoke(error.GetType().Name);
            return Deny();
        }
        finally
        {
            Volatile.Write(ref running, 0);
        }
    }
}
