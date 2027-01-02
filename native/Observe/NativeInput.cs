using System.Runtime.InteropServices;
using Bolkar.Stop;

namespace Bolkar.Observe;

internal static class NativeInput
{
    // INPUT and its MOUSEINPUT union on the supported Windows x64 target.
    [StructLayout(LayoutKind.Explicit, Size = 40)]
    private struct Input
    {
        [FieldOffset(0)] public uint Kind;
        [FieldOffset(20)] public uint MouseFlags;
    }

    internal static bool Click(StopGate stop, CancellationToken token)
    {
        var down = new Input { MouseFlags = 0x0002 };
        var up = new Input { MouseFlags = 0x0004 };
        if (!Environment.Is64BitProcess || token.IsCancellationRequested || !stop.Armed) return false;
        var sent = SendInput(2, [down, up], Marshal.SizeOf<Input>());
        if (sent == 1) SendInput(1, [up], Marshal.SizeOf<Input>());
        return sent == 2;
    }

    [DllImport("user32.dll")]
    private static extern uint SendInput(uint count, Input[] inputs, int size);
}
