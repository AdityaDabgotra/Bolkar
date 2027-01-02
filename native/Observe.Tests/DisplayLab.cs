using System.Runtime.InteropServices;

// Test-only. Windows discards the hosted VM and its temporary device after each job.
internal static class DisplayLab
{
    private static void RequireHosted()
    {
        if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true" ||
            Environment.GetEnvironmentVariable("BOLKAR_RUNNER") != "github-hosted" ||
            Environment.GetEnvironmentVariable("RUNNER_OS") != "Windows" ||
            Environment.GetEnvironmentVariable("RUNNER_ARCH") != "X64")
            throw new InvalidOperationException("Two active displays required");
    }

    private static void Check(bool success)
    {
        if (!success) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    }

    internal static string Register()
    {
        RequireHosted();
        var display = new Guid("4d36e968-e325-11ce-bfc1-08002be10318");
        var devices = SetupDiCreateDeviceInfoList(ref display, 0);
        Check(devices != -1);
        try
        {
            var data = new Device { Size = Marshal.SizeOf<Device>() };
            Check(SetupDiCreateDeviceInfoW(devices, "BolkarDisplay", ref display, null, 0, 1, ref data));
            var hardware = System.Text.Encoding.Unicode.GetBytes("usbmmidd\0\0");
            Check(SetupDiSetDeviceRegistryPropertyW(devices, ref data, 1, hardware, hardware.Length));
            Check(SetupDiCallClassInstaller(0x19, devices, ref data));
            var id = new char[512];
            Check(SetupDiGetDeviceInstanceIdW(devices, ref data, id, id.Length, out _));
            return new string(id).TrimEnd('\0');
        }
        finally
        {
            SetupDiDestroyDeviceInfoList(devices);
        }
    }

    internal static void Open()
    {
        if (GetSystemMetrics(80) >= 2) return;
        RequireHosted();
        var id = Environment.GetEnvironmentVariable("BOLKAR_DISPLAY");
        if (id == null || !id.StartsWith(@"ROOT\BOLKARDISPLAY\", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Missing test display");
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

    [StructLayout(LayoutKind.Sequential)]
    private struct Device
    {
        public int Size;
        public Guid Category;
        public uint Instance;
        public nint Reserved;
    }

    [DllImport("setupapi.dll", SetLastError = true)]
    private static extern nint SetupDiCreateDeviceInfoList(ref Guid type, nint window);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern bool SetupDiCreateDeviceInfoW(nint devices, string name, ref Guid type,
        string? description, nint window, int flags, ref Device data);
    [DllImport("setupapi.dll", ExactSpelling = true, SetLastError = true)]
    private static extern bool SetupDiSetDeviceRegistryPropertyW(nint devices, ref Device data, int key,
        byte[] value, int size);
    [DllImport("setupapi.dll", SetLastError = true)]
    private static extern bool SetupDiCallClassInstaller(int action, nint devices, ref Device data);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern bool SetupDiGetDeviceInstanceIdW(nint devices, ref Device data, [Out] char[] id,
        int size, out int required);
    [DllImport("setupapi.dll")]
    private static extern bool SetupDiDestroyDeviceInfoList(nint devices);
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
    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")]
    private static extern int SetDisplayConfig(int paths, nint path, int modes, nint mode, uint flags);
}
