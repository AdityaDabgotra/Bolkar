using System.Runtime.InteropServices;

internal sealed class DisplayLab : IDisposable
{
    private nint handle;
    private readonly Created ready;
    private readonly ManualResetEventSlim complete = new();
    private int result;
    private string? id;

    internal DisplayLab()
    {
        ready = (_, code, _, instance) =>
        {
            id = Marshal.PtrToStringUni(instance);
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
            Hardware = Marshal.StringToHGlobalUni("usbmmidd\0\0"),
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
            if (string.IsNullOrEmpty(id)) throw new InvalidOperationException("Missing CI device");
            ConnectMonitor(id);
            for (var index = 0; index < 25 && GetSystemMetrics(80) < 2; index++)
            {
                if (index is 5 or 15)
                    Console.WriteLine($"LAB-DEVICE extend result {SetDisplayConfig(0, 0, 0, 0, 0x84)}");
                Thread.Sleep(1000);
            }
            Console.WriteLine($"Monitor count {GetSystemMetrics(80)}");
            if (GetSystemMetrics(80) < 2) throw new InvalidOperationException("Second display unavailable");
            Thread.Sleep(5000);
        }
        finally
        {
            Marshal.FreeHGlobal(info.Hardware);
        }
    }

    // Connect one virtual monitor only on our temporary software device.
    // The vendor installer and its scripts are never loaded.
    private static void ConnectMonitor(string instance)
    {
        var category = new Guid("b5ffd75f-da40-4353-8ff8-b6daf6f1d8ca");
        for (var attempt = 0; attempt < 60; attempt++)
        {
            var paths = new char[4096];
            var status = CM_Get_Device_Interface_ListW(ref category, instance, paths, paths.Length, 0);
            if (status == 0 && paths[0] != 0)
            {
                var name = new string(paths).Split('\0', StringSplitOptions.RemoveEmptyEntries).Single();
                using var device = CreateFileW(name, 0xc0000000, 3, 0, 3, 0, 0);
                if (device.IsInvalid) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
                const uint attachDisplay = 2307084;
                if (!DeviceIoControl(device, attachDisplay, [16, 0, 0, 0], 4, 0, 0, out _, 0))
                    throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
                Console.WriteLine("LAB-DEVICE attached test monitor");
                return;
            }
            Thread.Sleep(250);
        }
        if (CM_Locate_DevNodeW(out var node, instance, 0) == 0 &&
            CM_Get_DevNode_Status(out var flags, out var problem, node, 0) == 0)
            Console.WriteLine($"LAB-DEVICE flags {flags:X8} problem {problem}");
        throw new TimeoutException("Display interface unavailable");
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
    private static extern int CM_Get_Device_Interface_ListW(ref Guid type, string id,
        [Out] char[] paths, int length, int flags);
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int CM_Locate_DevNodeW(out uint node, string id, int flags);
    [DllImport("cfgmgr32.dll")]
    private static extern int CM_Get_DevNode_Status(out uint status, out uint problem, uint node, int flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern Microsoft.Win32.SafeHandles.SafeFileHandle CreateFileW(string path,
        uint access, uint share, nint attributes, uint mode, uint flags, nint template);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool DeviceIoControl(Microsoft.Win32.SafeHandles.SafeFileHandle file,
        uint command, byte[] input, int size, nint output, int length, out uint written, nint overlapped);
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
