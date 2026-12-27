using System.Reflection;

namespace PocketMonkey.Tools.Commands;

internal sealed class CommandDispatcher
{
    private readonly Dictionary<string, ICommand> commands = Assembly.GetExecutingAssembly().GetTypes()
        .Where(type => !type.IsAbstract && type.IsAssignableTo(typeof(ICommand)))
        .Select(type => (ICommand)Activator.CreateInstance(type)!)
        .SelectMany(handler => handler.Names.Select(name => (name, handler)))
        .ToDictionary(pair => pair.name, pair => pair.handler, StringComparer.Ordinal);

    public int Run(string[] args)
    {
        if (args is ["--help"] or ["-h"])
        {
            WriteHelp(Console.Out);
            return 0;
        }

        if (args.Length == 0 || !commands.TryGetValue(args[0], out var command))
        {
            WriteHelp(Console.Error);
            return 2;
        }

        try
        {
            return command.Run(args[0], args[1..]);
        }
        catch (Exception error)
        {
            Console.Error.WriteLine($"{args[0]} failed. {error.Message}");
            return 1;
        }
    }

    private void WriteHelp(TextWriter output)
    {
        output.WriteLine("Run without arguments in a terminal to open the interactive menu.");
        output.WriteLine($"Available commands: {string.Join(", ", commands.Keys.Order(StringComparer.Ordinal))}");
    }
}
