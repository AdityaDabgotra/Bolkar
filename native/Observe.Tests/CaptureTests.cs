using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Bolkar.Observe;

internal static class CaptureTests
{
    private sealed class Clock : TimeProvider
    {
        internal long Ticks;
        public override long GetTimestamp() => Ticks;
        public override long TimestampFrequency => 1000;
    }

    private sealed class Fake : ISource, IPixels, IIndicator
    {
        internal bool Protected;
        internal bool Allowed = true;
        internal bool Clear = true;
        internal int Copies;
        internal int Reads;
        internal byte[]? Last;
        internal Action? OnCopy;
        public bool Visible { get; set; } = true;
        public void Dispose() => Visible = false;
        public bool IsCurrent(WindowIdentity owner) => Allowed;
        public bool Unobstructed(Rect region) => Clear;
        public bool Copy(Rect region, byte[] buffer)
        {
            Copies++;
            Last = buffer;
            Array.Fill<byte>(buffer, 88);
            OnCopy?.Invoke();
            return true;
        }

        public IEnumerable<Metadata> Walk(WindowIdentity owner)
        {
            Reads++;
            yield return new Metadata("safe", ControlType.Image.Id, new Rect(0, 0, 2, 2), true, Protected, 0);
        }
    }

    private static void Check(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    internal static void Policy()
    {
        var owner = new WindowIdentity(1, 1, 1, "fixture.exe");
        var invisible = new Fake { Visible = false };
        using var denied = new Capture(new Scope(owner, invisible), invisible, invisible, () => true, default);
        Check(denied.Observe().Length == 0 && invisible.Reads == 0, "no indicator");
        foreach (var scenario in new[] { "lost", "covered", "protected", "blocked", "changed", "cancel", "during", "stale", "moved", "ok" })
        {
            var fake = new Fake();
            var clock = new Clock();
            var scope = new Scope(owner, fake);
            using var stop = new CancellationTokenSource();
            using var capture = new Capture(scope, fake, fake, () => fake.Allowed, stop.Token, clock);
            var target = capture.Observe().Single();
            var seen = false;
            void Consume(ReadOnlySpan<byte> data, int width, int height) => seen = data.Length == 16;
            Check(!capture.Fallback(target, false, Consume) && fake.Copies == 0, "UIA first");
            if (scenario == "lost") fake.Visible = false;
            if (scenario == "covered") fake.Clear = false;
            if (scenario == "protected") fake.Protected = true;
            if (scenario == "blocked") scope.SetBlocked(["fixture.exe"]);
            if (scenario == "changed") fake.Allowed = false;
            if (scenario == "cancel") stop.Cancel();
            if (scenario == "during") fake.OnCopy = () => fake.Visible = false;
            if (scenario == "stale") fake.OnCopy = () => clock.Ticks = 2000;
            if (scenario == "moved") target = target with { Bounds = new Rect(10, 10, 2, 2) };
            var accepted = capture.Fallback(target, true, Consume);
            Check(accepted == (scenario == "ok") && seen == accepted, "consumer guard");
            Check(fake.Copies == (scenario is "during" or "stale" or "ok" ? 1 : 0), "capture guard");
            Check(fake.Last == null || fake.Last.All(value => value == 0), "buffer cleanup");
            capture.Dispose();
            Check(!fake.Visible, "released indicator");
        }
        Console.WriteLine("Capture policy passed");
    }

    internal static async Task Real(Window window, Scope scope, nint handle)
    {
        var image = new Image
        {
            Width = 80,
            Height = 40,
            Stretch = Stretch.Fill,
            Source = BitmapSource.Create(1, 1, 96, 96, PixelFormats.Bgra32, null, new byte[] { 11, 22, 201, 255 }, 4)
        };
        window.Content = image;
        window.UpdateLayout();
        using var badge = new Indicator();
        await badge.ShowAsync();
        await Task.Delay(150);
        Check(badge.Visible, "indicator display");
        var pixels = new WindowsPixels(handle);
        using var capture = new Capture(scope, badge, pixels,
            () => window.Dispatcher.Invoke(() => window.Content == image), default);
        var targets = await Task.Run(capture.Observe);
        var target = targets.Single(entry => entry.Role == ControlType.Image.Id);
        Check(pixels.Unobstructed(target.Bounds), "window scope");
        var color = false;
        var ok = await Task.Run(() => capture.Fallback(target, true, (data, width, height) =>
        {
            var offset = ((height / 2) * width + width / 2) * 4;
            color = data[offset + 2] > 150 && data[offset] < 80;
        }));
        Check(ok, "client capture");
        Check(color, "fixture color");
        capture.Dispose();
        Check(!badge.Visible, "indicator release");
        Console.WriteLine("Windows region fixture passed");
    }
}
