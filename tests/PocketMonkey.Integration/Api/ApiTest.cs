using System.Text.Json.Nodes;

namespace PocketMonkey.Integration.Api;

[TestClass]
public abstract class ApiTest
{
    protected AppInstance Instance { get; } = new();
    private protected ApiClient Client { get; private set; } = null!;
    private protected ApiClient Other { get; private set; } = null!;

    [TestInitialize]
    public async Task StartAsync()
    {
        await Instance.InitializeAsync();
        Client = new ApiClient(Instance.Origin);
        Other = new ApiClient(Instance.Origin);
    }

    [TestCleanup]
    public async Task StopAsync()
    {
        Client?.Dispose();
        Other?.Dispose();
        await Instance.DisposeAsync();
    }

    protected Task<JsonNode> ManagerAsync() => Client.LoginAsync(Instance.BootstrapManager());

    protected async Task<(string Id, Credentials Account)> AddUserAsync(string role, params string[] accounts)
    {
        var account = Credentials.Create("reader");
        var user = await Client.SendAsync("POST", "/api/users",
            new { username = account.Username, displayName = "Reader", role }, 201);
        var id = user["user"]!["id"]!.ToString();

        if (accounts.Length > 0)
        {
            var accountIds = accounts.Select(path => path.Split('/').Last()).ToArray();
            await Client.SendAsync("PUT", $"/api/users/{id}/account-assignments", new { accountIds });
        }

        var temporary = user["temporaryPassword"]!.ToString();
        await Other.LoginAsync(account with { Password = temporary });
        await Other.SendAsync("POST", "/api/auth/password",
            new { currentPassword = temporary, newPassword = account.Password }, 204);
        await Other.LoginAsync(account);

        return (id, account);
    }
}
