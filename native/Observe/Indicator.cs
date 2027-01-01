using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;

namespace Bolkar.Observe;

internal sealed class Indicator : IIndicator
{
    private readonly Window window = new()
    {
        Title = "Bolkar screen indicator",
        Content = new TextBlock
        {
            Text = "●  Bolkar · Observing",
            Foreground = Brushes.White,
            FontWeight = FontWeights.Bold,
            Margin = new Thickness(12)
        },
        Background = Brushes.DarkRed,
        WindowStyle = WindowStyle.None,
        ResizeMode = ResizeMode.NoResize,
        Width = 190,
        Height = 44,
        Left = 12,
        Top = 12,
        ShowInTaskbar = false,
        ShowActivated = false,
        Topmost = true
    };
    private bool rendered;

    internal async Task ShowAsync()
    {
        var ready = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        window.ContentRendered += (_, _) => ready.TrySetResult();
        window.Show();
        await ready.Task.WaitAsync(TimeSpan.FromSeconds(3));
        rendered = true;
    }

    public bool Visible
    {
        get
        {
            if (!window.Dispatcher.CheckAccess()) return window.Dispatcher.Invoke(() => Visible);
            if (!rendered || !window.IsVisible || window.WindowState == WindowState.Minimized) return false;
            var handle = new WindowInteropHelper(window).Handle;
            if (handle == 0 || !WindowsPixels.GetWindowRect(handle, out var box)) return false;
            var area = new Rect(box.Left, box.Top, box.Right - box.Left, box.Bottom - box.Top);
            return area.Width > 0 && area.Height > 0 && WindowsPixels.ClearAbove(handle, area);
        }
    }

    public void Dispose()
    {
        if (!window.Dispatcher.CheckAccess())
        {
            window.Dispatcher.Invoke(Dispose);
            return;
        }
        rendered = false;
        if (window.IsVisible) window.Close();
    }
}
