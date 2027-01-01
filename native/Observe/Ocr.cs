using System.IO;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using TesseractOCR;
using TesseractOCR.Enums;
using Region = System.Windows.Rect;

namespace Bolkar.Observe;

internal sealed record WordBox(string Text, double Confidence, int X, int Y, int Width, int Height);
internal sealed record Reading(string Status, string Reference, IReadOnlyList<WordBox> Words);
internal delegate IReadOnlyList<WordBox> Recognizer(ReadOnlySpan<byte> pixels, int width, int height);

internal static class LocalOcr
{
    internal static Reading Read(Capture capture, Target approved, Recognizer? engine, CancellationToken signal)
    {
        Reading Stop(string reason) => new(reason, approved.Reference, []);
        if (engine == null) return Stop("unavailable");
        if (signal.IsCancellationRequested) return Stop("cancelled");
        var result = Stop("unavailable");
        var accepted = capture.Fallback(approved, true, (pixels, width, height) =>
        {
            if (signal.IsCancellationRequested) return;
            try
            {
                var words = engine(pixels, width, height);
                result = Validate(approved, words);
            }
            catch (Exception)
            {
                result = Stop("unavailable");
            }
        });
        if (signal.IsCancellationRequested) return Stop("cancelled");
        if (!accepted || !capture.Observe().Contains(approved)) return Stop("scope-lost");
        return result;
    }

    private static Reading Validate(Target target, IReadOnlyList<WordBox> words)
    {
        var handoff = new Reading("uncertain", target.Reference, []);
        if (words.Count is < 1 or > 128) return handoff;
        var output = new List<WordBox>();
        foreach (var word in words)
        {
            if (string.IsNullOrWhiteSpace(word.Text) || word.Text.Length > 128 || word.Text.Any(char.IsControl) ||
                !double.IsFinite(word.Confidence) || word.Confidence is < 85 or > 100 ||
                word.X < 0 || word.Y < 0 || word.Width < 1 || word.Height < 1) return handoff;
            var x = checked((int)target.Bounds.X + word.X);
            var y = checked((int)target.Bounds.Y + word.Y);
            if (!target.Bounds.Contains(new Region(x, y, word.Width, word.Height))) return handoff;
            output.Add(word with { X = x, Y = y });
        }
        return new Reading("ok", target.Reference, output);
    }

    internal static IReadOnlyList<WordBox> English(ReadOnlySpan<byte> pixels, int width, int height)
    {
        var root = Path.Combine(AppContext.BaseDirectory, "tessdata");
        if (!File.Exists(Path.Combine(root, "eng.traineddata"))) throw new FileNotFoundException();
        if (width is < 1 or > 1600 || height is < 1 or > 1200 || pixels.Length != width * height * 4)
            throw new ArgumentException("Unexpected region");
        using var engine = new Engine(root, Language.English, EngineMode.LstmOnly);
        var bytes = pixels.ToArray();
        using var png = new MemoryStream();
        try
        {
            var source = BitmapSource.Create(width, height, 96, 96, PixelFormats.Bgr32, null, bytes, width * 4);
            var encoder = new PngBitmapEncoder();
            encoder.Frames.Add(BitmapFrame.Create(source));
            encoder.Save(png);
            png.Position = 0;
            using var image = TesseractOCR.Pix.Image.LoadFromMemory(png);
            using var page = engine.Process(image, PageSegMode.SingleLine);
            var words = new List<WordBox>();
            foreach (var block in page.Layout)
            {
                foreach (var paragraph in block.Paragraphs)
                {
                    foreach (var line in paragraph.TextLines)
                    {
                        foreach (var word in line.Words)
                        {
                            var box = word.BoundingBox ?? throw new InvalidDataException();
                            words.Add(new WordBox(word.Text, word.Confidence, box.X1, box.Y1,
                                box.X2 - box.X1, box.Y2 - box.Y1));
                            if (words.Count > 128) return [];
                        }
                    }
                }
            }
            return words;
        }
        finally
        {
            Array.Clear(bytes);
            Array.Clear(png.GetBuffer());
        }
    }
}
