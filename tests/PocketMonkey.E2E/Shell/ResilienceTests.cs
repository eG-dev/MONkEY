namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class ResilienceTests : WorkflowTest
{
    [TestMethod]
    public async Task SetupRecoversAfterRestart()
    {
        await Page.GotoAsync("/");
        await Expect(Page.Locator("#setup-submit")).ToBeEnabledAsync();

        Docker("stop", Container);
        Assert.AreEqual("false", Docker("inspect", "--format", "{{.State.Running}}", Container));

        await StartAsync();
        await Page.ReloadAsync();
        await Expect(Page.Locator("#setup-submit")).ToBeEnabledAsync();
    }
}
