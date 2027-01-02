using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Automation;

namespace Bolkar.Observe;

internal sealed class WindowsSource : ISource
{
    public bool IsCurrent(WindowIdentity owner) =>
        owner.Handle == GetForegroundWindow() && Present(owner);

    internal static bool Present(WindowIdentity owner)
    {
        if (owner.Handle == 0 || !IsWindowVisible(owner.Handle))
            return false;
        GetWindowThreadProcessId(owner.Handle, out var pid);
        if (pid != owner.Pid || !NormalDesktop()) return false;
        using var process = Process.GetProcessById(owner.Pid);
        return process.StartTime.ToUniversalTime().Ticks == owner.Started &&
            string.Equals(process.MainModule?.FileName, owner.Image, StringComparison.OrdinalIgnoreCase);
    }

    public IEnumerable<Metadata> Walk(WindowIdentity owner)
    {
        var cache = new CacheRequest { TreeScope = TreeScope.Element };
        cache.Add(AutomationElement.ProcessIdProperty);
        cache.Add(AutomationElement.IsPasswordProperty);
        cache.Add(AutomationElement.ControlTypeProperty);
        cache.Add(AutomationElement.IsOffscreenProperty);
        cache.Add(AutomationElement.BoundingRectangleProperty);
        cache.Add(AutomationElement.RuntimeIdProperty);
        AutomationElement root;
        using (cache.Activate()) root = AutomationElement.FromHandle(owner.Handle);
        var walker = TreeWalker.RawViewWalker;
        return Enumerate(root, 0);

        IEnumerable<Metadata> Enumerate(AutomationElement element, int depth)
        {
            if (depth > 12 || element.Cached.ProcessId != owner.Pid || !IsCurrent(owner))
                throw new InvalidOperationException("scope");
            var secret = element.GetCachedPropertyValue(AutomationElement.IsPasswordProperty, true);
            if (secret is not false) throw new InvalidOperationException("protected or unknown");
            var id = (int[])element.GetCachedPropertyValue(AutomationElement.RuntimeIdProperty, true);
            if (id.Length == 0) throw new InvalidOperationException();
            var visible = !element.Cached.IsOffscreen;
            yield return new Metadata(string.Join(".", id), element.Cached.ControlType.Id,
                element.Cached.BoundingRectangle, visible, false, depth);
            for (var child = walker.GetFirstChild(element, cache); child != null; child = walker.GetNextSibling(child, cache))
            {
                foreach (var entry in Enumerate(child, depth + 1)) yield return entry;
            }
        }
    }

    private static bool NormalDesktop()
    {
        var desktop = OpenInputDesktop(0, false, 1);
        if (desktop == 0) return false;
        try
        {
            var buffer = new char[128];
            if (!GetUserObjectInformationW(desktop, 2, buffer, buffer.Length * 2, out var needed))
                return false;
            if (needed < 2 || needed > buffer.Length * 2) return false;
            return string.Equals(new string(buffer, 0, needed / 2 - 1), "Default", StringComparison.OrdinalIgnoreCase);
        }
        finally
        {
            CloseDesktop(desktop);
        }
    }

    [DllImport("user32.dll")]
    private static extern nint GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(nint handle);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(nint handle, out int processId);

    [DllImport("user32.dll")]
    private static extern nint OpenInputDesktop(uint flags, bool inherit, uint access);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool GetUserObjectInformationW(nint handle, int index, [Out] char[] buffer, int size, out int needed);

    [DllImport("user32.dll")]
    private static extern bool CloseDesktop(nint desktop);
}
