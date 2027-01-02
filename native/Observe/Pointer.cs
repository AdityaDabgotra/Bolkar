using System.Runtime.InteropServices;
using System.Windows.Automation;

namespace Bolkar.Observe;

internal sealed partial class ControlDispatcher
{
    internal Task<bool> ScrollAsync(BoundAction request, CancellationToken token)
    {
        var binding = resolve(request);
        if (binding?.Target.Role != ControlType.List.Id || request.Effect is not LocalScroll scroll)
            return Task.FromResult(false);
        ScrollPattern? pattern = null;
        BoundAction? Inspect()
        {
            var list = Find(request, binding, token);
            if (list == null || !list.TryGetCurrentPattern(ScrollPattern.Pattern, out var value) ||
                value is not ScrollPattern found || !found.Current.VerticallyScrollable) return null;
            pattern = found;
            return request;
        }
        bool Apply(BoundAction action)
        {
            var amount = scroll.Down ? ScrollAmount.LargeIncrement : ScrollAmount.LargeDecrement;
            if (pattern == null || !Current(action, binding, token) || !stop.Armed) return false;
            pattern.Scroll(ScrollAmount.NoAmount, amount);
            return true;
        }
        return policy.DispatchAsync(request, Inspect, Apply, token);
    }

    internal Task<bool> DragAsync(BoundAction request, CancellationToken token)
    {
        var first = resolve(request);
        if (first?.Target.Role != ControlType.Image.Id || request.Effect is not LocalDrag drag)
            return Task.FromResult(false);
        var destination = drag.Destination;
        var finish = request with { Target = destination.Reference, Bounds = destination.Bounds };
        var last = resolve(finish);
        if (last == null || last.Target != destination || destination.Role != ControlType.Image.Id)
            return Task.FromResult(false);

        bool Stable() => Current(request, first, token) && Current(finish, last, token);
        BoundAction? Inspect()
        {
            if (Find(request, first, token) == null || Find(finish, last, token) == null) return null;
            return Stable() ? request : null;
        }
        bool Apply(BoundAction action)
        {
            var start = Center(action.Bounds);
            var end = Center(finish.Bounds);
            if (!Stable() || !MouseFree() || WindowFromPoint(start) != scope.Handle ||
                WindowFromPoint(end) != scope.Handle || !SetCursorPos(start.X, start.Y)) return false;
            if (Inspect() == null || !GetCursorPos(out var cursor) || !cursor.Equals(start) ||
                !MouseFree() || !NativeInput.Press(stop, token)) return false;
            var released = false;
            try
            {
                using var cancellation = token.Register(() => NativeInput.ReleasePointer());
                for (var i = 1; i <= 12; i++)
                {
                    if (token.WaitHandle.WaitOne(20) || !Stable() || !GetCursorPos(out var current) ||
                        !current.Equals(cursor)) return false;
                    cursor.X = start.X + (end.X - start.X) * i / 12;
                    cursor.Y = start.Y + (end.Y - start.Y) * i / 12;
                    if (WindowFromPoint(cursor) != scope.Handle || !stop.Armed || token.IsCancellationRequested ||
                        !SetCursorPos(cursor.X, cursor.Y)) return false;
                }
                if (Find(finish, last, token) == null || !Stable() || !GetCursorPos(out var actual) ||
                    !actual.Equals(end) || WindowFromPoint(end) != scope.Handle) return false;
                released = NativeInput.ReleasePointer();
                return released && stop.Armed && !token.IsCancellationRequested;
            }
            finally
            {
                if (!released) NativeInput.ReleasePointer();
            }
        }
        return policy.DispatchAsync(request, Inspect, Apply, token);
    }

    internal Task<bool> SwitchAsync(BoundAction request, CancellationToken token)
    {
        var binding = resolve(request);
        if (binding?.Target.Role != ControlType.Window.Id || request.Effect is not LocalSwitch change)
            return Task.FromResult(false);
        BoundAction? Inspect()
        {
            var owner = scope.Owner;
            if (binding.Target.Depth != 0 || owner.Pid == Environment.ProcessId || owner != request.Owner || !binding.Matches(request) ||
                resolve(request) != binding || !scope.Active(binding.Target) || request.Bounds != binding.Target.Bounds ||
                request.Target != binding.Target.Reference || !source.IsCurrent(change.From) ||
                !WindowsSource.Present(owner) || !WindowsPixels.GetWindowRect(owner.Handle, out var box) ||
                box.Left != request.Bounds.Left || box.Top != request.Bounds.Top ||
                box.Right != request.Bounds.Right || box.Bottom != request.Bounds.Bottom ||
                !stop.Armed || token.IsCancellationRequested) return null;
            var window = AutomationElement.FromHandle(owner.Handle);
            if (window.Current.ProcessId != owner.Pid || window.Current.ControlType != ControlType.Window ||
                !window.Current.IsEnabled || window.Current.IsOffscreen ||
                window.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty, true) is not false ||
                !scope.Matches(binding.Target, string.Join(".", window.GetRuntimeId())) ||
                !WindowsSource.Present(owner) || !source.IsCurrent(change.From) ||
                !stop.Armed || token.IsCancellationRequested) return null;
            return request;
        }
        bool Apply(BoundAction action) =>
            Inspect() != null && SetForegroundWindow(action.Owner.Handle) && source.IsCurrent(action.Owner);
        return policy.DispatchAsync(request, Inspect, Apply, token);
    }

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(nint window);
}
