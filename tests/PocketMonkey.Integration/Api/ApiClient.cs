using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace PocketMonkey.Integration.Api;

internal sealed class ApiClient : IDisposable
{
    private readonly CookieContainer cookies = new();

    public HttpClient Http { get; }

    public ApiClient(string origin)
    {
        var address = new Uri(origin);

        if (!address.IsLoopback || address.Scheme != Uri.UriSchemeHttps)
        {
            throw new ArgumentException("Expected a loopback HTTPS test fixture.", nameof(origin));
        }

        Http = new HttpClient(new HttpClientHandler
        {
            CookieContainer = cookies,
            UseProxy = false,
            AllowAutoRedirect = false,
            ServerCertificateCustomValidationCallback = (request, _, _, _) =>
                request.RequestUri?.GetLeftPart(UriPartial.Authority) == origin
        }) { BaseAddress = address };

        Http.DefaultRequestHeaders.AcceptLanguage.ParseAdd("en-US");
    }

    public string Session => cookies.GetCookies(Http.BaseAddress!)["__Host-monkey-session"]!.Value;

    public Task<JsonNode> GetAsync(string path, int status = 200) =>
        SendAsync("GET", path, null, status);

    public async Task<HttpResponseMessage> WriteAsync(string method, string path, object? data, string? token = null)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), path);

        if (data != null)
        {
            request.Content = JsonContent.Create(data);
        }

        request.Headers.Add("X-Monkey-CSRF", token ?? (await GetAsync("/api/auth/csrf"))["token"]!.GetValue<string>());

        return await Http.SendAsync(request);
    }

    public async Task<JsonNode> SendAsync(string method, string path, object? data = null, int status = 200, string? code = null)
    {
        using var response = method == "GET"
            ? await Http.GetAsync(path)
            : await WriteAsync(method, path, data);

        var body = await response.Content.ReadAsStringAsync();
        Assert.AreEqual(status, (int)response.StatusCode, $"{method} {path}");

        var result = body.Length == 0 || response.Content.Headers.ContentType?.MediaType == "text/plain"
            ? new JsonObject()
            : JsonNode.Parse(body)!;

        if (code != null)
        {
            Assert.AreEqual(code, result["code"]?.ToString(), path);
        }

        return result;
    }

    public Task<JsonNode> LoginAsync(Credentials account, int status = 200) =>
        SendAsync("POST", "/api/auth/login", account, status);

    public async Task<string> AccountAsync(string name, string? opening = null)
    {
        var account = await SendAsync("POST", "/api/accounts", new { name }, 201);
        var path = $"/api/accounts/{account["id"]}";

        if (opening != null)
        {
            await SendAsync("POST", $"{path}/opening", new { amount = opening, idempotencyKey = Guid.NewGuid() });
        }

        return path;
    }

    public void Dispose() => Http.Dispose();
}
