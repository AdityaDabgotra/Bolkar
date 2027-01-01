using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using Bolkar.Observe;

internal static class GuideTests
{
    private static void Check(bool value, string detail)
    {
        if (!value) throw new InvalidOperationException(detail);
    }

    private static void Geometry()
    {
        var local = new Rect(20, 12, 80, 36);
        foreach (var (scale, expected) in new[]
        {
            (1.0, new Outline(-1900, -228, 80, 36)),
            (1.25, new Outline(-1895, -225, 100, 45)),
            (1.5, new Outline(-1890, -222, 120, 54)),
            (2.0, new Outline(-1880, -216, 160, 72))
        })
        {
            var mapped = Outline.Map(local, -1920, -240, scale);
            Check(mapped == expected, $"left display {scale}");
            Check(Outline.Map(local, 0, 0, scale) ==
                new Outline(expected.X + 1920, expected.Y + 240, expected.Width, expected.Height), "primary");
            Check(Outline.Physical(new Rect(mapped.X, mapped.Y, mapped.Width, mapped.Height)) == expected,
                "no double scaling");
        }
        Check(Outline.Map(new Rect(0.4, 2.2, 12, 14), -1280, 0, 1.25) ==
            new Outline(-1280, 2, 16, 19), "outward rounding");
    }

    private static async Task WaitHidden(Guide guide)
    {
        for (var i = 0; guide.Visible && i < 40; i++) await Task.Delay(50);
        Check(!guide.Visible, "stale outline");
    }

    internal static async Task Real(Window window, Scope scope, Target target, string image)
    {
        Geometry();
        var button = (Button)window.Content;
        var prior = Keyboard.FocusedElement;
        var events = 0;
        button.PreviewKeyDown += (_, _) => events++;
        button.PreviewMouseDown += (_, _) => events++;
        button.Click += (_, _) => events++;
        Check(await Guide.ShowAsync(scope, target with { Reference = "stale" }) == null, "fabricated reference");
        using var guide = await Guide.ShowAsync(scope, target) ?? throw new InvalidOperationException("outline");
        await Task.Delay(300);
        Check(guide.Visible && guide.PassiveStyles && window.IsActive && prior == Keyboard.FocusedElement,
            "transparent, non-activating outline");
        Check(WindowsPixels.GetWindowRect(guide.Handle, out var actual), "live outline bounds");
        Check(Math.Abs(actual.Left - target.Bounds.Left) <= 4 && Math.Abs(actual.Top - target.Bounds.Top) <= 4 &&
            Math.Abs(actual.Right - target.Bounds.Right) <= 4 && Math.Abs(actual.Bottom - target.Bounds.Bottom) <= 4,
            "outline aligned");
        var left = window.Left;
        window.Left += 45;
        await WaitHidden(guide);
        window.Left = left;
        await Task.Delay(200);
        var fresh = (await Task.Run(scope.Read)).Single(entry => entry.Role == target.Role);
        using var second = await Guide.ShowAsync(scope, fresh) ?? throw new InvalidOperationException("second outline");
        scope.SetBlocked([image]);
        await WaitHidden(second);
        Check(await Guide.ShowAsync(scope, fresh) == null, "blocked");
        scope.SetBlocked([]);
        Check(events == 0 && window.IsActive && prior == Keyboard.FocusedElement, "GUIDE input isolation");
        Console.WriteLine("Windows GUIDE overlay passed");
    }
}
