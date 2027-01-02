using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation;
using Bolkar.Stop;

namespace Bolkar.Observe;

// This mapping is issued by a trusted application adapter after observation.
// The caller cannot submit desktop coordinates, a process ID or a command string.
internal sealed record LocalControl(Target Target, BoundAction Binding)
{
    private readonly uint dpi = GetDpiForWindow(Binding.Owner.Handle);
    private readonly nint monitor = MonitorFromWindow(Binding.Owner.Handle, 0);

    internal bool Matches(BoundAction request)
    {
        var original = Binding with { Request = request.Request };
        return original == request && dpi != 0 && monitor != 0 &&
            GetDpiForWindow(request.Owner.Handle) == dpi && MonitorFromWindow(request.Owner.Handle, 0) == monitor;
    }

    [DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(nint window);
    [DllImport("user32.dll")]
    private static extern nint MonitorFromWindow(nint window, uint flags);
}

internal sealed partial class ControlDispatcher(Scope scope, StopGate stop, ApprovalGate policy,
    Func<BoundAction, LocalControl?> resolve, Action<string>? diagnostic = null)
{
    private readonly WindowsSource source = new();
    private readonly WindowsPixels pixels = new(scope.Handle);

    private bool Current(BoundAction request, LocalControl binding, CancellationToken token)
    {
        var owner = scope.Owner;
        return !token.IsCancellationRequested && stop.Armed && owner.Pid != Environment.ProcessId &&
            owner == request.Owner && binding.Target.Reference == request.Target &&
            binding.Target.Bounds == request.Bounds && binding.Matches(request) &&
            resolve(request) == binding &&
            source.IsCurrent(owner) && pixels.Unobstructed(request.Bounds) && scope.Active(binding.Target);
    }

    private AutomationElement? Find(BoundAction request, LocalControl binding, CancellationToken token)
    {
        if (!Current(request, binding, token) || !scope.Read().Contains(binding.Target) ||
            !Current(request, binding, token)) return null;
        var center = Center(request.Bounds);
        var hit = binding.Target.Role == ControlType.Edit.Id
            ? AutomationElement.FocusedElement
            : AutomationElement.FromPoint(new Point(center.X, center.Y));
        for (var depth = 0; hit != null && depth <= 12; depth++)
        {
            if (hit.Current.ProcessId != request.Owner.Pid || hit.Current.IsOffscreen ||
                !hit.Current.IsEnabled || hit.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty, true)
                is not false) return null;
            if (hit.Current.ControlType.Id == binding.Target.Role && hit.Current.BoundingRectangle == request.Bounds &&
                scope.Matches(binding.Target, string.Join(".", hit.GetRuntimeId()))) return hit;
            if (hit.Current.ControlType != ControlType.Text && binding.Target.Role != ControlType.List.Id)
                return null;
            hit = TreeWalker.RawViewWalker.GetParent(hit);
        }
        return null;
    }

    internal Task<bool> ActivateAsync(BoundAction request, CancellationToken token)
    {
        var binding = resolve(request);
        if (binding == null || request.Effect is not LocalNavigation) return Task.FromResult(false);
        AutomationElement? element = null;
        BoundAction? Inspect()
        {
            element = Find(request, binding, token);
            return element == null ? null : request;
        }

        bool Apply(BoundAction action)
        {
            if (element == null) return false;
            var invoke = element.TryGetCurrentPattern(InvokePattern.Pattern, out var pattern);
            var id = string.Join(".", element.GetRuntimeId());
            if (!scope.Matches(binding.Target, id) || !Current(action, binding, token)) return false;
            if (invoke)
            {
                if (binding.Target.Role != ControlType.Button.Id || action.Route != InputRoute.Invoke) return false;
                if (!stop.Armed || token.IsCancellationRequested) return false;
                ((InvokePattern)pattern).Invoke();
                return true;
            }
            if (binding.Target.Role != ControlType.Image.Id || action.Route != InputRoute.Click) return false;
            var center = Center(action.Bounds);
            if (WindowFromPoint(center) != scope.Handle || !MouseFree()) return false;
            if (!stop.Armed || token.IsCancellationRequested || !SetCursorPos(center.X, center.Y)) return false;
            var again = Find(action, binding, token);
            if (again == null || again.TryGetCurrentPattern(InvokePattern.Pattern, out _) ||
                !GetCursorPos(out var cursor) || !cursor.Equals(center) || WindowFromPoint(center) != scope.Handle ||
                !MouseFree() || !Current(action, binding, token)) return false;
            return NativeInput.Click(stop, token);
        }
        return policy.DispatchAsync(request, Inspect, Apply, token);
    }

    private static bool Terminal(string image)
    {
        var name = System.IO.Path.GetFileNameWithoutExtension(image).ToLowerInvariant();
        return name is "cmd" or "powershell" or "pwsh" or "windowsterminal" or "conhost" or "wsl"
            or "bash" or "wt" or "powershell_ise" or "openconsole" or "mintty";
    }

    internal Task<bool> EditAsync(BoundAction request, CancellationToken token)
    {
        var binding = resolve(request);
        if (binding == null || binding.Target.Role != ControlType.Edit.Id || Terminal(scope.Owner.Image) ||
            request.Effect is not (LocalEdit or LocalShortcut)) return Task.FromResult(false);

        AutomationElement? element = null;
        bool Focused()
        {
            if (element == null || !Current(request, binding, token)) return false;
            var focused = AutomationElement.FocusedElement;
            return focused != null && focused.Current.ProcessId == scope.Owner.Pid &&
                focused.Current.ControlType == ControlType.Edit && focused.Current.HasKeyboardFocus &&
                focused.Current.IsEnabled && focused.Current.BoundingRectangle == request.Bounds &&
                focused.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty, true) is false &&
                scope.Matches(binding.Target, string.Join(".", focused.GetRuntimeId())) &&
                source.IsCurrent(request.Owner) && scope.Active(binding.Target) &&
                !token.IsCancellationRequested && stop.Armed;
        }

        BoundAction? Inspect()
        {
            element = Find(request, binding, token);
            return Focused() ? request : null;
        }

        bool Apply(BoundAction action)
        {
            if (element == null || !element.TryGetCurrentPattern(ValuePattern.Pattern, out var pattern) ||
                pattern is not ValuePattern editor || editor.Current.IsReadOnly || !Focused()) return false;
            if (action.Effect is LocalEdit edit)
            {
                editor.SetValue(edit.Text);
                return true;
            }
            return action.Effect is LocalShortcut shortcut &&
                NativeInput.Shortcut(shortcut.Key, () => Focused() && MouseFree());
        }
        return policy.DispatchAsync(request, Inspect, Apply, token);
    }

    private static Pixel Center(Rect bounds) => new()
    {
        X = checked((int)Math.Floor(bounds.X + bounds.Width / 2)),
        Y = checked((int)Math.Floor(bounds.Y + bounds.Height / 2))
    };

    private static bool MouseFree() => new[] { 1, 2, 4, 16, 17, 18, 91, 92 }.All(key => GetAsyncKeyState(key) >= 0);

    [StructLayout(LayoutKind.Sequential)]
    private struct Pixel { public int X, Y; }

    [DllImport("user32.dll")]
    private static extern nint WindowFromPoint(Pixel point);
    [DllImport("user32.dll")]
    private static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")]
    private static extern bool GetCursorPos(out Pixel point);
    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int key);
}
