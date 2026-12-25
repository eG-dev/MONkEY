using RuntimeChecks.Tests;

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

if (args is ["first-manager-setup"])
{
    await FirstManagerSetupCheck.RunAsync();

    return;
}

if (args is ["member-account-assignments"])
{
    await MemberAccountAssignmentsCheck.RunAsync();

    return;
}

if (args is ["account-lifecycle"])
{
    await AccountPersistenceCheck.RunLifecycleAsync();

    return;
}

if (args is ["snapshot-version"])
{
    await FinancialRecoveryCheck.CheckSnapshotVersionsAsync();

    return;
}

if (args is ["financial-fixtures", var fixtureDirectory])
{
    await FinancialScenarioFixtures.WriteAsync(fixtureDirectory);

    return;
}

if (args is ["financial-recovery"])
{
    await FinancialRecoveryCheck.RunAsync();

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

if (args is ["allowance-execution"])
{
    await AllowanceExecutionCheck.RunAsync();

    return;
}

if (args is ["allowance-persistence"])
{
    await AllowancePersistenceCheck.RunAsync();

    return;
}

if (args is ["image-persistence"])
{
    await ImagePersistenceCheck.RunAsync();

    return;
}

if (args is ["ledger-persistence"])
{
    await LedgerPersistenceCheck.RunAsync();

    return;
}

if (args is ["account-persistence"])
{
    await AccountPersistenceCheck.RunAsync();

    return;
}

if (args is ["identity-upgrade"])
{
    await IdentityUpgradeCheck.RunAsync();

    return;
}

if (args is ["audit-trail-upgrade"])
{
    await AuditTrailRemovalUpgradeCheck.RunAsync();

    return;
}

if (args is ["expired-session"])
{
    SessionExpiryCheck.Run();

    return;
}

GlobalizationCheck.Run();