using System.Diagnostics;
using System.Runtime.InteropServices;
using Bolkar.Stop;

internal static class Program
{
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool PostThreadMessageW(uint threadId, uint code, nuint wParam, nint lParam);

    private static void Check(bool value, string name)
    {
        if (!value) throw new InvalidOperationException(name);
    }

    private static void Main()
    {
        using var blocked = new ManualResetEventSlim(false);
        var clients = Enumerable.Range(0, 3).Select(_ => new Thread(() => blocked.Wait())
        {
            IsBackground = true
        }).ToArray();
        foreach (var client in clients) client.Start();
        var samples = new List<double>();
        for (var index = 0; index < 25; index++)
        {
            var gate = new StopGate();
            var held = true;
            var capture = true;
            var microphone = true;
            var released = 0L;
            string? reason = null;
            var owner = new Thread(() => reason = gate.Run(gate.Pulse, () =>
            {
                Check(!gate.Armed, "gate must close before release");
                held = capture = microphone = false;
                released = Stopwatch.GetTimestamp();
            }));
            owner.IsBackground = true;
            owner.Start();
            Check(SpinWait.SpinUntil(() => gate.Armed, 2000), "registration");
            var collision = new StopGate();
            Check(collision.Run(collision.Pulse, () => { }) == "CONFLICT" && !collision.Armed, "collision");
            var start = Stopwatch.GetTimestamp();
            Check(PostThreadMessageW(gate.ThreadId, StopGate.HotKey, StopGate.Id, 0), "post hotkey");
            Check(owner.Join(2000) && reason == "STOPPED", "emergency stop");
            var ms = Stopwatch.GetElapsedTime(start, released).TotalMilliseconds;
            Check(!held && ms <= 250, "input release");
            Check(!capture && !microphone && ms <= 1000, "media release");
            gate.Pulse();
            Check(!gate.Armed, "late heartbeat");
            samples.Add(ms);
        }
        samples.Sort();
        Console.WriteLine($"Stop samples={samples.Count} median={samples[12]:F2}ms p95={samples[23]:F2}ms max={samples[^1]:F2}ms");
        var silent = new StopGate();
        Check(silent.Run(silent.Pulse, () => { }) == "EXPIRED" && !silent.Armed, "heartbeat loss");
        var closed = new StopGate();
        Check(closed.Run(closed.Disconnect, () => { }) == "CLOSED" && !closed.Armed, "pipe closed");
        blocked.Set();
        foreach (var client in clients) Check(client.Join(1000), "client shutdown");
        Console.WriteLine("Lifetime and collision checks passed");
    }
}
