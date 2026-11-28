using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using PocketMonkey.Host.Contracts.Authentication;
using PocketMonkey.Host.Services;
using PocketMonkey.Storage;

namespace PocketMonkey.Host.Endpoints;

public static class FirstManagerSetupEndpoints
{
    public static void MapFirstManagerSetup(this WebApplication app)
    {
        var setup = app.MapGroup("/api/setup")
            .WithTags("Setup")
            .AllowAnonymous();

        setup.MapGet("", async (PocketMonkeyDbContext database, CancellationToken cancellationToken) =>
            TypedResults.Ok(new FirstManagerSetupStatus
            {
                SetupAvailable = !await database.Users.AnyAsync(cancellationToken)
            }))
            .WithSummary("Check whether first-Manager setup is available")
            .Produces<FirstManagerSetupStatus>();

        setup.MapPost("/manager", CreateAsync)
            .WithSummary("Create the first Manager")
            .RequireRateLimiting("setup")
            .Produces(StatusCodes.Status201Created)
            .Produces(StatusCodes.Status400BadRequest)
            .Produces(StatusCodes.Status409Conflict)
            .Produces(StatusCodes.Status429TooManyRequests)
            .Produces(StatusCodes.Status503ServiceUnavailable);
    }

    private static async Task<IResult> CreateAsync(
        FirstManagerSetupRequest request,
        UserAdministration administration,
        ILoggerFactory loggerFactory,
        CancellationToken cancellationToken)
    {
        try
        {
            var result = await administration.CreateFirstManagerAsync(request, cancellationToken);

            return result switch
            {
                null => TypedResults.StatusCode(StatusCodes.Status201Created),
                UserAdministrationError.AlreadyInitialized => Error("setup_unavailable", StatusCodes.Status409Conflict),
                UserAdministrationError.InvalidUsername => Error("invalid_username", StatusCodes.Status400BadRequest),
                UserAdministrationError.InvalidDisplayName => Error("invalid_display_name", StatusCodes.Status400BadRequest),
                UserAdministrationError.InvalidPassword => Error("invalid_password", StatusCodes.Status400BadRequest),
                _ => throw new InvalidOperationException($"Unexpected first-Manager setup result: {result}.")
            };
        }
        catch (SqliteException exception) when (exception.SqliteErrorCode is 5 or 6)
        {
            loggerFactory.CreateLogger("FirstManagerSetup").LogWarning(exception, "First-Manager setup encountered database contention.");

            return Error("setup_retry", StatusCodes.Status503ServiceUnavailable);
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqliteException { SqliteErrorCode: 5 or 6 })
        {
            loggerFactory.CreateLogger("FirstManagerSetup").LogWarning(exception, "First-Manager setup encountered database contention.");

            return Error("setup_retry", StatusCodes.Status503ServiceUnavailable);
        }
    }

    private static IResult Error(string code, int statusCode) => TypedResults.Json(new { code }, statusCode: statusCode);
}
