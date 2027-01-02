using System.Diagnostics;
using System.Windows.Automation;
using Bolkar.Observe;
using Bolkar.Stop;

internal static class InputTests
{
    private static void Check(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException(detail);
    }

    private sealed class Deny : IConsent
    {
        public Task<bool> ConfirmAsync(string summary, CancellationToken stop) => Task.FromResult(false);
    }

    internal static int Run(bool dual = false)
    {
        var stop = new StopGate();
        var thread = new Thread(() => stop.Run(stop.Pulse, () => NativeInput.ReleasePointer())) { IsBackground = true };
        thread.Start();
        try
        {
            Check(SpinWait.SpinUntil(() => stop.Armed, 2000), "emergency shortcut unavailable");
            var work = Task.Run(() => Exercise(stop, dual));
            while (!work.IsCompleted)
            {
                stop.Pulse();
                Thread.Sleep(75);
            }
            work.GetAwaiter().GetResult();
            Console.WriteLine("Windows input fixture passed");
            return 0;
        }
        finally
        {
            stop.Disconnect();
            Check(thread.Join(2000), "emergency thread stop");
        }
    }

    private static async Task Exercise(StopGate stop, bool dual)
    {
        var executable = Environment.ProcessPath ?? throw new InvalidOperationException("app host");
        Check(System.IO.Path.GetFileName(executable) == "Observe.Tests.exe", "fixed test executable");
        var start = new ProcessStartInfo(executable)
        {
            UseShellExecute = false,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            ArgumentList = { "--input-window", Environment.ProcessId.ToString() }
        };
        using var child = Process.Start(start) ?? throw new InvalidOperationException("fixture start");
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var token = deadline.Token;
        try
        {
            string Query(string command)
            {
                child.StandardInput.WriteLine(command);
                return child.StandardOutput.ReadLineAsync(token).AsTask().GetAwaiter().GetResult() ?? "";
            }

            var line = await child.StandardOutput.ReadLineAsync(token);
            Check(long.TryParse(line, out var handle), "fixture handle");
            var owner = new WindowIdentity((nint)handle, child.Id, child.StartTime.ToUniversalTime().Ticks, executable);
            var source = new WindowsSource();
            Check(source.IsCurrent(owner), "fixture foreground");
            var scope = new Scope(owner, source, Console.WriteLine);
            var task = Guid.NewGuid();
            var gate = new ApprovalGate(task, new Deny(), TimeProvider.System);
            var controls = new Dictionary<string, LocalControl>();
            LocalControl? Resolve(BoundAction action) => controls.GetValueOrDefault(action.Target);
            var dispatcher = new ControlDispatcher(scope, stop, gate, Resolve);
            var initial = scope.Read();
            BoundAction Bind(Target target, InputRoute route)
            {
                var action = new BoundAction(Guid.NewGuid(), task, 1, owner, target.Reference, target.Bounds,
                    1, 1, Surface.Approved, true, true, route, new LocalNavigation());
                controls[target.Reference] = new LocalControl(target, action);
                return action;
            }

            var button = initial.Single(item => item.Role == ControlType.Button.Id);
            var image = initial.Single(item => item.Role == ControlType.Image.Id);
            var invoke = Bind(button, InputRoute.Invoke);
            var click = Bind(image, InputRoute.Click);
            Check(Query("count") == "0,0", "fixture baseline");
            var disarmed = new ControlDispatcher(scope, new StopGate(), gate, Resolve);
            var inactive = invoke with { Request = Guid.NewGuid() };
            Check(!await disarmed.ActivateAsync(inactive, token), "disarmed");
            Check(await dispatcher.ActivateAsync(invoke, token), "UIA invocation");
            Check(SpinWait.SpinUntil(() => Query("count") == "1,0", 2000), "one button event");
            Check(!await dispatcher.ActivateAsync(invoke, token), "replayed invocation");
            Check(await dispatcher.ActivateAsync(click, token), "image click");
            Check(SpinWait.SpinUntil(() => Query("count") == "1,1", 2000), "one image event");
            Check(!await dispatcher.ActivateAsync(click, token), "replayed click");

            var self = owner with { Pid = Environment.ProcessId };
            var own = new ControlDispatcher(new Scope(self, source), stop, gate, Resolve);
            var forged = invoke with { Request = Guid.NewGuid(), Owner = self };
            Check(!await own.ActivateAsync(forged, token), "self-target");
            var invalid = click with { Request = Guid.NewGuid(), Route = InputRoute.Invoke };
            Check(!await dispatcher.ActivateAsync(invalid, token), "wrong route");
            var stale = click with { Request = Guid.NewGuid(), Generation = 2 };
            Check(!await dispatcher.ActivateAsync(stale, token), "wrong generation");
            var layout = click with { Request = Guid.NewGuid(), Layout = 2 };
            Check(!await dispatcher.ActivateAsync(layout, token), "changed layout");
            Check(Query("move") == "moved", "fixture movement");
            Check(!await dispatcher.ActivateAsync(click with { Request = Guid.NewGuid() }, token), "stale");
            var moved = Bind(scope.Read().Single(item => item.Role == ControlType.Button.Id), InputRoute.Invoke);
            scope.SetBlocked([owner.Image]);
            Check(!await dispatcher.ActivateAsync(moved, token), "blocked image");
            scope.SetBlocked([]);
            var restored = Bind(scope.Read().Single(item => item.Role == ControlType.Button.Id), InputRoute.Invoke);
            Check(Query("hide") == "hidden", "hide fixture");
            Check(!await dispatcher.ActivateAsync(restored, token), "lost focus");
            Check(Query("count") == "1,1", "no additional effects");
            await EditTests.Run(scope, dispatcher, controls, task, Query, token);
            Check(Query("count") == "1,1", "edit isolation");
            await PointerTests.Run(scope, dispatcher, gate, controls, stop, task, Query, dual, token);
            Check(Query("count") == "1,1", "pointer isolation");
        }
        finally
        {
            if (!child.HasExited)
            {
                child.StandardInput.Close();
                Check(child.WaitForExit(5000), "fixture shutdown");
            }
        }
    }
}
