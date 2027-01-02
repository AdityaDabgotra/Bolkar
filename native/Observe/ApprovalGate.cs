using System.Globalization;
using System.Windows;

namespace Bolkar.Observe;

internal enum InputRoute { Unknown, Invoke, Click, Enter, Shortcut, Drag, Type, Scroll, Switch, Fixed }
internal enum Surface { Unknown, Approved, Protected, Blocked, Self, Password, Credential, Terminal }

internal abstract record Effect;
internal sealed record DeleteItem(string Path) : Effect;
internal sealed record SendMessage(string Recipient, string Body) : Effect;
internal sealed record Purchase(string Seller, string Item, string Currency, long MinorUnits) : Effect;
internal sealed record InstallPackage(string Package, string Publisher, string Version) : Effect;
internal sealed record RunCommand(string Executable, string Arguments) : Effect;
internal sealed record ChangeSetting(string Name, string Before, string After) : Effect;
internal enum EditKey { Unknown, SelectAll, End }
internal sealed record LocalShortcut(EditKey Key) : Effect;
internal sealed record LocalEdit(string Text) : Effect;
internal sealed record LocalNavigation : Effect;
internal sealed record LocalScroll(bool Down) : Effect;
internal sealed record LocalDrag(Target Destination) : Effect;
internal sealed record LocalSwitch(WindowIdentity From) : Effect;

// Only a trusted adapter can classify the cumulative effect of a proposed
// operation. No model, UIA name, renderer or IPC payload supplies this record.
internal sealed record BoundAction(Guid Request, Guid TaskId, long Generation, WindowIdentity Owner,
    string Target, Rect Bounds, long Layout, long Focus, Surface Surface, bool InScope, bool Act,
    InputRoute Route, Effect Effect);

internal sealed class ApprovalGate(Guid task, IConsent consent, TimeProvider clock)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(30);
    private readonly HashSet<Guid> consumed = [];
    private int busy;

    private static bool Plain(string? value) =>
        value is { Length: > 0 and <= 160 } && value.Trim() == value &&
        value.All(c => c is >= ' ' and <= '~' && c != '"');

    private static bool Eligible(BoundAction item)
    {
        var bounds = item.Bounds;
        return item.Request != Guid.Empty && item.Generation > 0 && item.Layout > 0 && item.Focus > 0 &&
            item.Act && item.InScope && item.Surface == Surface.Approved && item.Owner.Handle != 0 &&
            item.Owner.Pid > 0 && item.Owner.Started > 0 && Plain(item.Target) && Plain(item.Owner.Image) &&
            !bounds.IsEmpty && bounds.Width > 0 && bounds.Height > 0 &&
            double.IsFinite(bounds.X + bounds.Y + bounds.Width + bounds.Height) &&
            item.Route != InputRoute.Unknown && Enum.IsDefined(item.Route);
    }

    private static bool Local(BoundAction item) => item.Effect switch
    {
        LocalNavigation => item.Route is InputRoute.Invoke or InputRoute.Click,
        LocalScroll => item.Route == InputRoute.Scroll,
        LocalDrag drag => item.Route == InputRoute.Drag && drag.Destination.Reference != item.Target,
        LocalSwitch change => item.Route == InputRoute.Switch && change.From.Handle != item.Owner.Handle,
        LocalShortcut shortcut => item.Route == InputRoute.Shortcut &&
            shortcut.Key is EditKey.SelectAll or EditKey.End,
        LocalEdit edit => item.Route == InputRoute.Type && edit.Text is { Length: > 0 and <= 256 } &&
            !edit.Text.Any(char.IsControl),
        _ => false
    };

    internal static string? Preview(BoundAction item)
    {
        if (!Eligible(item) || item.Route == InputRoute.Type) return null;
        var detail = item.Effect switch
        {
            DeleteItem x when Plain(x.Path) => $"Delete \"{x.Path}\"",
            SendMessage x when Plain(x.Recipient) && Plain(x.Body) =>
                $"Send to \"{x.Recipient}\"\nMessage \"{x.Body}\"",
            Purchase x when Plain(x.Seller) && Plain(x.Item) && x.MinorUnits > 0 &&
                x.Currency is "USD" or "INR" or "EUR" or "GBP" =>
                $"Buy \"{x.Item}\" from \"{x.Seller}\"\nTotal {x.Currency} " +
                (x.MinorUnits / 100m).ToString("F2", CultureInfo.InvariantCulture),
            InstallPackage x when Plain(x.Package) && Plain(x.Publisher) && Plain(x.Version) =>
                $"Install \"{x.Package}\" version \"{x.Version}\" by \"{x.Publisher}\"",
            RunCommand x when item.Route == InputRoute.Fixed && Plain(x.Executable) && Plain(x.Arguments) =>
                $"Run \"{x.Executable}\"\nArguments \"{x.Arguments}\"",
            ChangeSetting x when Plain(x.Name) && Plain(x.Before) && Plain(x.After) =>
                $"Change \"{x.Name}\" from \"{x.Before}\" to \"{x.After}\"",
            _ => null
        };
        if (detail == null) return null;
        var summary = $"Bolkar requests one action\n{detail}\nApp \"{item.Owner.Image}\"\n" +
            $"Target \"{item.Target}\" via {item.Route}";
        return summary.Length <= 420 ? summary : null;
    }

    internal async Task<bool> DispatchAsync(BoundAction request, Func<BoundAction?> inspect,
        Func<BoundAction, bool> apply, CancellationToken stop)
    {
        if (Interlocked.Exchange(ref busy, 1) != 0) return false;
        try
        {
            stop.ThrowIfCancellationRequested();
            if (task == Guid.Empty || request.TaskId != task || !Eligible(request) ||
                consumed.Count >= 512 || !consumed.Add(request.Request) || inspect() != request) return false;

            var start = clock.GetTimestamp();
            if (!Local(request))
            {
                var preview = Preview(request);
                if (preview == null) return false;
                using var expiry = new CancellationTokenSource(Lifetime, clock);
                using var linked = CancellationTokenSource.CreateLinkedTokenSource(expiry.Token, stop);
                var approved = await consent.ConfirmAsync(preview, linked.Token).WaitAsync(linked.Token);
                if (!approved || linked.IsCancellationRequested) return false;
            }

            // Re-read task, owner, focus, display, target, policy and arguments.
            // Do not yield between the final check and the one synchronous effect.
            if (inspect() != request || clock.GetElapsedTime(start) >= Lifetime || stop.IsCancellationRequested)
                return false;
            return apply(request);
        }
        catch (Exception)
        {
            // An uncertain effect is already consumed and cannot be retried.
            return false;
        }
        finally
        {
            Volatile.Write(ref busy, 0);
        }
    }
}
