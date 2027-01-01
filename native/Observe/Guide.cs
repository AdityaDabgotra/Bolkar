using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;

namespace Bolkar.Observe;

internal readonly record struct Outline(int X, int Y, int Width, int Height)
{
    // The monitor origin is already in physical pixels. Round each edge
    // outwards so even a tiny fractional control remains inside its outline.
    internal static Outline Map(Rect local, int originX, int originY, double scale)
    {
        if (local.IsEmpty || local.Width <= 0 || local.Height <= 0 ||
            !double.IsFinite(scale) || scale <= 0) throw new ArgumentOutOfRangeException(nameof(local));
        checked
        {
            var left = (int)Math.Floor(local.Left * scale);
            var top = (int)Math.Floor(local.Top * scale);
            var right = (int)Math.Ceiling(local.Right * scale);
            var bottom = (int)Math.Ceiling(local.Bottom * scale);
            _ = originX + right;
            _ = originY + bottom;
            return new Outline(originX + left, originY + top, right - left, bottom - top);
        }
    }

    internal static Outline Physical(Rect bounds) => Map(bounds, 0, 0, 1);
}

internal sealed class Guide : IDisposable
{
    private const int ExtendedStyle = -20;
    private const int Passive = 0x08000000 | 0x80 | 0x20; // NOACTIVATE | TOOLWINDOW | TRANSPARENT
    private readonly Window ring = new()
    {
        WindowStyle = WindowStyle.None,
        AllowsTransparency = true,
        Background = Brushes.Transparent,
        ShowActivated = false,
        IsHitTestVisible = false,
        ShowInTaskbar = false,
        Topmost = true,
        ResizeMode = ResizeMode.NoResize,
        SizeToContent = SizeToContent.Manual,
        Width = 1,
        Height = 1,
        Content = new Border { BorderBrush = Brushes.DarkOrange, BorderThickness = new Thickness(3) }
    };
    private readonly DispatcherTimer timer = new() { Interval = TimeSpan.FromMilliseconds(100) };
    private readonly Scope scope;
    private readonly Target target;
    private readonly WindowsPixels.Box initial;
    private readonly uint dpi;
    private readonly Outline rect;
    private bool closed;
    private bool reading;

    private Guide(Scope scope, Target target, WindowsPixels.Box initial, uint dpi, Outline rect)
    {
        this.scope = scope;
        this.target = target;
        this.initial = initial;
        this.dpi = dpi;
        this.rect = rect;
        timer.Tick += Tick;
    }

    internal nint Handle { get; private set; }
    internal bool Visible => !closed && ring.IsVisible;
    internal bool PassiveStyles => (GetWindowLongPtrW(Handle, ExtendedStyle) & Passive) == Passive;

    internal static async Task<Guide?> ShowAsync(Scope scope, Target target)
    {
        if (!WindowsPixels.GetWindowRect(scope.Handle, out var start)) return null;
        var dpi = GetDpiForWindow(scope.Handle);
        if (dpi == 0) return null;
        try
        {
            if (!(await Task.Run(scope.Read).WaitAsync(TimeSpan.FromSeconds(2))).Contains(target)) return null;
        }
        catch (TimeoutException)
        {
            return null;
        }
        if (!new WindowsPixels(scope.Handle).Unobstructed(target.Bounds)) return null;
        var rect = Outline.Physical(target.Bounds);
        var guide = new Guide(scope, target, start, dpi, rect);
        try
        {
            if (guide.Open()) return guide;
        }
        finally
        {
            if (!guide.timer.IsEnabled) guide.Dispose();
        }
        return null;
    }

    private bool OwnerCurrent() =>
        scope.Handle == GetForegroundWindow() && dpi == GetDpiForWindow(scope.Handle) &&
        WindowsPixels.GetWindowRect(scope.Handle, out var current) && initial.Equals(current);

    private bool Placed() =>
        WindowsPixels.GetWindowRect(Handle, out var box) && box.Left == rect.X && box.Top == rect.Y &&
        box.Right - box.Left == rect.Width && box.Bottom - box.Top == rect.Height;

    private bool Open()
    {
        if (!OwnerCurrent() || rect.Width < 1 || rect.Height < 1) return false;
        Handle = new WindowInteropHelper(ring).EnsureHandle();
        var styles = GetWindowLongPtrW(Handle, ExtendedStyle);
        SetWindowLongPtrW(Handle, ExtendedStyle, styles | Passive);
        if (!PassiveStyles) return false;
        ring.Show();
        if (!SetWindowPos(Handle, -1, rect.X, rect.Y, rect.Width, rect.Height, 0x10) ||
            !PassiveStyles || !Placed() || !OwnerCurrent()) return false;
        HwndSource.FromHwnd(Handle).AddHook(Messages);
        timer.Start();
        return true;
    }

    private nint Messages(nint hwnd, int message, nint wParam, nint lParam, ref bool handled)
    {
        if (message is 0x007E or 0x02E0) ring.Dispatcher.InvokeAsync(Dispose);
        return 0;
    }

    private async void Tick(object? sender, EventArgs args)
    {
        if (closed) return;
        if (!OwnerCurrent() || !Placed() || !PassiveStyles ||
            !WindowsPixels.ClearAbove(scope.Handle, target.Bounds, Handle))
        {
            Dispose();
            return;
        }
        if (reading) return;
        reading = true;
        try
        {
            var current = await Task.Run(scope.Read).WaitAsync(TimeSpan.FromMilliseconds(750));
            if (!closed && (!current.Contains(target) || !OwnerCurrent())) Dispose();
        }
        catch (TimeoutException)
        {
            Dispose();
        }
        finally
        {
            reading = false;
        }
    }

    public void Dispose()
    {
        if (closed) return;
        closed = true;
        timer.Stop();
        timer.Tick -= Tick;
        ring.Close();
    }

    [DllImport("user32.dll")]
    private static extern nint GetForegroundWindow();
    [DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(nint window);
    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern nint GetWindowLongPtrW(nint window, int index);
    [DllImport("user32.dll", ExactSpelling = true)]
    private static extern nint SetWindowLongPtrW(nint window, int index, nint value);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(nint window, nint after, int x, int y, int width, int height, uint flags);
}
