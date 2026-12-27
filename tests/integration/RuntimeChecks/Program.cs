using RuntimeChecks.Tests;

if (args is ["local-scenario", var scenario])
{
    try
    {
        await LocalScenario.RunAsync(scenario);
    }
    catch (Exception error)
    {
        Console.Error.WriteLine($"Local scenario failed. {error.Message}");
        Environment.ExitCode = 1;
    }

    return;
}

if (args is ["setup-state"])
{
    await SetupDatabaseFixture.PrintStateAsync();

    return;
}

if (args is ["setup-lock"])
{
    await SetupDatabaseFixture.HoldWriteLockAsync();

    return;
}

if (args is ["write-failure", var operation])
{
    await WriteFailureFixture.ConfigureAsync(operation);

    return;
}

if (args is ["financial-fixtures", var fixtureDirectory])
{
    await FinancialScenarioFixtures.WriteAsync(fixtureDirectory);

    return;
}

if (args is ["financial-recovery", var recoveryFixtures])
{
    await FinancialRecoveryCheck.RunAsync(recoveryFixtures);

    return;
}

if (args is ["retention-fixture", var retentionPath, var retentionAccount])
{
    await LedgerPersistenceCheck.ConfigureRetentionFixtureAsync(retentionPath, retentionAccount);

    return;
}

if (args is ["allowance-fixture", var path, var accountId, var mode])
{
    await AllowanceExecutionCheck.ConfigureFixtureAsync(path, accountId, mode);

    return;
}

if (args is ["expired-session"])
{
    SessionExpiryCheck.Run();

    return;
}

if (args is ["globalization"])
{
    GlobalizationCheck.Run();

    return;
}

throw new ArgumentException("Unknown test fixture command.");