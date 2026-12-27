using System.Security.Cryptography;
using System.Xml.Linq;
using System.Text.Json.Nodes;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class BuildMetadataTests : ApiTest
{
    [TestMethod]
    public async Task LabelsLicensesAndInventoryMatchBuildInputs()
    {
        var metadata = await Client.GetAsync("/about/build-info.json");
        var labels = JsonNode.Parse(Containers.Docker("inspect", Instance.Container, "--format", "{{json .Config.Labels}}"))!;
        var version = XDocument.Load(Path.Combine(Containers.Root, "Directory.Build.props")).Descendants("VersionPrefix").Single().Value;
        Assert.AreEqual(1, metadata["schemaVersion"]!.GetValue<int>());
        Assert.AreEqual(version, metadata["version"]!.ToString());
        Assert.AreEqual(version, labels["org.opencontainers.image.version"]!.ToString());
        Assert.AreEqual(metadata["revision"]?.ToString() ?? "unavailable", labels["org.opencontainers.image.revision"]!.ToString());
        Assert.AreEqual(metadata["kind"]!.ToString(), labels["org.pocketmonkey.build.kind"]!.ToString());
        Assert.AreEqual(metadata["dirty"]!.ToJsonString(), labels["org.pocketmonkey.build.dirty"]!.ToString());
        Assert.AreEqual(metadata["repositoryUrl"]?.ToString() ?? "", labels["org.opencontainers.image.source"]!.ToString());

        var notices = await Client.GetAsync("/about/third-party.json");
        var sbom = JsonNode.Parse(File.ReadAllText(Path.Combine(Containers.Root, "notices", "dependency-graph.spdx.json")))!;
        var roots = sbom["relationships"]!.AsArray()
            .Where(item => item!["spdxElementId"]!.ToString() == "SPDXRef-DOCUMENT" && item["relationshipType"]!.ToString() == "DESCRIBES")
            .Select(item => item!["relatedSpdxElement"]!.ToString()).ToHashSet();
        var expected = sbom["packages"]!.AsArray().Select(item => item!["SPDXID"]!.ToString())
            .Where(id => !roots.Contains(id)).ToArray();
        Assert.AreEqual(sbom["creationInfo"]!["created"]!.ToString(), notices["created"]!.ToString());
        CollectionAssert.AreEquivalent(expected, notices["entries"]!.AsArray().Select(item => item!["id"]!.ToString()).ToArray());
        CollectionAssert.AreEqual(File.ReadAllBytes(Path.Combine(Containers.Root, "THIRD-PARTY-NOTICES.txt")),
            await Client.Http.GetByteArrayAsync("/licenses/THIRD-PARTY-NOTICES.txt"));
        var license = File.ReadAllBytes(Path.Combine(Containers.Root, "LICENSE"));
        Assert.AreEqual(Convert.ToHexStringLower(SHA256.HashData(license)), metadata["licenseSha256"]!.ToString());
        CollectionAssert.AreEqual(license, await Client.Http.GetByteArrayAsync("/licenses/AGPL-3.0-only.txt"));
    }
}
