using System.Diagnostics;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Interop;
using Bolkar.Observe;

internal static class Program
{
    private static void Check(bool pass, string detail)
    {
        if (!pass) throw new InvalidOperationException(detail);
    }

    [STAThread]
    private static int Main(string[] args)
    {
        if (args is ["--register-display"])
        {
            Console.WriteLine(DisplayLab.Register());
            return 0;
        }
        if (args is ["--dual-input-tests"])
        {
            DisplayLab.Open();
            return InputTests.Run(true);
        }
        if (args is ["--input-tests"]) return InputTests.Run();
        if (args is ["--input-window", var pid] && int.TryParse(pid, out var parent) && parent > 0)
            return InputWindow.Run(parent);
        if (args is ["--ocr-fixture"])
        {
            var json = System.Text.Json.JsonSerializer.Serialize(OcrTests.Run());
            Console.Write(json);
            return 0;
        }
        TestPolicy();
        CaptureTests.Policy();
        OcrTests.Run();
        Console.WriteLine("Local OCR fixture passed");
        var app = new Application();
        var button = new Button { Content = "Fixture" };
        var window = new Window
        {
            WindowStyle = WindowStyle.None,
            ResizeMode = ResizeMode.NoResize,
            Left = 280,
            Top = 160,
            Width = 320,
            Height = 200,
            Content = button
        };
        // Replacing Window.Content can raise ContentRendered again. Only the
        // initial render should start the test, even across asynchronous reads.
        window.ContentRendered += RunFixture;
        async void RunFixture(object? sender, EventArgs args)
        {
            window.ContentRendered -= RunFixture;
            try
            {
                window.Activate();
                button.Focus();
                using var process = Process.GetCurrentProcess();
                var handle = new WindowInteropHelper(window).Handle;
                var owner = new WindowIdentity(handle, process.Id, process.StartTime.ToUniversalTime().Ticks,
                    process.MainModule!.FileName);
                var source = new WindowsSource();
                Check(source.IsCurrent(owner), "foreground and desktop");
                var scope = new Scope(owner, source, Console.WriteLine);
                Check(window.Content == button && button.IsVisible, "initial button ready");
                var first = await Task.Run(scope.Read);
                Console.WriteLine($"Initial fixture roles: {string.Join(",", first.Select(item => item.Role))}");
                if (first.Length == 0)
                {
                    Console.WriteLine("Empty observation. Reading fixture metadata for diagnosis.");
                    await Task.Run(() =>
                    {
                        var start = Stopwatch.GetTimestamp();
                        foreach (var item in source.Walk(owner).Take(128))
                        {
                            var bounds = !item.Bounds.IsEmpty && item.Bounds.Width > 0 && item.Bounds.Height > 0;
                            Console.WriteLine($"role={item.Role} depth={item.Depth} visible={item.Visible} bounds={bounds}");
                        }
                        Console.WriteLine($"Walk time {Stopwatch.GetElapsedTime(start).TotalMilliseconds:F1} ms");
                    });
                }
                Check(first.Any(entry => entry.Role == ControlType.Button.Id), "real fixture button");
                var again = await Task.Run(scope.Read);
                Check(first.SequenceEqual(again), "stable references");
                await GuideTests.Real(window, scope, first.Single(entry => entry.Role == ControlType.Button.Id),
                    owner.Image);
                await CaptureTests.Real(window, scope, handle);
                var password = new PasswordBox();
                window.Content = password;
                window.UpdateLayout();
                await window.Dispatcher.InvokeAsync(() => { }, System.Windows.Threading.DispatcherPriority.ApplicationIdle);
                Check(password.IsVisible, "password fixture ready");
                Check((await Task.Run(scope.Read)).Length == 0, "password rejected");
                Console.WriteLine("Windows UIA fixture passed");
                await ApprovalTests.Run();
                app.Shutdown(0);
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error);
                app.Shutdown(1);
            }
        }
        return app.Run(window);
    }

    private static void TestPolicy()
    {
        var owner = new WindowIdentity(1, 7, 42, "demo.exe");
        var fake = new Fixture();
        var scope = new Scope(owner, fake);
        var safe = new Metadata("1", 1, new Rect(-20, 20, 9, 10), true, false, 0);
        fake.Items = [safe];
        var first = scope.Read().Single();
        Check(first.Reference == scope.Read().Single().Reference, "same target");
        scope.SetBlocked(["DEMO.exe"]);
        Check(scope.Read().Length == 0 && fake.Calls == 2, "block before traversal");
        scope.SetBlocked([]);
        Check(first.Reference != scope.Read().Single().Reference, "stale reference");
        fake.Normal = false;
        Check(scope.Read().Length == 0 && fake.Calls == 3, "secure desktop");
        fake.Normal = true;
        foreach (var unsafeItem in new[]
        {
            safe with { Password = true },
            safe with { Password = null },
            safe with { Depth = 13 },
            safe with { Bounds = Rect.Empty },
            safe with { Id = "" }
        })
        {
            fake.Items = [unsafeItem];
            Check(scope.Read().Length == 0, "unsafe metadata");
        }
        fake.Items = Enumerable.Range(0, 129).Select(i => safe with { Id = i.ToString() });
        Check(scope.Read().Length == 0, "oversize");
        fake.Items = [safe, safe];
        Check(scope.Read().Length == 0, "duplicate");
        fake.Items = [safe];
        fake.During = () => scope.SetBlocked(["demo.exe"]);
        Check(scope.Read().Length == 0, "mid-task revocation");
        Console.WriteLine("Scope policy checks passed");
    }

    private sealed class Fixture : ISource
    {
        internal bool Normal = true;
        internal int Calls;
        internal Action? During;
        internal IEnumerable<Metadata> Items = [];

        public bool IsCurrent(WindowIdentity owner) => Normal;

        public IEnumerable<Metadata> Walk(WindowIdentity owner)
        {
            Calls++;
            During?.Invoke();
            return Items;
        }
    }
}
