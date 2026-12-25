using Microsoft.AspNetCore.Identity;
using PocketMonkey.Host.Contracts.Users;
using PocketMonkey.Storage.Entities;
using PocketMonkey.Host.Identity;
using PocketMonkey.Host.Services;

namespace PocketMonkey.Host.Endpoints;

public static class UserEndpoints
{
    public static void MapUsers(this WebApplication app)
    {
        var management = app.MapGroup("/api/users")
            .RequireAuthorization(UserRole.Manager.ToIdentityName())
            .WithTags("Users");

        management.MapGet("", async (UserAdministration administration, CancellationToken cancellationToken) =>
            TypedResults.Ok(await administration.ListAsync(cancellationToken)));

        management.MapGet("/{id}/account-assignments", async Task<IResult> (
            string id,
            MemberAccountAssignments assignments,
            CancellationToken cancellationToken) =>
            {
                var result = await assignments.GetAsync(id, cancellationToken);
                return result.Error is null ? TypedResults.Ok(result.Response) : AssignmentError(result.Error);
            });

        management.MapPut("/{id}/account-assignments", async Task<IResult> (
            string id,
            UpdateMemberAccountAssignmentsRequest? request,
            MemberAccountAssignments assignments,
            CancellationToken cancellationToken) =>
            {
                var result = await assignments.ReplaceAsync(id, request, cancellationToken);
                return result.Error is null ? TypedResults.Ok(result.Response) : AssignmentError(result.Error);
            });

        management.MapPost("", async Task<IResult> (
            CreateUserRequest request,
            UserAdministration administration,
            UserManager<ApplicationUser> users,
            CancellationToken cancellationToken) =>
            {
                var temporaryPassword = TemporaryPassword.Generate();
                var error = await administration.CreateAsync(
                    request with { Password = temporaryPassword },
                    false,
                    cancellationToken);

                if (error is not null)
                {
                    return EndpointErrors.ToResult(error.Value);
                }

                var user = (await users.FindByNameAsync(request.Username.Trim()))!;

                return TypedResults.Created($"/api/users/{user.Id}", new CreatedUserResponse
                {
                    User = await administration.DescribeAsync(user),
                    TemporaryPassword = temporaryPassword
                });
            });

        management.MapPut("/{id}", async Task<IResult> (
            string id,
            UpdateUserRequest request,
            UserAdministration administration,
            CancellationToken cancellationToken) =>
            {
                var error = await administration.UpdateAsync(
                    id,
                    request,
                    cancellationToken);

                return error is null
                    ? TypedResults.NoContent()
                    : EndpointErrors.ToResult(error.Value);
            });

        management.MapPost("/{id}/password", async Task<IResult> (
            string id,
            UserAdministration administration,
            CancellationToken cancellationToken) =>
            {
                var temporaryPassword = TemporaryPassword.Generate();
                var error = await administration.ResetAsync(
                    id,
                    temporaryPassword,
                    false,
                    cancellationToken);

                return error is null
                    ? TypedResults.Ok(new TemporaryPasswordResponse { TemporaryPassword = temporaryPassword })
                    : EndpointErrors.ToResult(error.Value);
            });
    }

    private static IResult AssignmentError(string code) => TypedResults.Json(new { code }, statusCode: code switch
    {
        "not_found" => StatusCodes.Status404NotFound,
        "assignment_target_not_member" or "account_not_assignable" => StatusCodes.Status409Conflict,
        "invalid_account_assignments" => StatusCodes.Status400BadRequest,
        _ => throw new ArgumentOutOfRangeException(nameof(code), code, "Unsupported assignment error.")
    });
}