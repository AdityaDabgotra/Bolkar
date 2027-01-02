using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class InputWindow
{
    internal static int Run(int parent)
    {
        if (!Console.IsInputRedirected || !Console.IsOutputRedirected) return 1;
        using var harness = System.Diagnostics.Process.GetProcessById(parent);
        if (harness.MainModule?.FileName != Environment.ProcessPath || parent == Environment.ProcessId) return 1;
        var app = new Application();
        var pointer = new PointerPad();
        var panel = new StackPanel();
        var button = new Button { Width = 160, Height = 70, Content = "Local fixture" };
        var image = new Image
        {
            Width = 160,
            Height = 80,
            Stretch = Stretch.Fill,
            Source = BitmapSource.Create(1, 1, 96, 96, PixelFormats.Bgra32, null, new byte[] { 70, 160, 60, 255 }, 4)
        };
        var editor = new TextBox { Width = 220, Height = 50 };
        var edits = 0;
        var secrets = 0;
        editor.TextChanged += (_, _) => edits++;
        var invoked = 0;
        var clicked = 0;
        button.Click += (_, _) => invoked++;
        image.MouseLeftButtonUp += (_, _) => clicked++;
        panel.Children.Add(button);
        panel.Children.Add(image);
        var window = new Window
        {
            WindowStyle = WindowStyle.None,
            ResizeMode = ResizeMode.NoResize,
            Content = panel,
            Width = 350,
            Height = 260,
            Left = 240,
            Top = 150
        };
        window.ContentRendered += Ready;

        void Ready(object? sender, EventArgs args)
        {
            window.ContentRendered -= Ready;
            window.Activate();
            button.Focus();
            Console.WriteLine(new WindowInteropHelper(window).Handle.ToInt64());
            _ = Task.Run(() =>
            {
                while (Console.ReadLine() is { } command && command != "exit")
                {
                    var reply = window.Dispatcher.Invoke(() =>
                    {
                        switch (command)
                        {
                            case "count":
                                return $"{invoked},{clicked}";
                            case "move":
                                window.Left += 35;
                                return "moved";
                            case "editor":
                                panel.Children.Add(editor);
                                window.Show();
                                window.Activate();
                                window.UpdateLayout();
                                editor.Focus();
                                return "ready";
                            case "selection":
                                if (editor.Text != EditTests.Sample) return "different";
                                if (editor.SelectionLength == editor.Text.Length) return "all";
                                return editor.CaretIndex == editor.Text.Length ? "end" : "text";
                            case "blur":
                                button.Focus();
                                return button.IsKeyboardFocused ? "blurred" : "failed";
                            case "changes":
                                return $"{edits},{secrets}";
                            case "password":
                                panel.Children.Remove(editor);
                                var password = new PasswordBox { Width = 220, Height = 50 };
                                password.PasswordChanged += (_, _) => secrets++;
                                panel.Children.Add(password);
                                window.UpdateLayout();
                                password.Focus();
                                return "protected";
                            case "hide":
                                window.Hide();
                                return "hidden";
                            default:
                                return pointer.Query(window, command, parent);
                        }
                    });
                    Console.WriteLine(reply);
                }
                window.Dispatcher.Invoke(() => app.Shutdown(0));
            });
        }
        return app.Run(window);
    }
}
