using PocketMonkey.Host.Identity;
using Microsoft.AspNetCore.Identity;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Contracts.Users;
using PocketMonkey.Storage.Entities;
using PocketMonkey.Host.Services;

namespace PocketMonkey.Host.Operations;

public static class OperatorCommands
{
    public static async Task<int> RunAsync(
        IServiceProvider services,
        string command,
        CancellationToken cancellationToken)
    {
        using var scope = services.CreateScope();
        var administration = scope.ServiceProvider.GetRequiredService<UserAdministration>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var settings = scope.ServiceProvider.GetRequiredService<InstanceSettings>();

        Console.WriteLine($"Data directory: {settings.DataPath}");
        Console.Write("Username: ");
        var username = Console.ReadLine() ?? string.Empty;

        Console.Write("Password: ");
        var (password, passwordTooLong) = ReadPassword();

        Console.Write("Confirm password: ");
        var (confirmation, confirmationTooLong) = ReadPassword();

        if (passwordTooLong || confirmationTooLong)
        {
            Console.WriteLine($"Password must contain 12 to {UserAdministration.MaximumPasswordLength} characters. No changes were made.");

            return 1;
        }

        if (!string.Equals(password, confirmation, StringComparison.Ordinal))
        {
            Console.WriteLine("Passwords do not match. No changes were made.");

            return 1;
        }

        UserAdministrationError? error;
        ApplicationUser? user;

        if (command == "bootstrap-manager")
        {
            user = new ApplicationUser { UserName = username.Trim() };
            error = await administration.CreateAsync(
                new CreateUserRequest
                {
                    Username = username,
                    DisplayName = username,
                    Password = password,
                    Role = UserRole.Manager
                },
                "host-operator",
                true,
                cancellationToken);
        }
        else
        {
            user = await users.FindByNameAsync(username);

            error = user is null
                ? UserAdministrationError.NotFound
                : await administration.ResetAsync(user.Id, password, "host-operator", true, cancellationToken);
        }

        if (error is null)
        {
            Console.WriteLine(command == "bootstrap-manager"
                ? "Manager created successfully. You can now sign in."
                : "Manager recovered successfully. Change the password at the next sign-in.");

            return 0;
        }

        if (error is UserAdministrationError.InvalidUser or UserAdministrationError.InvalidPassword && user is not null)
        {
            var passwordErrors = new List<string>();

            if (!UserAdministration.ValidPassword(password))
            {
                passwordErrors.Add($"Password must contain 12 to {UserAdministration.MaximumPasswordLength} characters.");
            }

            foreach (var validator in users.PasswordValidators)
            {
                var result = await validator.ValidateAsync(users, user, password);
                passwordErrors.AddRange(result.Errors
                    .Where(identityError => identityError.Code != "PasswordTooShort" || UserAdministration.ValidPassword(password))
                    .Select(identityError => identityError.Description));
            }

            if (passwordErrors.Count > 0)
            {
                Console.WriteLine("The password does not meet the requirements. No changes were made.");

                foreach (var passwordError in passwordErrors)
                {
                    Console.WriteLine(passwordError);
                }

                return 1;
            }
        }

        Console.WriteLine(error switch
        {
            UserAdministrationError.AlreadyInitialized => "A user already exists. Bootstrap is only available for a new instance.",

            UserAdministrationError.NotFound => "No Manager was found with that username. No changes were made.",

            UserAdministrationError.InvalidUser => "The username or user details are invalid or could not be saved. No changes were made.",

            UserAdministrationError.InvalidPassword => "The password could not be updated. No changes were made.",

            _ => $"The operation failed ({error.Value.ToCode()}). No changes were made."
        });

        return 1;
    }

    private static (string Value, bool TooLong) ReadPassword()
    {
        if (Console.IsInputRedirected)
        {
            return (Console.ReadLine() ?? string.Empty, false);
        }

        var password = new System.Text.StringBuilder();
        var overflow = 0;

        while (true)
        {
            var key = Console.ReadKey(true);

            if (key.Key == ConsoleKey.Enter)
            {
                Console.WriteLine();

                return (password.ToString(), overflow > 0);
            }

            if (key.Key == ConsoleKey.Backspace && overflow > 0)
            {
                overflow--;
            }
            else if (key.Key == ConsoleKey.Backspace && password.Length > 0)
            {
                password.Length--;
            }
            else if (!char.IsControl(key.KeyChar))
            {
                if (password.Length < UserAdministration.MaximumPasswordLength)
                {
                    password.Append(key.KeyChar);
                }
                else
                {
                    overflow++;
                }
            }
        }
    }
}