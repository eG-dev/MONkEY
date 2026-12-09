# Configuration

Read configuration at startup and validate it before readiness succeeds. Set
application variables directly under `services.app.environment` in `compose.yaml`.
Recreate the container after changes. No separate environment file is required.
Keep passwords, keys and other secrets out of Compose configuration.

Environment-file interpolation is optional: replace a direct value with an
explicit `${VARIABLE:-default}` expression if you prefer that arrangement, then
supply it through your shell or Compose's `--env-file` option. Merely adding a
variable to an environment file does not override a literal Compose value.
A service-level `env_file` supplies container variables and is different from
Compose interpolation; an explicit `environment` entry takes precedence over it.

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONKEY_PUBLIC_URL` | Required in production | Public HTTPS origin used for redirects and origin validation. |
| `TZ` | `UTC` | IANA business timezone, for example `Europe/Berlin`, shared by Node and .NET. |
| `MONKEY_DATA_PATH` | `/data` | Absolute container path containing persistent application state. |
| `USERMAP_UID` | `10001` | Positive decimal UID without leading zeros for the application and newly created storage directories. |
| `USERMAP_GID` | `10001` | Positive decimal GID without leading zeros for the application and newly created storage directories. |
| `MONKEY_LOG_LEVEL` | `Information` | Shared application logging level. |
| `MONKEY_DEFAULT_LOCALE` | `de-DE` | Instance presentation fallback: `de-DE` or `en-US`. |
| `MONKEY_CURRENCY` | `EUR` | Display unit: `EUR` or `USD`; changing it does not convert stored values. |
| `MONKEY_TRANSACTION_RETENTION_MONTHS` | `6` | UTC calendar-month detail retention: `1` through `120`; `0` retains unlimited history. |
| `MONKEY_EXPORT_PATH` | Unset; disabled | Absolute private export directory outside the main data root. |
| `MONKEY_EXPORT_KEEP_COUNT` | `30` | Financial snapshots to retain: `1` through `365`; `0` retains all snapshots. |
| `MONKEY_TRUSTED_PROXIES` | Empty; trust none | Explicit proxy IP addresses or CIDRs allowed to supply forwarded headers. |

The default Compose bind mount uses `./storage` relative to the base Compose
file. Change its source under the app service to the desired host path.
Host ports and storage paths are Compose settings, not overrides of the internal
backend address. Keep the project name and existing mounts stable when upgrading.

## Language, Currency and Time

Language, currency and business timezone are separate choices. Saved user language,
an explicit language cookie, supported browser language and the instance default
determine presentation in that order. A Member may change personal language
without gaining financial-write permissions.

Currency is an instance-wide display unit. Changing EUR to USD relabels values;
it never performs conversion or silently rewrites financial history. Follow the
[currency decision](../../ADR/ADR-0011-currency-display-unit.md).

Timestamps remain UTC. Allowance periods and the daily export slot use `TZ`,
independently of browser timezone. The backend reads `TZ` explicitly; changing
only the host clock or OS timezone is not sufficient. Timezone changes require
a restart and deliberate review of existing schedules and periods.
Never silently reinterpret recorded allowance periods or duplicate credits.

Retention uses UTC calendar months, independently of `TZ`. Cleanup runs at startup
and daily, preserving balances, openings, audit and durable financial safety
records. Increasing retention cannot recover deleted transaction details. Set it
to `0` before starting a restored database if automatic pruning must stay disabled.
See the [retention decision](../../ADR/ADR-0012-manual-transactions-and-signed-balances.md).

The default changed from 24 to 6 months. Before upgrading an installation without
an explicit value, set `MONKEY_TRANSACTION_RETENTION_MONTHS` to `24` if the
previous policy must continue. Review this setting before replacing a Compose
configuration: the bundled example explicitly sets it to `6`. Startup cleanup
can permanently prune newly eligible details; use a suitable backup to recover
them. Financial snapshot imports require a retention setting matching the snapshot.

## Storage and Permissions

Persist the entire data root on private local disk. It contains `monkey.db`,
`images/` and `keys/`; do not back up only the database and assume the installation
is recoverable. SQLite is single-instance storage, not a shared multi-replica database.

The default Compose setup mounts `./storage` at `/storage` and sets
`MONKEY_DATA_PATH=/storage/data`. The container entrypoint starts with a
restricted set of capabilities, creates missing `data` and, when exports are
enabled, `exports` directories as UID/GID `USERMAP_UID:USERMAP_GID` with `0700`
permissions, then drops all capabilities before starting application processes
as that identity. Both settings default to `10001`; set them in the Compose
environment to match an existing host bind mount when needed. Values must be
positive decimal IDs without leading zeros. Existing directories and their
contents are not changed; existing paths must already be writable and accessible
by the configured identity. The entrypoint rejects symbolic links. Rootless
Docker, user-namespace mappings and restrictive filesystems may require host
preparation; do not make storage world-writable to bypass an error.

The Compose service runs the entrypoint as root only for this initialization.
For interactive operator commands, specify `--user` with the configured
UID/GID pair (default `10001:10001`), as in the Manager recovery procedure.

Existing directories should be private (`0700`); broader permissions only log a
startup warning. An invalid or unwritable path fails rather than falling back to
ephemeral storage. The image's standalone default and declared `/data` volume
remain for compatibility; the bundled Compose setup stores no application data
there. Named volumes and other mounts can still be configured explicitly.

## HTTPS and Proxy Trust

Production authentication requires HTTPS. Set `MONKEY_PUBLIC_URL` to the browser's
actual origin and terminate TLS at a reverse proxy. Forward HTTP to port 8080;
do not expose the internal backend port. Configure explicit trusted proxy addresses
only when forwarded headers are needed. An empty setting trusts none.

Do not disable Secure cookies based on the public URL, trust arbitrary forwarded
headers, or expose the full server environment to the browser. Passwords, bootstrap
credentials and signing keys do not belong in ordinary environment variables.

For a reverse proxy on the same host, this Nginx example forwards to a
host-published loopback port. Supply your own DNS and TLS certificate:

```nginx
server {
    listen 443 ssl;
    server_name monkey.home.example;
    client_max_body_size 3m;
    ssl_certificate /etc/nginx/tls/monkey.fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/monkey.key;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
}
```

Set `MONKEY_PUBLIC_URL` to the matching HTTPS origin. A proxy in a separate
container needs appropriate networking: its `127.0.0.1` is not the host. Trust
only the actual proxy IP or CIDR seen by the application, if needed.

## Optional Financial Exports

The optional export override uses `/storage/exports`, separate from
`/storage/data`. The paths must not overlap or use symbolic links.

When enabled, exports check on startup and daily at 01:00 business time, writing
only changed financial data. Existing export directories must be writable by the
configured UID/GID; owner-only permissions such as `0700` are recommended, not
enforced. Retention counts completed snapshots, not their age. No export interval
or schedule setting exists. A no-op transaction-retention scan does not by itself
create another export.

Financial exports omit Identity users, passwords, authentication keys and images.
Copy them off-host, but also maintain full-volume backups. See the
[export and import procedures](Backup-Restore-and-Upgrades.md#enable-financial-snapshots).