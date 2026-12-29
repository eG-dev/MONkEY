# Financial Recovery Fixtures

Synthetic format-version-3 JSON, shared by real-image E2E, SQLite integration
checks. No household data, credentials or images are included.
All scenarios use EUR, `TZ=UTC`, transaction retention 24 months and a reference
capture time of 2026-06-15T12:00:00Z. IDs are stable and historical attribution
does not create login users.

| Scenario             | Expected imported state                                                                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uninitialized`      | One account named Uninitialized, no balance or ledger entries; `hasManualTransactions` is false.                                                                                                                                 |
| `signed-balances`    | Positive 12.50 (opening 10.00, deposit 5.00, withdrawal 2.50), Negative -5.00, Zero 0.00; five ledger entries total. Only Positive has `hasManualTransactions` set.                                                                    |
| `retained-history`   | One account with stored balance 100.00, permanent opening 10.00 and 25 retained deposits of 1.00; two retired keys, sequence high-water 50, retention revision 1; manual-transaction flag set. Remaining entries do not sum to the balance. |
| `allowance-recovery` | One account 12.50, opening 10.00 and credited June 2026 allowance 2.50. July execution is pending; configuration disables allowance from August 2026. Allowance credit alone does not set `hasManualTransactions`.                       |

Recovery tests import into isolated storage. The allowance test advances a
controlled clock and checks that July catch-up raises the balance to 15.00
only once. Keep the historical dates fixed. For interactive development,
[load the demo household](../../../docs/wiki/contributors/Development-and-Testing.md#load-sample-data-into-local-development).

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
reads, Manager posting, Member denial and assigned read access on desktop:

```text
dotnet test tests/PocketMonkey.Integration --filter FullyQualifiedName~Recovery
dotnet test tests/PocketMonkey.E2E --filter FullyQualifiedName~Recovery
```

Malformed fixtures stay in negative test code, not in these valid snapshots.
