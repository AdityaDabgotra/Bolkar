namespace Bolkar.Stop;

internal static class Program
{
    public static int Main()
    {
        var gate = new StopGate();
        var input = Console.OpenStandardInput();
        var reader = new Thread(() =>
        {
            try
            {
                while (input.ReadByte() == 1) gate.Pulse();
            }
            catch (IOException) { }
            finally { gate.Disconnect(); }
        });
        reader.IsBackground = true;
        reader.Start();
        var result = gate.Run(() => Console.WriteLine("READY"), () => { });
        Console.WriteLine(result);
        return result == "CONFLICT" ? 2 : 0;
    }
}
