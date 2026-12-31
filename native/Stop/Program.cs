using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Bolkar.Stop;

internal static class Program
{
    public static int Main()
    {
        var gate = new StopGate();
        var input = Console.OpenStandardInput();
        var reader = new Thread(() =>
        {
            try
            {
                while (input.ReadByte() == 1) gate.Pulse();
            }
            catch (IOException) { }
            finally { gate.Disconnect(); }
        });
        reader.IsBackground = true;
        reader.Start();
        var result = gate.Run(() => Console.WriteLine("READY"), () => { });
        Console.WriteLine(result);
        return result == "CONFLICT" ? 2 : 0;
    }
}

internal sealed class StopGate
{
    internal const int Id = 0x424f;
    internal const uint HotKey = 0x0312;
    private const uint Esc = 0x1b;
    private const uint Modifiers = 0x4007; // no-repeat, control, alt and shift
    private long heartbeat = Stopwatch.GetTimestamp();
    private int disconnected;
    private int started;
    private int live;

    internal bool Armed => Volatile.Read(ref live) == 1;
    internal uint ThreadId { get; private set; }
    internal void Pulse() => Interlocked.Exchange(ref heartbeat, Stopwatch.GetTimestamp());
    internal void Disconnect() => Interlocked.Exchange(ref disconnected, 1);

    internal string Run(Action ready, Action release)
    {
        if (Interlocked.Exchange(ref started, 1) != 0) throw new InvalidOperationException();
        ThreadId = GetCurrentThreadId();
        PeekMessageW(out _, 0, 0, 0, 0);
        if (!RegisterHotKey(0, Id, Modifiers, Esc)) return "CONFLICT";
        try
        {
            ready();
            while (true)
            {
                if (Volatile.Read(ref disconnected) != 0) return "CLOSED";
                if (Stopwatch.GetElapsedTime(Interlocked.Read(ref heartbeat)).TotalMilliseconds >= 750)
                    return "EXPIRED";
                if (PeekMessageW(out var msg, 0, HotKey, HotKey, 1) && msg.WParam == Id)
                    return "STOPPED";
                Volatile.Write(ref live, 1);
                Thread.Sleep(4);
            }
        }
        finally
        {
            Volatile.Write(ref live, 0);
            release();
            UnregisterHotKey(0, Id);
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Message
    {
        public nint Window;
        public uint Code;
        public nuint WParam;
        public nint LParam;
        public uint Time;
        public int X;
        public int Y;
        public uint Private;
    }

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool RegisterHotKey(nint handle, int id, uint modifiers, uint key);

    [DllImport("user32.dll")]
    private static extern bool UnregisterHotKey(nint handle, int id);

    [DllImport("user32.dll")]
    private static extern bool PeekMessageW(out Message message, nint handle, uint min, uint max, uint remove);
}
