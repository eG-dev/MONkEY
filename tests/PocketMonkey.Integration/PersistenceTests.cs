using RuntimeChecks.Tests;

[assembly: DoNotParallelize]

namespace PocketMonkey.Integration;

[TestClass]
[TestCategory("Persistence")]
public sealed class PersistenceTests
{
    [TestMethod]
    public Task LocalDevelopmentScenarios() => LocalScenarioCheck.RunAsync();

    [TestMethod]
    public Task FirstManagerSetup() => FirstManagerSetupCheck.RunAsync();

    [TestMethod]
    public Task AssignmentConstraints() => MemberAccountAssignmentsCheck.RunAsync();

    [TestMethod]
    public Task AccountLifecycle() => AccountPersistenceCheck.RunLifecycleAsync();

    [TestMethod]
    public Task AccountConstraints() => AccountPersistenceCheck.RunAsync();

    [TestMethod]
    public Task AllowanceExecution() => AllowanceExecutionCheck.RunAsync();

    [TestMethod]
    public Task AllowanceRevisions() => AllowancePersistenceCheck.RunAsync();

    [TestMethod]
    public Task LedgerTransactions() => LedgerPersistenceCheck.RunAsync();

    [TestMethod]
    public Task ImageRecovery() => ImagePersistenceCheck.RunAsync();

    [TestMethod]
    public Task IdentityUpgrade() => IdentityUpgradeCheck.RunAsync();

    [TestMethod]
    public Task AuditTrailRemoval() => AuditTrailRemovalUpgradeCheck.RunAsync();

    [TestMethod]
    public Task SnapshotVersions() => FinancialRecoveryCheck.CheckSnapshotVersionsAsync();

    [TestMethod]
    public Task FinancialRecovery() => FinancialRecoveryCheck.RunAsync();
}
