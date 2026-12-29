# Development and Testing

This guide focuses on a Windows host using PowerShell. Run commands from the
repository root unless stated otherwise. Use synthetic users and financial data,
and keep development, automated-test and image-review storage separate.

## Choose an Environment

- For source changes, run the Blazor host locally with
  watching enabled.
- For manual review of a pending release artifact or a published container, use
  a separate Docker instance and data volume; do not rebuild the candidate.
- For automated acceptance, build the application image and run the browser
  tests against isolated real-image fixtures. A working development server is
  not verification of the release image.

## Prerequisites and Locked Restore

Install Git for Windows, PowerShell 7, the .NET SDK selected by [global.json](../../../global.json),
and Docker for container testing. Open a new PowerShell terminal after
installation, clone the repository, and change to its root. Check the tools:

```powershell
git --version
pwsh --version
dotnet --version
```

For container builds and E2E, use a running Linux amd64 Docker engine, such as
Docker Desktop configured for Linux containers. Docker Compose is needed for
deployment rehearsals. Source-only development does not require Docker.

The workflow checker also needs Bash and `jq`. Git for Windows supplies Bash;
install `jq` separately. If `jq` is not on `PATH`, set `JQ_EXECUTABLE` to its
absolute executable path in PowerShell before running that checker, for example
`$env:JQ_EXECUTABLE = 'C:\tools\jq\jq.exe'` using your actual path.

```powershell
dotnet tool restore --configfile NuGet.Config
dotnet restore PocketMonkey.slnx --locked-mode --configfile NuGet.Config
```

Keep committed lockfiles and repository NuGet configuration authoritative. Do not
delete locks, enable arbitrary dependency install scripts or switch to floating
tool versions to make a restore pass. If a corporate network intercepts TLS,
configure its approved CA trust; never disable certificate verification.

## First Local Manager

There are no default credentials. Start the development launcher and create the
first Manager in the browser, then sign in. Restrict access to a new or restored
empty instance until setup completes; any visitor who reaches it can claim it.
Open the launcher's public URL, enter a username, display name and password in
the setup form, and confirm the password. Passwords must have 12 to 32 UTF-16
code units, uppercase and lowercase letters, and a digit. The form is available
only while no users exist.

For an existing Manager who cannot sign in, stop the launcher and use the
operator `recover-manager` command described in the [recovery guide](../operators/Backup-Restore-and-Upgrades.md#recover-manager-access)
instead. It resets the password and requires a change at login.

## Start Source Development

The repository tools include an interactive Spectre.Console menu. Open it from
the repository root without command arguments.

```powershell
dotnet run --project tools/PocketMonkey.Tools
```

Select development, build/release, repository/Wiki or test operations with the
arrow keys. The menu prompts for the relevant options and uses the same command
handlers as the CLI. Existing commands remain available for CI and automation.
Use `-- --help` to list them. Wiki publication runs through its guarded CI workflow.
In VS Code, select **POCKET MONkEY Tools** as the launch configuration.

The tools project groups the code by responsibility in `Build`, `Development`,
`Repository`, `Wiki`, `Testing`, `Commands` and `ConsoleApplication`, with
matching namespaces.

In VS Code, open the repository root with the C# extension installed. Press F5
to build and start POCKET MONkEY. This uses the same local database and port
as the watch command below. Run one at a time.

```powershell
dotnet run --project tools/PocketMonkey.Tools -- dev
```

Edit Blazor styles in [Styles](../../../app/PocketMonkey.Host/Styles) using SCSS.
AspNetCore.SassCompiler compiles `app.scss` and its modules into `wwwroot/css/app.css`
during the .NET build. Release builds compress the CSS. No separate Sass installation is required.

The launcher runs `dotnet watch` with persistent data in `.local/dev`.
Open `http://127.0.0.1:4180` and sign in with the Manager credentials.
Development OpenAPI is available at `http://127.0.0.1:4180/openapi/v1.json`.

Both the menu and `dev` automatically restart the watcher if it exits or
the web port stays unreachable for 60 seconds, including during startup.
Normal edits still use Hot Reload. You can fix a build error and save while
the watcher waits for changes. A build taking longer than the offline window
can also trigger a restart.

Retries wait 2, 4, 8, 16, then 30 seconds between runs. After 10 consecutive
failed runs the launcher stops. A reachable port for 30 consecutive seconds
resets the counter. Ctrl+C stops the watcher or cancels a pending retry.
F5 sessions are independent of this launcher.

Occupied ports fail startup without terminating another process. Choose unused
ports if needed:

```powershell
dotnet run --project tools/PocketMonkey.Tools -- dev --web-port 4182
```

The launcher defaults to German, EUR and Europe/Berlin unless their supported
environment settings override them. Browser language does not change currency or
business periods. This is development mode, not production cookie/TLS validation.

## Load Sample Data into Local Development

Stop F5 and `dotnet watch`. In the tools menu choose **Development → Load
sample data into local development** and select a scenario. For a household
with six active accounts, one scheduled for deletion, mixed balances, monthly allowances and a longer booking
history, you can also run the following command from the repository root.

```powershell
dotnet run --project tools/PocketMonkey.Tools -- local-scenario demo-household
```

Check the target and type `LOAD` to replace the accounts, their image
associations, member assignments and financial history in `.local/dev`.
No backup is created. Any other input cancels. Existing users and passwords are preserved.
Start F5 or `dev` again and sign in as a Manager. On a fresh database complete first
Manager setup. Assign members to the new accounts as needed.

The loader uses the local currency, timezone and retention settings. The
other choices are `uninitialized`, `signed-balances`, `retained-history` and
`allowance-recovery`. They keep their fixed historical dates, so retention
and catch-up can change what you see after startup. Use `demo-household`
for dates relative to the current month. It matches the prototype's names,
[animal portraits](../../design/prototypes/README.md#sample-account-images) and balances.
Ben needs a starting amount, Charlotte has an increase scheduled for next month,
Emma has a longer history, Jonas has a negative balance and Mia has spent her balance.
Luis's credit failure is simulated only in the prototype. Locally his credit
is posted and a sticker purchase offsets it. Alex is scheduled for deletion
with a missed credit to resolve on reactivation. The loader stores portraits
separately through normal account image storage, not in financial snapshots.

This workflow runs locally without Docker. The separate disposable Docker
scenario uses its own storage and requires a local image built with
`dotnet run --project tools/PocketMonkey.Tools -- build-image` by default.

## Build and Run Focused Checks

Stop a running backend before rebuilding its Release output on Windows, where
an executable can remain locked. After restoring dependencies:

```powershell
dotnet run --project tools/PocketMonkey.Tools -- prepare-about
dotnet build PocketMonkey.slnx --configuration Release -p:RestoreLockedMode=true
dotnet run --file scripts/CheckCatalogs.cs
dotnet run --project tools/PocketMonkey.Tools -- check-about
```

Use the relevant repository checks for documentation, migrations or delivery:

```powershell
dotnet run --project tools/PocketMonkey.Tools -- check-docs
dotnet run --project tools/PocketMonkey.Tools -- check-wiki
dotnet run --project tools/PocketMonkey.Tools -- test-migration-layout
dotnet run --project tools/PocketMonkey.Tools -- verify-workflows
dotnet run --project tools/PocketMonkey.Tools -- check-prerelease
```

The script tests use disposable local Git repositories and a simulated GitHub
response; they do not publish or push to GitHub.

If the wiki check fails with `safe.bareRepository is 'explicit'`, its local Git
fixtures cannot open their temporary bare repository. In a separate PowerShell
window, run the following from the repository root, then close that window. This
changes Git configuration only for that window and its child processes, not the
global Git configuration:

```powershell
$env:GIT_CONFIG_COUNT = '1'
$env:GIT_CONFIG_KEY_0 = 'safe.bareRepository'
$env:GIT_CONFIG_VALUE_0 = 'all'
dotnet run --project tools/PocketMonkey.Tools -- check-wiki
```

The solution build includes the test-only RuntimeChecks executable used by
integration scenarios. It is not a production HTTP testing interface. Runtime
checks and browser tooling remain outside the shipped application image. CI
builds RuntimeChecks on each E2E runner before browser tests, rather than relying on another job's local build output.

For an EF schema change, inspect the existing migrations and snapshot first,
then generate the migration using the pinned tool:

```powershell
dotnet tool restore
dotnet ef migrations add <Name> --project app/PocketMonkey.Storage --startup-project app/PocketMonkey.Host --context PocketMonkeyDbContext --output-dir Migrations --namespace PocketMonkey.Storage.Migrations
dotnet run --project tools/PocketMonkey.Tools -- test-migration-layout
```

Keep migration artifacts and the single snapshot directly in the Storage
`Migrations` directory. Preserve migration IDs and operations, and verify
upgrades against populated data.

## Test the Actual Image

Build through the repository wrapper so build identity and local notice assets
are prepared consistently:

```powershell
dotnet run --project tools/PocketMonkey.Tools -- build-image
pwsh tests/PocketMonkey.E2E/bin/Release/net11.0/playwright.ps1 install chromium --only-shell
dotnet run --project tools/PocketMonkey.Tools -c Release -- test --shard smoke
```

On Linux, Playwright also needs its browser system dependencies. Do not treat a
failed browser download as a passing setup or bypass TLS checks to complete it.

The default application image is `pocket-monkey:local`. Fixtures use fresh
containers, volumes and dynamically assigned loopback ports, not your running
development database. They exercise the real Blazor UI, application services, authentication
and persistence. Test HTTPS proxies use isolated test certificates; their
certificate exception is not production deployment guidance.

For a focused file, category or full regression run:

```powershell
dotnet test tests/PocketMonkey.E2E -c Release --filter FullyQualifiedName~OpeningWorkflowTests
dotnet test tests/PocketMonkey.E2E -c Release --filter FullyQualifiedName~.Accounts.
dotnet run --project tools/PocketMonkey.Tools -c Release -- test
```

The test command runs the integration suite and the desktop and responsive
browser suites. For a targeted mobile run, set `MONKEY_MOBILE=1` and select
the desired responsive tests with `dotnet test --filter`.

Choose checks for the changed behavior and report what actually ran. The smoke
suite is a bounded desktop subset, not equivalent to the full suite. Runtime or
schema changes may also need the corresponding persistence, recovery or
controlled-time integration scenarios.

### Coverage and CI Gates

Real-application browser E2E is the main acceptance suite. Targeted integration
checks cover risks such as rollback, concurrency, migrations and scheduling when
they provide stronger evidence. Routine mock-heavy unit suites and unit-coverage
quotas are not required.

Application workflows run in English with EUR. There is one focused German
SSR/hydration check and separate USD verification, not duplicate business suites
for each language or currency. Catalog checks and focused localization/layout
review remain necessary.

PRs run the bounded smoke suite plus builds, NuGet audits and catalog
validation. Repository checks, including script tests on Linux, and application builds
run in parallel; production image verification follows only when both succeed.
Windows-specific helper behavior is not covered by CI. The `full-e2e` PR label
requests full coverage. Pushes to `main`, manual verification, release verification
and image-export runs split the full suite across three parallel test shards.
Each runner loads the same candidate image built once for the run. The release
artifact is exported from that candidate only after all shards pass. See the
[E2E-first decision](../../ADR/ADR-0005-e2e-first-verification.md).

Branch protection should require **Repository checks**, **Application builds**,
and **Build and verify app image**. Remove the obsolete **Script tests** matrix
checks from existing branch protection when adopting this configuration.
The image check keeps a stable name for both smoke and sharded runs and fails
if its prerequisites fail or are skipped.

## Investigate Failures

TRX results, screenshots and retained Playwright traces are stored under tests/TestResults/ by the test command. CI uploads diagnostics per runner as `test-results-<job-index>-attempt-<attempt>` with seven-day
retention. Review them before rerunning or changing the test.

Retries are zero. Do not hide a failure with retries, arbitrary delays or mocked
core services. Use stable IDs for unique controls and scoped `data-testid`
selectors for repeated items, while keeping accessibility assertions. Wait for
enabled controls and completed navigation rather than assuming hydration is done.

Playwright for .NET supplies its browser driver and installs Chromium through its PowerShell installer. CI runs Chromium in a version-matched, digest-pinned Playwright container. Its browser server uses the driver from the restored NuGet package, and the test client connects through `MONKEY_BROWSER_ENDPOINT` with loopback access. This keeps Chromium isolated from the host network changes caused by restarting application containers during tests.

The [synthetic financial scenario catalog](../../../tests/fixtures/financial-snapshots/README.md)
describes isolated test instances and the explicitly confirmed destructive
development-volume reset.

Use fixture-scoped cleanup. Do not run broad Docker pruning or remove development
volumes to repair a test. Keep credentials and private financial data out of logs,
screenshots and public issues.

## Review a Pending Release

The [release workflow](../../../.github/workflows/ghcr-release.yml) runs full
verification and attests a `release-bundle-<attempt>` Actions artifact before its
protected `release` environment approval. That archive contains `verified-image.tar.gz`,
image inspection, build metadata, Compose/deployment records, deployment guidance
and `SHA256SUMS`.
The publisher later loads that same image instead of rebuilding it.

This is the appropriate artifact for manual candidate acceptance. Select the
exact repository, workflow run and source revision, verify checksums and loaded
image identity, and preserve that evidence when approving publication. Do not
substitute a source rebuild or a floating registry tag. Export artifacts expire
after seven days and are accessible to users with repository Actions-artifact
access; unpublished does not mean private.

Follow the [candidate review guidance](../maintainers/Builds-and-Releases.md#review-before-approval)
for the exact run and attempt. Review the image and draft notes before approving
that same run's protected publishing job. Neither replaces automated verification
or proves real-host production readiness.
