using System.Net.Http.Json;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class UserTests : ApiTest
{
    [TestMethod]
    public async Task RolesAndPreferencesHaveStableValidationErrors()
    {
        var manager = await ManagerAsync();
        var path = $"/api/users/{manager["id"]}";

        foreach (var role in new object?[] { "Unknown", "manager", "member", "0", "1", "Manager,Member", null, 0, 1 })
        {
            var code = role is int ? null : "invalid_user";
            await Client.SendAsync("POST", "/api/users", new { username = "invalid", displayName = "Invalid", role }, 400, code);
            await Client.SendAsync("PUT", path, new { displayName = "Invalid", role, isActive = true }, 400, code);
        }

        var update = new { displayName = "Manager", role = "Member", isActive = true };
        await Client.SendAsync("PUT", "/api/auth/language", new { language = "fr" }, 400, "invalid_language");
        await Client.SendAsync("PUT", "/api/auth/theme", new { theme = "blue" }, 400, "invalid_theme");
        await Client.SendAsync("PUT", "/api/users/missing", update, 404, "not_found");
        await Client.SendAsync("POST", "/api/users/missing/password", new { }, 404, "not_found");
        await Client.SendAsync("PUT", path, update, 409, "last_manager");

        var supplied = Credentials.Create("default-role");
        var created = await Client.SendAsync("POST", "/api/users",
            new { supplied.Username, displayName = "Default role", supplied.Password }, 201);
        var generated = created["temporaryPassword"]!.ToString();

        Assert.AreEqual("Member", created["user"]!["role"]!.ToString());
        Assert.AreNotEqual(supplied.Password, generated);
        await Other.LoginAsync(supplied, 401);
        Assert.IsTrue((await Other.LoginAsync(supplied with { Password = generated }))["mustChangePassword"]!.GetValue<bool>());
    }

    [TestMethod]
    public async Task SimultaneousDemotionsLeaveOneActiveManager()
    {
        var first = await ManagerAsync();
        var (second, _) = await AddUserAsync("Manager");
        var data = new { displayName = "Former manager", role = "Member", isActive = true };

        var responses = await Task.WhenAll(
            Client.WriteAsync("PUT", $"/api/users/{first["id"]}", data),
            Other.WriteAsync("PUT", $"/api/users/{second}", data));

        CollectionAssert.AreEquivalent(new[] { 204, 409 }, responses.Select(item => (int)item.StatusCode).ToArray());
        var failed = responses.Single(item => (int)item.StatusCode == 409);
        var error = await failed.Content.ReadFromJsonAsync<JsonElement>();
        Assert.AreEqual("last_manager", error.GetProperty("code").GetString());
    }
}
