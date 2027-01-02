using System.Runtime.InteropServices;

internal sealed class DisplayLab : IDisposable
{
    private nint handle;
    private readonly Created ready;
    private readonly ManualResetEventSlim complete = new();
    private int result;

    internal DisplayLab()
    {
        ready = (_, code, _, _) =>
        {
            result = code;
            complete.Set();
        };
    }

    internal void Open()
    {
        if (GetSystemMetrics(80) >= 2) return;
        if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true" ||
            Environment.GetEnvironmentVariable("BOLKAR_RUNNER") != "github-hosted")
            throw new InvalidOperationException("Two active displays required");
        var info = new Info
        {
            Size = Marshal.SizeOf<Info>(),
            Instance = "BolkarFixture",
            Hardware = Marshal.StringToHGlobalUni("MttVDD\0\0"),
            Flags = 0x0b,
            Description = "Bolkar CI display"
        };
        try
        {
            var code = SwDeviceCreate("BolkarLab", @"HTREE\ROOT\0", ref info, 0, 0, ready, 0, out handle);
            Marshal.ThrowExceptionForHR(code);
            if (!complete.Wait(15000)) throw new TimeoutException("Display creation");
            Console.WriteLine($"LAB-DEVICE creation 0x{result:X8}");
            Marshal.ThrowExceptionForHR(result);
            for (var index = 0; index < 25 && GetSystemMetrics(80) < 2; index++)
            {
                if (index is 5 or 15)
                    Console.WriteLine($"LAB-DEVICE extend result {SetDisplayConfig(0, 0, 0, 0, 0x84)}");
                Thread.Sleep(1000);
            }
            Console.WriteLine($"Monitor count {GetSystemMetrics(80)}");
            if (GetSystemMetrics(80) < 2) throw new InvalidOperationException("Second display unavailable");
            Thread.Sleep(1500);
        }
        finally
        {
            Marshal.FreeHGlobal(info.Hardware);
        }
    }

    public void Dispose()
    {
        if (handle != 0) SwDeviceClose(handle);
        GC.KeepAlive(ready);
        complete.Dispose();
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Info
    {
        public int Size;
        public string Instance;
        public nint Hardware, Compatible, Container;
        public uint Flags;
        public string Description;
        public nint Location, Security;
    }

    private delegate void Created(nint device, int result, nint context, nint instance);

    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int SwDeviceCreate(string name, string parent, ref Info info, int count,
        nint properties, Created notify, nint context, out nint handle);
    [DllImport("cfgmgr32.dll")]
    private static extern void SwDeviceClose(nint handle);
    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")]
    private static extern int SetDisplayConfig(int paths, nint path, int modes, nint mode, uint flags);
}
