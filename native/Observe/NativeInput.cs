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
        [FieldOffset(8)] public ushort Key;
        [FieldOffset(12)] public uint KeyFlags;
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

    private static readonly object PointerLock = new();
    private static bool holding;

    internal static bool Press(StopGate stop, CancellationToken token)
    {
        lock (PointerLock)
        {
            if (holding || token.IsCancellationRequested || !stop.Armed || !Environment.Is64BitProcess)
                return false;
            holding = SendInput(1, [new Input { MouseFlags = 2 }], Marshal.SizeOf<Input>()) == 1;
            return holding;
        }
    }

    [DllImport("user32.dll")]
    private static extern bool SetCursorPos(int x, int y);

    internal static bool MoveHeld(StopGate stop, CancellationToken token, int x, int y)
    {
        lock (PointerLock)
        {
            return holding && stop.Armed && !token.IsCancellationRequested && SetCursorPos(x, y);
        }
    }

    internal static bool ReleasePointer()
    {
        lock (PointerLock)
        {
            if (!holding) return false;
            holding = SendInput(1, [new Input { MouseFlags = 4 }], Marshal.SizeOf<Input>()) != 1;
            return !holding;
        }
    }

    internal readonly record struct Stroke(ushort Key, bool Up, bool Extended = false);

    private static uint Keys(Stroke[] strokes)
    {
        var inputs = strokes.Select(stroke => new Input
        {
            Kind = 1,
            Key = stroke.Key,
            KeyFlags = (stroke.Up ? 2u : 0u) | (stroke.Extended ? 1u : 0u)
        }).ToArray();
        return SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<Input>());
    }

    internal static bool Shortcut(EditKey command, Func<bool> current) => Chord(command, current, Keys);

    internal static bool Chord(EditKey command, Func<bool> current, Func<Stroke[], uint> send)
    {
        if (!Environment.Is64BitProcess || command is not (EditKey.SelectAll or EditKey.End)) return false;
        var ctrl = new Stroke(0x11, false);
        var key = command == EditKey.SelectAll ? new Stroke(0x41, false) : new Stroke(0x23, false, true);
        var lift = key with { Up = true };
        var release = ctrl with { Up = true };
        // A single OS batch is balanced. Never retry a partially delivered command.
        if (!current()) return false;
        var sent = send([ctrl, key, lift, release]);
        if (sent == 4) return true;
        if (sent == 2) send([lift]);
        if (sent is > 0 and < 4) send([release]);
        return false;
    }

    [DllImport("user32.dll")]
    private static extern uint SendInput(uint count, Input[] inputs, int size);
}
