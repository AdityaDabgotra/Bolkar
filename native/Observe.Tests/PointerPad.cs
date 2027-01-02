using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal sealed class PointerPad
{
    private readonly StackPanel panel = new();
    private readonly ListBox list = new() { Width = 300, Height = 120 };
    private readonly Image start = Tile();
    private readonly Image finish = Tile();
    private Window? other;
    private int drops;
    private int releases;

    private static Image Tile() => new()
    {
        Width = 110,
        Height = 80,
        Stretch = Stretch.Fill,
        Margin = new Thickness(16),
        Source = BitmapSource.Create(1, 1, 96, 96, PixelFormats.Bgra32, null, new byte[] { 100, 110, 70, 255 }, 4)
    };

    internal PointerPad()
    {
        for (var i = 0; i < 18; i++) list.Items.Add($"Row {i}");
        panel.Children.Add(list);
        var row = new StackPanel { Orientation = Orientation.Horizontal };
        row.Children.Add(start);
        row.Children.Add(finish);
        panel.Children.Add(row);
        start.MouseLeftButtonDown += (_, _) => start.CaptureMouse();
        start.MouseLeftButtonUp += (_, args) =>
        {
            if (!start.IsMouseCaptured) return;
            var point = args.GetPosition(finish);
            if (new Rect(finish.RenderSize).Contains(point)) drops++;
            start.ReleaseMouseCapture();
            releases++;
        };
    }

    internal string Query(Window window, string message, int parent)
    {
        switch (message)
        {
            case "pointer":
                window.Content = panel;
                window.UpdateLayout();
                return "ready";
            case "scrolled":
                var viewer = VisualTreeHelper.GetChild(list, 0);
                return VerticalOffset(viewer) > 0 ? "yes" : "no";
            case "drag":
                return $"{start.IsMouseCaptured},{releases},{drops}";
            case "secondary":
                var primary = MonitorFromWindow(new WindowInteropHelper(window).Handle, 0);
                var rect = new Box();
                var found = false;
                EnumDisplayMonitors(0, 0, (monitor, _, bounds, _) =>
                {
                    if (monitor == primary) return true;
                    rect = Marshal.PtrToStructure<Box>(bounds);
                    found = true;
                    return false;
                }, 0);
                if (!found) return "unavailable";
                other = new Window
                {
                    Width = 320,
                    Height = 180,
                    WindowStyle = WindowStyle.None,
                    ResizeMode = ResizeMode.NoResize,
                    Content = new Button { Content = "Secondary fixture" }
                };
                other.Show();
                var hwnd = new WindowInteropHelper(other).Handle;
                if (!SetWindowPos(hwnd, 0, rect.Left + 80, rect.Top + 80, 320, 180, 0)) return "placement";
                other.Activate();
                return hwnd.ToInt64().ToString();
            case "primary":
                window.Activate();
                return window.IsActive && AllowSetForegroundWindow(parent) ? "primary" : "denied";
            case "active":
                return other?.IsActive == true ? "secondary" : window.IsActive ? "primary" : "none";
            default:
                return "denied";
        }
    }

    private static double VerticalOffset(DependencyObject element)
    {
        if (element is ScrollViewer viewer) return viewer.VerticalOffset;
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(element); i++)
        {
            var value = VerticalOffset(VisualTreeHelper.GetChild(element, i));
            if (value > 0) return value;
        }
        return 0;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Box { public int Left, Top, Right, Bottom; }
    private delegate bool MonitorCallback(nint monitor, nint dc, nint bounds, nint data);

    [DllImport("user32.dll")]
    internal static extern nint MonitorFromWindow(nint hwnd, uint flags);
    [DllImport("user32.dll")]
    private static extern bool EnumDisplayMonitors(nint dc, nint clip, MonitorCallback callback, nint data);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(nint hwnd, nint after, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")]
    private static extern bool AllowSetForegroundWindow(int pid);
}
