using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Windows;
using System.Windows.Controls;

namespace Bolkar.Vault;

internal static class Program
{
    private const int MaxKey = 2048;
    private const int Missing = 1168;

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length != 0 || !Console.IsInputRedirected || !Console.IsOutputRedirected) return 1;
        var frame = new byte[4096];
        try
        {
            using var input = Console.OpenStandardInput();
            var count = input.ReadAtLeast(frame, frame.Length, throwOnEndOfStream: false);
            if (count < 5 || count == frame.Length) return 1;
            var end = Array.IndexOf(frame, (byte)10, 1, count - 1);
            if (end < 2 || end > 1025) return 1;
            var scope = frame.AsSpan(1, end - 1);
            if (scope.ContainsAnyExceptInRange((byte)33, (byte)126)) return 1;
            var name = "Bolkar/provider/v1/" + Convert.ToHexString(SHA256.HashData(scope));
            var data = frame.AsSpan(end + 1, count - end - 1);
#if VAULT_FIXTURE
            if (frame[0] == 'T' && scope.StartsWith("test/"u8)) return Save(name, data);
#endif
            if (!data.IsEmpty) return 1;
            return frame[0] switch
            {
                (byte)'P' => Prompt(name, Encoding.ASCII.GetString(scope)),
                (byte)'R' => Read(name),
                (byte)'D' => CredDeleteW(name, 1, 0) || Marshal.GetLastWin32Error() == Missing ? 0 : 1,
                _ => 1
            };
        }
        catch (Exception)
        {
            return 1;
        }
        finally
        {
            CryptographicOperations.ZeroMemory(frame);
        }
    }

    private static int Prompt(string name, string scope)
    {
        var field = new PasswordBox { MaxLength = MaxKey, Margin = new Thickness(0, 12, 0, 12) };
        var save = new Button { Content = "Save key", IsDefault = true, MinHeight = 32 };
        var dialog = new Window
        {
            Title = "Bolkar · Windows Credential Manager",
            Width = 520,
            SizeToContent = SizeToContent.Height,
            ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterScreen,
            Content = new StackPanel
            {
                Margin = new Thickness(24),
                Children =
                {
                    new TextBlock { Text = "API key for " + scope, TextWrapping = TextWrapping.Wrap },
                    field,
                    save
                }
            }
        };
        save.Click += (_, _) => dialog.DialogResult = true;
        if (dialog.ShowDialog() != true) return 2;
        using var secret = field.SecurePassword;
        field.Clear();
        var ptr = Marshal.SecureStringToGlobalAllocUnicode(secret);
        var bytes = new byte[secret.Length];
        try
        {
            for (var i = 0; i < bytes.Length; i++)
                bytes[i] = checked((byte)Marshal.ReadInt16(ptr, i * 2));
            return Save(name, bytes);
        }
        finally
        {
            Marshal.ZeroFreeGlobalAllocUnicode(ptr);
            CryptographicOperations.ZeroMemory(bytes);
        }
    }

    private static int Save(string name, ReadOnlySpan<byte> secret)
    {
        if (secret.Length is < 1 or > MaxKey || secret.ContainsAnyExceptInRange((byte)33, (byte)126)) return 1;
        var blob = Marshal.AllocHGlobal(secret.Length);
        try
        {
            for (var i = 0; i < secret.Length; i++) Marshal.WriteByte(blob, i, secret[i]);
            var credential = new Credential
            {
                Type = 1,
                Target = name,
                Size = secret.Length,
                Blob = blob,
                Persist = 2,
                User = "Bolkar"
            };
            return CredWriteW(ref credential, 0) ? 0 : 1;
        }
        finally
        {
            Clear(blob, secret.Length);
            Marshal.FreeHGlobal(blob);
        }
    }

    private static int Read(string name)
    {
        if (!CredReadW(name, 1, 0, out var pointer))
            return Marshal.GetLastWin32Error() == Missing ? 3 : 1;
        try
        {
            var item = Marshal.PtrToStructure<Credential>(pointer);
            if (item.Blob == 0 || item.Size is < 1 or > MaxKey) return 1;
            var secret = new byte[item.Size];
            try
            {
                Marshal.Copy(item.Blob, secret, 0, secret.Length);
                if (secret.AsSpan().ContainsAnyExceptInRange((byte)33, (byte)126)) return 1;
                using var output = Console.OpenStandardOutput();
                output.Write(secret);
                return 0;
            }
            finally
            {
                Clear(item.Blob, item.Size);
                CryptographicOperations.ZeroMemory(secret);
            }
        }
        finally
        {
            CredFree(pointer);
        }
    }

    private static void Clear(nint address, int count)
    {
        for (var i = 0; i < count; i++) Marshal.WriteByte(address, i, 0);
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Credential
    {
        public uint Flags, Type;
        public string? Target, Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME Written;
        public int Size;
        public nint Blob;
        public uint Persist, Count;
        public nint Attributes, Alias;
        public string? User;
    }

    [DllImport("advapi32.dll", ExactSpelling = true, SetLastError = true)]
    private static extern bool CredWriteW(ref Credential item, uint flags);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern bool CredReadW(string name, uint type, uint flags, out nint pointer);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    private static extern bool CredDeleteW(string name, uint type, uint flags);
    [DllImport("advapi32.dll", ExactSpelling = true)]
    private static extern void CredFree(nint item);
}
