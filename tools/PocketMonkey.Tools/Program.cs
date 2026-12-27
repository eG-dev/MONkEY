using System.Reflection;
using PocketMonkey.Tools;

var commands = Assembly.GetExecutingAssembly().GetTypes()
    .Where(type => !type.IsAbstract && type.IsAssignableTo(typeof(ICommand)))
    .Select(type => (ICommand)Activator.CreateInstance(type)!)
    .SelectMany(handler => handler.Names.Select(name => (name, handler)))
    .ToDictionary(pair => pair.name, pair => pair.handler, StringComparer.Ordinal);

if (args.Length == 0 || !commands.TryGetValue(args[0], out var command))
{
    Console.Error.WriteLine($"Choose a command from {string.Join(", ", commands.Keys.Order(StringComparer.Ordinal))}.");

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
