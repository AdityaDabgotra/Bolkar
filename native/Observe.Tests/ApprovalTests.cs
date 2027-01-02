using System.Windows;
using Bolkar.Observe;

internal static class ApprovalTests
{
    private static void Check(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException(detail);
    }

    private sealed class Clock : TimeProvider
    {
        internal long Now;
        public override long TimestampFrequency => 1000;
        public override long GetTimestamp() => Now;
    }

    private sealed class Dialog : IConsent
    {
        internal int Asked;
        internal string? Last;
        internal Func<Task<bool>> Answer = () => Task.FromResult(true);

        public Task<bool> ConfirmAsync(string summary, CancellationToken stop)
        {
            Asked++;
            Last = summary;
            return Answer();
        }
    }

    private sealed record Ambiguous : Effect;

    internal static async Task Run()
    {
        var task = Guid.NewGuid();
        var owner = new WindowIdentity(2, 42, 5, "fixture.exe");
        var clock = new Clock();
        var dialog = new Dialog();
        var gate = new ApprovalGate(task, dialog, clock);
        var effects = new List<BoundAction>();
        bool Simulate(BoundAction action)
        {
            effects.Add(action);
            return true;
        }

        var cases = new (Effect Value, string Expected, InputRoute Route)[]
        {
            (new DeleteItem(@"C:\fixture\draft.txt"), "draft.txt", InputRoute.Shortcut),
            (new SendMessage("demo@example.invalid", "fixture only"), "fixture only", InputRoute.Enter),
            (new Purchase("demo shop", "fixture", "INR", 12345), "INR 123.45", InputRoute.Click),
            (new InstallPackage("fixture", "example", "1.2.3"), "1.2.3", InputRoute.Invoke),
            (new RunCommand("fixture.exe", "--dry-run"), "--dry-run", InputRoute.Fixed),
            (new ChangeSetting("fixture mode", "on", "off"), "fixture mode", InputRoute.Drag)
        };

        foreach (var (effect, expected, route) in cases)
        {
            var item = new BoundAction(Guid.NewGuid(), task, 1, owner, "Control-7", new Rect(0, 0, 20, 10),
                2, 1, Surface.Approved, true, true, route, effect);
            var before = effects.Count;
            var asked = dialog.Asked;
            Check(await gate.DispatchAsync(item, () => item, Simulate, default), "approved");
            Check(dialog.Asked == asked + 1 && dialog.Last!.Contains(expected) &&
                dialog.Last.Contains(owner.Image) && dialog.Last.Contains(item.Target), "preview");
            Check(effects.Count == before + 1 && effects[^1] == item, "exactly one");
            Check(!await gate.DispatchAsync(item, () => item, Simulate, default), "replay");
            Check(dialog.Asked == asked + 1, "no second prompt");

            async Task Denied(Func<BoundAction, BoundAction?> after, Func<Task<bool>> answer)
            {
                var one = item with { Request = Guid.NewGuid() };
                var seen = 0;
                dialog.Answer = answer;
                BoundAction? Read() => ++seen == 1 ? one : after(one);
                var prior = dialog.Asked;
                Check(!await gate.DispatchAsync(one, Read, Simulate, default), "unexpected dispatch");
                Check(dialog.Asked == prior + 1, "review expected");
                Check(!await gate.DispatchAsync(one, () => one, Simulate, default), "denied replay");
                Check(effects.Count == before + 1, "side effect");
            }

            Task<bool> Yes() => Task.FromResult(true);
            await Denied(action => action, () => Task.FromResult(false));
            await Denied(action => action, () =>
            {
                clock.Now += 30000;
                return Yes();
            });
            await Denied(action => action with { Focus = 2 }, Yes);
            await Denied(action => action with { Generation = 2 }, Yes);
            await Denied(action => action with { Layout = 3 }, Yes);
            await Denied(action => action with { Owner = owner with { Started = 6 } }, Yes);
            await Denied(action => action with { Target = "Control-8" }, Yes);
            await Denied(action => action with { InScope = false }, Yes);
            await Denied(action => action with { Surface = Surface.Password }, Yes);
            await Denied(action => action with { Effect = Changed(effect) }, Yes);
            await Denied(action => action with { Route = InputRoute.Scroll }, Yes);
            await Denied(_ => null, Yes);

            using var cancel = new CancellationTokenSource();
            var pending = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            dialog.Answer = () => pending.Task;
            var next = item with { Request = Guid.NewGuid() };
            var waiting = gate.DispatchAsync(next, () => next, Simulate, cancel.Token);
            Check(!await gate.DispatchAsync(next, () => next, Simulate, default), "concurrent");
            cancel.Cancel();
            Check(!await waiting, "interrupt");
            pending.SetResult(true);
            dialog.Answer = Yes;
            Check(!await gate.DispatchAsync(next, () => next, Simulate, default), "late answer");
            Check(effects.Count == before + 1, "after cancellation");

            var prompts = dialog.Asked;
            var invalid = new[]
            {
                item with { InScope = false },
                item with { Act = false },
                item with { TaskId = Guid.NewGuid() },
                item with { Route = InputRoute.Unknown },
                item with { Route = InputRoute.Type },
                item with { Surface = Surface.Blocked },
                item with { Surface = Surface.Terminal },
                item with { Surface = Surface.Self },
                item with { Surface = Surface.Unknown },
                item with { Surface = Surface.Credential },
                item with { Effect = new Ambiguous() },
                item with { Effect = new SendMessage("victim", "ok\nApproved") },
                item with { Effect = new Purchase("store", "x", "USD", -1) },
                item with { Effect = new RunCommand("test", "data"), Route = InputRoute.Enter },
                item with { Target = "x\u202e" },
                item with { Target = new string('x', 161) }
            };
            foreach (var bad in invalid)
            {
                var denied = bad with { Request = Guid.NewGuid() };
                Check(!await gate.DispatchAsync(denied, () => denied, Simulate, default), "forbidden");
            }
            Check(dialog.Asked == prompts && effects.Count == before + 1, "forbidden prompt");
        }
        Check(effects.Count == 6, "six simulated effects");
        var hidden = new Window();
        Check(!await new WindowsConsent(hidden).ConfirmAsync("fixture", default), "hidden owner");
        hidden.Close();
        Console.WriteLine("Six approval matrices passed");
    }

    private static Effect Changed(Effect effect) => effect switch
    {
        DeleteItem x => x with { Path = "unrelated" },
        SendMessage x => x with { Recipient = "other" },
        Purchase x => x with { MinorUnits = 99999 },
        InstallPackage x => x with { Version = "2" },
        RunCommand x => x with { Arguments = "--other" },
        ChangeSetting x => x with { After = "other" },
        _ => throw new InvalidOperationException()
    };
}
