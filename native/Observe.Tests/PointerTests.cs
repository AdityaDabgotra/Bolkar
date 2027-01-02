using System.Windows.Automation;
using Bolkar.Observe;
using Bolkar.Stop;

internal static class PointerTests
{
    private static void Check(bool value, string name)
    {
        if (!value) throw new InvalidOperationException(name);
    }

    internal static async Task Run(Scope scope, ControlDispatcher dispatcher, ApprovalGate policy,
        Dictionary<string, LocalControl> controls, StopGate stop, Guid task, Func<string, string> query,
        bool dual, CancellationToken token)
    {
        Check(query("pointer") == "ready", "pointer fixture");
        await Task.Delay(200, token);
        var targets = scope.Read();
        Console.WriteLine($"Pointer fixture roles {string.Join(",", targets.Select(item => item.Role))}");
        var list = targets.Single(item => item.Role == ControlType.List.Id);
        var tiles = targets.Where(item => item.Role == ControlType.Image.Id).OrderBy(item => item.Bounds.X).ToArray();
        Check(tiles.Length == 2, "two tiles");
        BoundAction Bind(Target target, InputRoute route, Effect effect)
        {
            var action = new BoundAction(Guid.NewGuid(), task, 3, scope.Owner, target.Reference,
                target.Bounds, 1, 3, Surface.Approved, true, true, route, effect);
            controls[target.Reference] = new LocalControl(target, action);
            return action;
        }

        var scroll = Bind(list, InputRoute.Scroll, new LocalScroll(true));
        Check(query("scrolled") == "no", "initial scroll");
        Check(await dispatcher.ScrollAsync(scroll, token), "scroll dispatch");
        Check(SpinWait.SpinUntil(() => query("scrolled") == "yes", 2000), "scroll result");

        var drag = new LocalDrag(tiles[1]);
        var action = Bind(tiles[0], InputRoute.Drag, drag);
        Check(!await dispatcher.DragAsync(action, token), "unregistered destination");
        Bind(tiles[1], InputRoute.Drag, drag);
        var stale = action with { Request = Guid.NewGuid(), Bounds = tiles[1].Bounds };
        Check(!await dispatcher.DragAsync(stale, token), "stale drag");
        Check(query("drag") == "False,0,0", "no unauthorized presses");
        using var interrupt = CancellationTokenSource.CreateLinkedTokenSource(token);
        var running = Task.Run(() => dispatcher.DragAsync(action, interrupt.Token));
        Check(SpinWait.SpinUntil(() => query("drag").StartsWith("True,") || running.IsCompleted, 3000), "press");
        interrupt.Cancel();
        Check(!await running, "cancel drag");
        Check(SpinWait.SpinUntil(() => query("drag") == "False,1,0", 2000), "release on abort");
        var retry = Bind(tiles[0], InputRoute.Drag, drag);
        Check(await dispatcher.DragAsync(retry, token), "drag dispatch");
        Check(SpinWait.SpinUntil(() => query("drag") == "False,2,1", 2000), "one verified drop");
        Console.WriteLine("Scroll, drag and interrupted release passed");
        if (!dual) return;

        var line = query("secondary");
        Check(long.TryParse(line, out var other), "secondary fixture");
        await Task.Delay(350, token);
        var second = scope.Owner with { Handle = (nint)other };
        var a = PointerPad.MonitorFromWindow(scope.Handle, 0);
        var b = PointerPad.MonitorFromWindow(second.Handle, 0);
        Check(a != 0 && b != 0 && a != b, "distinct displays");
        var destination = new Scope(second, new WindowsSource(), Console.WriteLine);
        var root = destination.Read().Single(item => item.Role == ControlType.Window.Id);
        var change = new BoundAction(Guid.NewGuid(), task, 4, second, root.Reference, root.Bounds,
            1, 4, Surface.Approved, true, true, InputRoute.Switch, new LocalSwitch(scope.Owner));
        var binding = new LocalControl(root, change);
        var switcher = new ControlDispatcher(destination, stop, policy, _ => binding, Console.WriteLine);
        Check(query("primary") == "primary", "primary foreground");
        Check(!await switcher.SwitchAsync(change with { Request = Guid.NewGuid(), Layout = 9 }, token), "stale display");
        Check(query("active") == "primary", "still primary");
        var switched = await switcher.SwitchAsync(change, token);
        Console.WriteLine($"Switch verified {switched}, fixture state {query("active")}");
        Check(switched, "window activation");
        Check(SpinWait.SpinUntil(() => query("active") == "secondary", 2000), "secondary confirmed");
        Check(query("primary") == "primary", "return");
        destination.SetBlocked([second.Image]);
        Check(!await switcher.SwitchAsync(change with { Request = Guid.NewGuid() }, token), "blocked window");
        Check(query("active") == "primary", "blocked switch did not move focus");
        Console.WriteLine("Activation across two distinct Windows displays passed");
    }
}
