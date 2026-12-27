using PocketMonkey.Tools.Commands;
using PocketMonkey.Tools.ConsoleApplication;

var dispatcher = new CommandDispatcher();

if (args.Length == 0 && !Console.IsInputRedirected && !Console.IsOutputRedirected)
{
    return new InteractiveMenu(dispatcher).Run();
}

return dispatcher.Run(args);
