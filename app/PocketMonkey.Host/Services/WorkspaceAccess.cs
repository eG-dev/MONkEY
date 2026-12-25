using System.Security.Claims;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using PocketMonkey.Host.Components.Localization;
using PocketMonkey.Host.Components.State;
using PocketMonkey.Host.Contracts.Authentication;
using PocketMonkey.Host.Identity;
using PocketMonkey.Storage;
using PocketMonkey.Storage.Entities;

namespace PocketMonkey.Host.Services;

public sealed class WorkspaceAccess
{
    private readonly IServiceScopeFactory scopes;
    private readonly NavigationManager navigation;
    private readonly DisplayText text;
    private readonly OperationStatus status;
    private readonly ILogger<WorkspaceAccess> logger;

    public WorkspaceAccess(
        IServiceScopeFactory scopes,
        NavigationManager navigation,
        DisplayText text,
        OperationStatus status,
        ILogger<WorkspaceAccess> logger)
    {
        this.scopes = scopes ?? throw new ArgumentNullException(nameof(scopes));
        this.navigation = navigation ?? throw new ArgumentNullException(nameof(navigation));
        this.text = text ?? throw new ArgumentNullException(nameof(text));
        this.status = status ?? throw new ArgumentNullException(nameof(status));
        this.logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    private ClaimsPrincipal principal = new();
    private bool initialized;

    public SessionResponse? User { get; private set; }
    public bool Manager => User?.Role == UserRole.Manager;
    public bool Setup { get; set; }

    public async Task InitializeAsync(string language, ClaimsPrincipal identity)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(language);
        ArgumentNullException.ThrowIfNull(identity);

        principal = identity;

        if (initialized)
        {
            return;
        }

        await using var scope = scopes.CreateAsyncScope();
        var services = scope.ServiceProvider;


        if (identity.Identity?.IsAuthenticated == true)
        {
            var account = await services
                .GetRequiredService<SignInManager<ApplicationUser>>()
                .ValidateSecurityStampAsync(identity);

            if (account?.IsActive == true)
            {
                User = await services
                    .GetRequiredService<UserAdministration>()
                    .DescribeAsync(account);
            }
        }

        Setup = User is null && !await services
            .GetRequiredService<PocketMonkeyDbContext>()
            .Users.AnyAsync();
        text.Language = User?.Language ?? language;
        initialized = true;
    }

    // Every operation checks the current Identity state in a new scope. A circuit can outlive a role change.
    public async Task ExecuteAsync(Func<IServiceProvider, SessionResponse, Task> action, bool managerOnly = true)
    {
        ArgumentNullException.ThrowIfNull(action);

        if (status.Busy)
        {
            return;
        }

        status.Busy = true;
        status.Clear();

        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var services = scope.ServiceProvider;
            var account = await services
                .GetRequiredService<SignInManager<ApplicationUser>>()
                .ValidateSecurityStampAsync(principal);

            if (account?.IsActive != true || account.MustChangePassword || account.Id != User?.Id)
            {
                navigation.Refresh(true);
                return;
            }

            var current = await services
                .GetRequiredService<UserAdministration>()
                .DescribeAsync(account);

            if (current.Role != User.Role || (managerOnly && current.Role != UserRole.Manager))
            {
                status.Fail("auth.errors.forbidden");
                return;
            }

            await action(services, current);
        }
        catch (Exception ex) when (ex is not NavigationException)
        {
            logger.LogError(ex, "Workspace operation failed");
            status.Fail("accounts.errors.unavailable");
        }
        finally
        {
            status.Busy = false;
        }
    }
}
