using System.Text.Json;
using Microsoft.JSInterop;
using PocketMonkey.Host.Components.State;

namespace PocketMonkey.Host.Components.Interop;

public sealed class BrowserInterop
{
    private readonly IJSRuntime js;
    private readonly OperationStatus status;

    public BrowserInterop(
        IJSRuntime js,
        OperationStatus status)
    {
        this.js = js ?? throw new ArgumentNullException(nameof(js));
        this.status = status ?? throw new ArgumentNullException(nameof(status));
    }

    public async Task<T> InvokeAsync<T>(string method, params object?[] args)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(method);
        ArgumentNullException.ThrowIfNull(args);

        try
        {
            return await js.InvokeAsync<T>("monkey." + method, args);
        }
        catch (JSDisconnectedException)
        {
            return default!;
        }
        catch (JSException)
        {
            status.Fail("auth.errors.unavailable");
            return default!;
        }
    }

    public async Task<JsonElement?> SendAsync(string path, object payload, string method = "POST")
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(path);
        ArgumentNullException.ThrowIfNull(payload);
        ArgumentException.ThrowIfNullOrWhiteSpace(method);

        status.Clear();

        try
        {
            var result = await js.InvokeAsync<JsonElement>("monkey.send", path, method, payload);

            if (result.GetProperty("ok").GetBoolean())
            {
                return result.GetProperty("body");
            }

            var code = result.GetProperty("code").GetString();
            if (path == "/api/auth/login" && code == "unauthorized")
            {
                code = "invalid_credentials";
            }

            if (path == "/api/setup/manager")
            {
                status.Fail(code switch
                {
                    "setup_unavailable" => "auth.setup.taken",

                    "invalid_username" => "auth.setup.invalidUsername",

                    "invalid_display_name" => "auth.setup.invalidDisplayName",

                    "invalid_password" => "auth.setup.invalidPassword",

                    _ => "auth.setup.saveFailed"
                });

                return null;
            }

            status.Fail(path.StartsWith("/api/accounts/") ? "accounts.errors." + code : "auth.errors." + code);
        }
        catch (JSException)
        {
            status.Fail(path == "/api/setup/manager" ? "auth.setup.saveFailed" : "auth.errors.unavailable");
        }

        return null;
    }
}
