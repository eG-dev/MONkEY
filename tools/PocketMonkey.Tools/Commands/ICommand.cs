namespace PocketMonkey.Tools.Commands;

internal interface ICommand
{
    IEnumerable<string> Names { get; }

    int Run(string command, string[] args);
}
