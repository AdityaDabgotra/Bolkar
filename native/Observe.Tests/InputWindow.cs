using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class InputWindow
{
    internal static int Run()
    {
        if (!Console.IsInputRedirected || !Console.IsOutputRedirected) return 1;
        var app = new Application();
        var panel = new StackPanel();
        var button = new Button { Width = 160, Height = 70, Content = "Local fixture" };
        var image = new Image
        {
            Width = 160,
            Height = 80,
            Stretch = Stretch.Fill,
            Source = BitmapSource.Create(1, 1, 96, 96, PixelFormats.Bgra32, null, new byte[] { 70, 160, 60, 255 }, 4)
        };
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
                            case "hide":
                                window.Hide();
                                return "hidden";
                            default:
                                return "denied";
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
