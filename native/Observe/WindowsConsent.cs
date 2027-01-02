using System.Windows;
using System.Windows.Interop;
using Windows.Security.Credentials.UI;

namespace Bolkar.Observe;

internal interface IConsent
{
    Task<bool> ConfirmAsync(string summary, CancellationToken stop);
}

// Created inside the native worker with its own window. No renderer handler,
// simulated approval message or application password input exists here.
internal sealed class WindowsConsent(Window owner) : IConsent
{
    public async Task<bool> ConfirmAsync(string summary, CancellationToken stop)
    {
        if (stop.IsCancellationRequested || !owner.Dispatcher.CheckAccess() ||
            !owner.IsVisible || summary.Length is < 1 or > 420) return false;
        var handle = new WindowInteropHelper(owner).Handle;
        if (handle == 0) return false;
        try
        {
            var available = await UserConsentVerifier.CheckAvailabilityAsync().AsTask(stop);
            if (available != UserConsentVerifierAvailability.Available || stop.IsCancellationRequested ||
                !owner.IsVisible || new WindowInteropHelper(owner).Handle != handle) return false;
            var result = await UserConsentVerifierInterop
                .RequestVerificationForWindowAsync(handle, summary).AsTask(stop);
            return result == UserConsentVerificationResult.Verified && !stop.IsCancellationRequested;
        }
        catch (Exception)
        {
            return false;
        }
    }
}
