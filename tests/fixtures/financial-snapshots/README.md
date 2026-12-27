# Financial Scenario Exports

Synthetic format-version-3 JSON, shared by real-image E2E, SQLite integration
checks and manual testing. No household data, credentials or images are included.
All scenarios use EUR, `TZ=UTC`, transaction retention 24 months and a reference
capture time of 2026-06-15T12:00:00Z. IDs are stable and historical attribution
does not create login users.

| Scenario             | Expected imported state                                                                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uninitialized`      | One account named Uninitialized, no balance or ledger entries; `hasManualTransactions` is false.                                                                                                                                 |
| `signed-balances`    | Positive 12.50 (opening 10.00, deposit 5.00, withdrawal 2.50), Negative -5.00, Zero 0.00; five ledger entries total. Only Positive has `hasManualTransactions` set.                                                                    |
| `retained-history`   | One account with stored balance 100.00, permanent opening 10.00 and 25 retained deposits of 1.00; two retired keys, sequence high-water 50, retention revision 1; manual-transaction flag set. Remaining entries do not sum to the balance. |
| `allowance-recovery` | One account 12.50, opening 10.00 and credited June 2026 allowance 2.50. July execution is pending; configuration disables allowance from August 2026. Allowance credit alone does not set `hasManualTransactions`.                       |

Manual startup uses real time, not the reference clock. For `allowance-recovery`,
July catch-up raises the balance to 15.00 once; later months remain disabled.
Future retention can prune eligible transaction details but never openings,
stored balances or durable allowance/key records. Use the other scenarios for
time-stable exploration within the documented retention window. Never change
dates silently to make a historical scenario look current.

## Existing Development Installation

The guided loader can replace the data in a deliberately designated Docker
Compose development installation with an ordinary local named volume mounted
at `/data`. The default bind-mounted Compose setup is not eligible; use a
separately configured named-volume development instance or the disposable
instance below. From the repository root, run:

```text
dotnet run --project tools/PocketMonkey.Tools -- scenario
```

Select the Compose project and service, designate it for development if
prompted, and choose a scenario or `clear`. Stop the selected service using
its Compose configuration before running the wizard. Check the displayed
project, image and volume carefully; type the requested confirmation and enter
the new `manager` password twice. The wizard does not save that password.
Start the service afterward using the same Compose configuration.

**The selected volume is erased, including all users, financial data, images
and authentication keys. No backup is created.** Do not use this on production
or real financial data. Existing sessions are invalidated; `clear` still creates
the new Manager but no accounts. For a truly fresh first-setup test, use a
separate empty volume and do not run the loader.

The wizard refuses running or unrelated containers using the target volume,
bind-backed/custom volumes and changed designations. Do not start the service
or mount the volume from another process during the reset. Scenarios require
the target's currency, timezone and transaction retention to match the catalog:
EUR, `TZ=UTC` and 24 months. `clear` has no fixture configuration requirement.
The deployment example uses `Europe/Berlin` and six months, so explicitly
configure a separate development instance for UTC and 24 months before loading
these scenarios.

Designation and interruption markers are kept under the ignored
`.local/financial-scenarios/development/` directory, without credentials.
If a reset is interrupted, **do not start the installation**. Run the wizard
again and explicitly choose `RETRY` to stage a fresh replacement. Data may
already be lost; the marker cannot prevent someone else from starting the
container. If the wizard reports a stale lock, first ensure no reset is
running, then remove only the exact lock file it names and retry.
An abruptly terminated process can also leave its printed temporary staging
volume behind. After ensuring no reset or staging container is running, inspect
and remove that exact volume if needed; never remove other volumes.

## Separate Disposable Instance

Build the image and run the shared [scenario loader](../../../tools/PocketMonkey.Tools/Development/ScenarioCommand.cs)
from the repository root:

```text
dotnet run --project tools/PocketMonkey.Tools -- build-image
dotnet run --project tools/PocketMonkey.Tools -- scenario signed-balances
```

The loader prints its dynamically assigned loopback URL and the path to private,
ignored login details under `.local/financial-scenarios/manual/`. Open that
file locally for the disposable Manager credentials; do not put them in reports.
Secure production cookies require HTTPS for signed-in manual browser testing;
provide a local HTTPS reverse proxy for the printed loopback origin. E2E uses
the existing isolated HTTPS fixture automatically.

Switch scenarios explicitly:

```text
dotnet run --project tools/PocketMonkey.Tools -- scenario retained-history --reset
```

`--reset` stops and discards only the loader-owned disposable instance, including
its users, images and authentication keys, before re-import and user bootstrap.
Without that flag existing storage is rejected. Use `--name another-test` to keep
separate instances. The loader rejects unknown scenarios, arbitrary storage
paths, links, unowned volumes and unrelated containers using its volume. It is
test tooling outside the production image; production import has no reset flag.
Set `MONKEY_TEST_IMAGE` to select an existing image instead of the default
`pocket-monkey:local`.
Remove only the exact test container/volume printed by the loader when done.
Exports/fixtures are mounted read-only during import and are never reset.

## Validation and Regeneration

From the repository root:

```text
dotnet run --project tests/integration/RuntimeChecks --configuration Release -- financial-recovery tests/fixtures/financial-snapshots
dotnet run --project tests/integration/RuntimeChecks --configuration Release -- financial-fixtures tests/fixtures/financial-snapshots
```

The first command validates the actual committed files through production
validation/import and real SQLite. The second mechanically regenerates the
synthetic exports from `FinancialScenarioFixtures`; review JSON changes and
update this catalog together. E2E imports `signed-balances` and verifies browser
reads, Manager posting, Member denial and explicit reset on desktop:

```text
dotnet test tests/PocketMonkey.Integration --filter FullyQualifiedName~Recovery
dotnet test tests/PocketMonkey.E2E --filter FullyQualifiedName~Recovery
```

Malformed fixtures stay in negative test code, not this usable scenario catalog.
