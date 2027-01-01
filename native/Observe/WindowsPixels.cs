using System.Runtime.InteropServices;
using System.Windows;

namespace Bolkar.Observe;

internal sealed class WindowsPixels(nint window) : IPixels
{
    public bool Unobstructed(Rect region)
    {
        if (window == 0 || window != GetForegroundWindow() || !ClearAbove(window, region)) return false;
        var origin = new Point32();
        if (!GetClientRect(window, out var client) || !ClientToScreen(window, ref origin)) return false;
        return new Rect(origin.X, origin.Y, client.Right, client.Bottom).Contains(region);
    }

    internal static bool ClearAbove(nint handle, Rect region, nint outline = 0)
    {
        var count = 0;
        for (var other = GetWindow(handle, 3); other != 0; other = GetWindow(other, 3))
        {
            if (++count > 256) return false;
            if (other == outline || !IsWindowVisible(other)) continue;
            if (!GetWindowRect(other, out var bounds)) return false;
            if (bounds.Left < region.Right && bounds.Top < region.Bottom &&
                bounds.Right > region.Left && bounds.Bottom > region.Top) return false;
        }
        return true;
    }

    public bool Copy(Rect region, byte[] buffer)
    {
        if (window == 0) return false;
        var width = checked((int)region.Width);
        var height = checked((int)region.Height);
        if (width <= 0 || height <= 0 || checked(width * height * 4) != buffer.Length) return false;
        var origin = new Point32();
        if (!ClientToScreen(window, ref origin) || !Unobstructed(region)) return false;
        var dc = GetDC(window);
        if (dc == 0) return false;
        nint memory = 0, bitmap = 0, prior = 0, address = 0;
        try
        {
            memory = CreateCompatibleDC(dc);
            if (memory == 0) return false;
            var info = new Header
            {
                Size = 40,
                Width = width,
                Height = -height,
                Planes = 1,
                Bits = 32
            };
            bitmap = CreateDIBSection(dc, ref info, 0, out address, 0, 0);
            if (bitmap == 0 || address == 0) return false;
            prior = SelectObject(memory, bitmap);
            if (prior == 0 || prior == -1) return false;
            var current = new Point32();
            if (!Unobstructed(region) || !ClientToScreen(window, ref current) ||
                origin.X != current.X || origin.Y != current.Y) return false;
            if (!BitBlt(memory, 0, 0, width, height, dc, checked((int)region.X - origin.X),
                checked((int)region.Y - origin.Y), 0x00CC0020) || !GdiFlush()) return false;
            Marshal.Copy(address, buffer, 0, buffer.Length);
            return true;
        }
        finally
        {
            if (prior != 0 && prior != -1) SelectObject(memory, prior);
            if (bitmap != 0 && address != 0) Marshal.Copy(new byte[buffer.Length], 0, address, buffer.Length);
            if (bitmap != 0) DeleteObject(bitmap);
            if (memory != 0) DeleteDC(memory);
            ReleaseDC(window, dc);
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct Box { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Point32 { public int X, Y; }
    [StructLayout(LayoutKind.Sequential, Size = 40)]
    private struct Header
    {
        public uint Size;
        public int Width, Height;
        public ushort Planes, Bits;
    }

    [DllImport("user32.dll")]
    private static extern nint GetForegroundWindow();
    [DllImport("user32.dll")]
    private static extern nint GetWindow(nint hwnd, uint command);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(nint hwnd);
    [DllImport("user32.dll")]
    internal static extern bool GetWindowRect(nint hwnd, out Box rect);
    [DllImport("user32.dll")]
    private static extern bool GetClientRect(nint hwnd, out Box rect);
    [DllImport("user32.dll")]
    private static extern bool ClientToScreen(nint hwnd, ref Point32 pt);
    [DllImport("user32.dll")]
    private static extern nint GetDC(nint hwnd);
    [DllImport("user32.dll")]
    private static extern int ReleaseDC(nint hwnd, nint dc);
    [DllImport("gdi32.dll")]
    private static extern nint CreateCompatibleDC(nint source);
    [DllImport("gdi32.dll")]
    private static extern bool DeleteDC(nint dc);
    [DllImport("gdi32.dll")]
    private static extern nint SelectObject(nint dc, nint obj);
    [DllImport("gdi32.dll")]
    private static extern bool DeleteObject(nint obj);
    [DllImport("gdi32.dll")]
    private static extern bool GdiFlush();
    [DllImport("gdi32.dll")]
    private static extern nint CreateDIBSection(nint dc, ref Header header, uint usage, out nint bits, nint section, uint offset);
    [DllImport("gdi32.dll")]
    private static extern bool BitBlt(nint dc, int x, int y, int width, int height, nint source, int sx, int sy, uint operation);
}
