# POCKET MONkEY architecture

One ASP.NET Core process serves the UI, handles HTTP requests and runs background
work. The [data model](data-model.md) shows how accounts, permissions, balances
and monthly allowances fit together in SQLite.

![The browser connects to Blazor and HTTP endpoints. Both share application services with background workers. Services use SQLite and the account image directory.](application.svg)

## Follow a booking

1. The browser requests the account page. Blazor prerenders it on the server
   and handles subsequent UI events over a SignalR circuit. The components call
   application services directly. HTTP clients can also use the same-origin API.
2. The server checks the caller's access. When a manager records a transaction,
   [LedgerAdministration](../../app/PocketMonkey.Host/Services/LedgerAdministration.cs)
   writes the entry and updates the account balance in one transaction.
3. A monthly allowance reaches the ledger through a different entry point.
   [AllowanceWorker](../../app/PocketMonkey.Host/HostedServices/AllowanceWorker.cs)
   starts a scoped [AllowanceExecutor](../../app/PocketMonkey.Host/Services/AllowanceExecutor.cs).
   Retries reuse the execution's idempotency key.

## Deployment and ownership

[PocketMonkey.Host](../../app/PocketMonkey.Host/Program.cs) registers the services,
Identity, endpoints and workers. It also runs retention, image cleanup and, when
configured, financial exports. [PocketMonkey.Storage](../../app/PocketMonkey.Storage/PocketMonkeyDbContext.cs)
owns the EF Core mappings and migrations. Both projects ship in the same application.

The diagram focuses on account operations. The data directory also holds the
Data Protection keys under `keys/`. For a complete restore, follow the
[backup and recovery guide](../wiki/operators/Backup-Restore-and-Upgrades.md).
See [ADR-0002](../ADR/ADR-0002-application-boundaries.md) for the design decisions.

## Updating the diagram

Edit [application.archs](application.archs) and commit the refreshed
[SVG](application.svg) alongside it so readers can see the diagram on GitHub.
The current export uses the [ArchScript renderer](https://archscript.dev/library/)
(`archscript-diagram` 1.1.3, light theme, downward layout). The application and
CI do not load the renderer.
