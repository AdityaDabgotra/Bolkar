using System.Windows.Automation;
using Bolkar.Observe;

internal static class EditTests
{
    internal const string Sample = "नमस्ते · café · 🌐";

    private static void Check(bool value, string message)
    {
        if (!value) throw new InvalidOperationException(message);
    }

    private static void Interrupted()
    {
        for (uint partial = 0; partial < 4; partial++)
        {
            var held = new HashSet<ushort>();
            var stopped = false;
            uint Send(NativeInput.Stroke[] batch)
            {
                var accepted = stopped ? (uint)batch.Length : partial;
                foreach (var stroke in batch.Take((int)accepted))
                {
                    if (stroke.Up) held.Remove(stroke.Key);
                    else
                    {
                        Check(!stopped, "no further key presses");
                        held.Add(stroke.Key);
                    }
                }
                stopped = true;
                return accepted;
            }
            Check(!NativeInput.Chord(EditKey.SelectAll, () => !stopped, Send), "partial command");
            Check(held.Count == 0, "release after interruption");
        }
        var calls = 0;
        Check(!NativeInput.Chord(EditKey.End, () => false, _ => (uint)++calls) && calls == 0, "stale");
    }

    internal static async Task Run(Scope scope, ControlDispatcher dispatcher,
        Dictionary<string, LocalControl> controls, Guid task, Func<string, string> query, CancellationToken token)
    {
        Interrupted();
        Check(query("editor") == "ready", "show safe editor");
        await Task.Delay(180, token);
        var target = scope.Read().Single(item => item.Role == ControlType.Edit.Id);
        BoundAction Bind(Effect effect, Surface surface = Surface.Approved)
        {
            var route = effect is LocalEdit ? InputRoute.Type : InputRoute.Shortcut;
            var action = new BoundAction(Guid.NewGuid(), task, 2, scope.Owner, target.Reference, target.Bounds,
                1, 2, surface, true, true, route, effect);
            controls[target.Reference] = new LocalControl(target, action);
            return action;
        }

        var text = new LocalEdit(Sample);
        Check(!await dispatcher.EditAsync(Bind(text, Surface.Terminal), token), "terminal");
        Check(!await dispatcher.EditAsync(Bind(text, Surface.Password), token), "password metadata");
        Check(!await dispatcher.EditAsync(Bind(text), new CancellationToken(true)), "cancel");
        Check(!await dispatcher.EditAsync(Bind(new LocalEdit("line\n")), token), "control character");
        var unknown = new LocalShortcut(EditKey.Unknown);
        Check(!await dispatcher.EditAsync(Bind(unknown), token), "unknown combination");
        Check(query("changes") == "0,0", "no unauthorized edits");

        Check(await dispatcher.EditAsync(Bind(text), token), "Unicode write");
        Check(query("changes") == "1,0" && query("selection") != "different", "Unicode echo");
        var all = new LocalShortcut(EditKey.SelectAll);
        var end = new LocalShortcut(EditKey.End);
        Check(await dispatcher.EditAsync(Bind(all), token), "select shortcut");
        Check(SpinWait.SpinUntil(() => query("selection") == "all", 2000), "selection changed");
        Check(await dispatcher.EditAsync(Bind(end), token), "end shortcut");
        Check(SpinWait.SpinUntil(() => query("selection") == "end", 2000), "caret changed");

        Check(query("blur") == "blurred", "change keyboard focus");
        Check(!await dispatcher.EditAsync(Bind(text), token), "focus loss");
        Check(query("password") == "protected", "replace control");
        await Task.Delay(100, token);
        Check(scope.Read().Length == 0, "protected scope");
        Check(!await dispatcher.EditAsync(Bind(text), token), "password replacement");
        Check(query("changes") == "1,0", "one safe edit and zero protected writes");
        Console.WriteLine("Unicode and shortcut input fixture passed");
    }
}
