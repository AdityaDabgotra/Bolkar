using System.Windows;
using System.Windows.Automation;

namespace Bolkar.Observe;

internal interface IIndicator : IDisposable
{
    bool Visible { get; }
}

internal interface IPixels
{
    bool Unobstructed(Rect region);
    bool Copy(Rect region, byte[] buffer);
}

internal delegate void PixelConsumer(ReadOnlySpan<byte> pixels, int width, int height);

internal sealed class Capture(Scope scope, IIndicator indicator, IPixels pixels,
    Func<bool> authorized, CancellationToken cancellation, TimeProvider? clock = null) : IDisposable
{
    private readonly TimeProvider time = clock ?? TimeProvider.System;
    private static readonly TimeSpan FrameLifetime = TimeSpan.FromSeconds(2);
    private bool released;

    private bool Live => !released && !cancellation.IsCancellationRequested && indicator.Visible && authorized();

    public void Dispose()
    {
        if (released) return;
        released = true;
        indicator.Dispose();
    }

    internal Target[] Observe()
    {
        try
        {
            if (Live)
            {
                var view = scope.Read();
                if (view.Length > 0 && Live) return view;
            }
        }
        catch (Exception) { }
        Dispose();
        return [];
    }

    private bool Matches(Target approved)
    {
        var current = Observe();
        return current.Contains(approved) && pixels.Unobstructed(approved.Bounds) && Live;
    }

    internal bool Fallback(Target approved, bool needsPixels, PixelConsumer consume)
    {
        if (!needsPixels) return false;
        var started = time.GetTimestamp();
        bool Fresh() => time.GetElapsedTime(started) < FrameLifetime;
        byte[]? buffer = null;
        var success = false;
        try
        {
            var bounds = approved.Bounds;
            if (approved.Role != ControlType.Image.Id || bounds.IsEmpty ||
                bounds.Width is < 1 or > 1600 || bounds.Height is < 1 or > 1200 ||
                bounds.X != Math.Truncate(bounds.X) || bounds.Y != Math.Truncate(bounds.Y) ||
                bounds.Width != Math.Truncate(bounds.Width) || bounds.Height != Math.Truncate(bounds.Height) ||
                !Matches(approved)) return false;
            var width = checked((int)bounds.Width);
            var height = checked((int)bounds.Height);
            buffer = new byte[checked(width * height * 4)];
            if (!Live || !Fresh() || !pixels.Copy(bounds, buffer)) return false;
            if (!Matches(approved) || !Fresh() || !Live) return false;
            consume(buffer, width, height);
            success = true;
            return true;
        }
        catch (Exception)
        {
            return false;
        }
        finally
        {
            if (buffer != null) Array.Clear(buffer);
            if (!success) Dispose();
        }
    }
}
