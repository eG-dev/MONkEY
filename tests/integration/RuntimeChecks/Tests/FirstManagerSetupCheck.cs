using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Contracts.Authentication;
using PocketMonkey.Host.Contracts.Users;
using PocketMonkey.Host.Identity;
using PocketMonkey.Host.Services;
using PocketMonkey.Storage;
using PocketMonkey.Storage.Entities;

namespace RuntimeChecks.Tests;

internal static class FirstManagerSetupCheck
{
    public static async Task RunAsync()
    {
        var root = Path.Combine(Path.GetTempPath(), $"first-manager-{Guid.NewGuid():N}");
        Directory.CreateDirectory(root);
        var settings = new InstanceSettings { DataPath = root, Timezone = "UTC", DefaultLocale = "en-US" };
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton(settings);
        services.AddDbContext<PocketMonkeyDbContext>(options => options.UseSqlite(settings.ConnectionString));
        services.AddLocalIdentity(true);

        try
        {
            await using var provider = services.BuildServiceProvider();
            await using var scope = provider.CreateAsyncScope();
            var database = scope.ServiceProvider.GetRequiredService<PocketMonkeyDbContext>();
            var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
            await database.Database.MigrateAsync();
            Require((await roles.CreateAsync(new IdentityRole("Manager"))).Succeeded, "create Manager role");
            Require((await roles.CreateAsync(new IdentityRole("Member"))).Succeeded, "create Member role");

            var request = new FirstManagerSetupRequest { Username = "web", DisplayName = "Web", Password = "Strong-Password1" };
            await database.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER RejectBootstrapAudit BEFORE INSERT ON AuditEvents BEGIN SELECT RAISE(ABORT, 'fixture failure'); END;");

            try
            {
                await scope.ServiceProvider.GetRequiredService<UserAdministration>().CreateFirstManagerAsync(request, default);
                throw new InvalidOperationException("Bootstrap should fail when audit insertion fails.");
            }
            catch (DbUpdateException)
            {
            }

            database.ChangeTracker.Clear();
            Require(!await database.Users.AnyAsync(), "failed audit rolls back user");
            Require(!await database.UserRoles.AnyAsync(), "failed audit rolls back role");
            Require(!await database.AuditEvents.AnyAsync(), "failed audit leaves no event");
            await database.Database.ExecuteSqlRawAsync("DROP TRIGGER RejectBootstrapAudit;");

            async Task<UserAdministrationError?> CreateAsync(bool web)
            {
                await using var raceScope = provider.CreateAsyncScope();
                var administration = raceScope.ServiceProvider.GetRequiredService<UserAdministration>();

                return web
                    ? await administration.CreateFirstManagerAsync(request, default)
                    : await administration.CreateAsync(
                        new CreateUserRequest { Username = "host", DisplayName = "Host", Password = "Strong-Password1", Role = UserRole.Manager },
                        "operator", true, default);
            }

            var results = await Task.WhenAll(Task.Run(() => CreateAsync(true)), Task.Run(() => CreateAsync(false)));
            Require(results.Count(result => result is null) == 1, "exactly one bootstrap succeeds");
            Require(results.Count(result => result == UserAdministrationError.AlreadyInitialized) == 1, "loser sees initialized state");
            database.ChangeTracker.Clear();
            Require(await database.Users.CountAsync() == 1, "one persisted user");
            Require(await database.UserRoles.CountAsync() == 1, "one persisted role");
            Require(await database.AuditEvents.CountAsync(audit => audit.Action == "manager_bootstrapped") == 1, "one persisted bootstrap audit");

            var result = await scope.ServiceProvider.GetRequiredService<UserAdministration>().CreateFirstManagerAsync(
                new FirstManagerSetupRequest(), default);
            Require(result == UserAdministrationError.AlreadyInitialized, "initialized state takes priority over invalid input");
            Console.WriteLine("PASS: first-Manager rollback and web/host concurrency");
        }
        finally
        {
            Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
            Directory.Delete(root, true);
        }
    }

    private static void Require(bool condition, string description)
    {
        if (!condition)
        {
            throw new InvalidOperationException($"Failed: {description}");
        }
    }
}
