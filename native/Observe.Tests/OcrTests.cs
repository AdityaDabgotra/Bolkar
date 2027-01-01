using System.Globalization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Bolkar.Observe;

internal static class OcrTests
{
    private const int Width = 420;
    private const int Height = 120;
    private static readonly Rect Area = new(-480, 90, Width, Height);

    private sealed class ImageOnly : IIndicator, IPixels, ISource
    {
        public bool Visible { get; private set; } = true;
        internal bool Safe = true;
        public void Dispose() => Visible = false;
        public bool IsCurrent(WindowIdentity owner) => Safe;
        public bool Unobstructed(Rect region) => region == Area;
        public bool Copy(Rect region, byte[] buffer)
        {
            var visual = new DrawingVisual();
            using (var context = visual.RenderOpen())
            {
                context.DrawRectangle(Brushes.White, null, new Rect(0, 0, Width, Height));
                var text = new FormattedText("Search", CultureInfo.InvariantCulture, FlowDirection.LeftToRight,
                    new Typeface("Arial"), 72, Brushes.Black, 1);
                context.DrawText(text, new Point(70, 15));
            }
            var bitmap = new RenderTargetBitmap(Width, Height, 96, 96, PixelFormats.Pbgra32);
            bitmap.Render(visual);
            bitmap.CopyPixels(buffer, Width * 4, 0);
            return true;
        }

        public IEnumerable<Metadata> Walk(WindowIdentity owner)
        {
            yield return new Metadata("image", ControlType.Image.Id, Area, true, false, 0);
        }
    }

    internal static Reading Run()
    {
        var fixture = new ImageOnly();
        var owner = new WindowIdentity(1, 1, 1, "image.exe");
        var scope = new Scope(owner, fixture);
        using var capture = new Capture(scope, fixture, fixture, () => fixture.Safe, default);
        var target = capture.Observe().Single();
        var result = LocalOcr.Read(capture, target, LocalOcr.English, default);
        if (result.Status != "ok" || result.Words.Count != 1 || result.Words[0].Text != "Search")
            throw new InvalidOperationException($"OCR fixture failed ({result.Status}, count={result.Words.Count})");
        var word = result.Words[0];
        if (word.X >= 0 || word.Y < 90 || word.Width <= 0 || word.Height <= 0)
            throw new InvalidOperationException("Incorrect desktop bounds");
        void Expect(string status, Recognizer? engine)
        {
            var reading = LocalOcr.Read(capture, target, engine, default);
            if (reading.Status != status || reading.Words.Count != 0)
                throw new InvalidOperationException("Unsafe OCR result");
        }
        Expect("unavailable", null);
        Expect("unavailable", (_, _, _) => throw new InvalidOperationException());
        Expect("uncertain", (_, _, _) => [new WordBox("unsafe", 84, 1, 1, 1, 1)]);
        Expect("uncertain", (_, _, _) => [new WordBox("outside", 99, 400, 0, 40, 20)]);
        Expect("scope-lost", (_, _, _) =>
        {
            fixture.Safe = false;
            return [new WordBox("revoked", 99, 0, 0, 30, 10)];
        });
        return result;
    }
}
