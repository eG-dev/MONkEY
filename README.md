# POCKET MONkEY

<p align="center">
  <img src="docs/design/assets/images/monkey_face.png" alt="POCKET MONkEY logo" width="180" height="180"><br>
  Self-hosted tracking for children's pocket money and savings, in German and English.
</p>

<h3 align="center"><a href="https://eg-dev.github.io/MONkEY/">Try the live demo →</a></h3>

<p align="center">
  No installation or sign-in needed. Changes stay in your browser.
</p>

When your children want to put cash aside, you could keep the money in an
easy-access savings account rather than holding large amounts of cash at home.
Record the deposit here; when they need cash, hand it over and record the
withdrawal. Each account shows the balance and transaction history.

You can also use separate accounts for savings goals, such as a bicycle, a holiday,
or another planned purchase. The money stays wherever you keep it; POCKET MONkEY
records it without holding or transferring funds.

> [!IMPORTANT]
> From personal experience, I recommend giving children pocket money in cash.
> Holding it in their hands can make receiving money feel more tangible than
> seeing a number change on a screen.
> Let them deposit money they do not need day to day with you, and record it here.
> How much cash they keep on hand is up to your family. If you prefer not to use
> cash, automatic monthly allowance credits are available instead.

## Run With Docker

Linux amd64 release images are available from
[Releases](https://github.com/eG-dev/MONkEY/releases). Start with the matching,
digest-pinned deployment bundle and [Getting Started](docs/wiki/operators/Getting-Started.md).

The standalone template below is an alternative for an existing Traefik setup.
Replace the image placeholder with the digest-pinned image from the matching
release bundle.
Set the domain, Traefik names and application settings directly in `compose.yaml`.
No environment file is required.

```yaml
services:
  app:
    image: "<compatible-release-image@sha256:digest>"
    user: "0:0"
    cap_drop: [ALL]
    cap_add: [CHOWN, SETUID, SETGID, SETPCAP]
    restart: on-failure
    stop_grace_period: 25s
    environment:
      MONKEY_PUBLIC_URL: https://monkey.example.com
      TZ: Europe/Berlin
      USERMAP_UID: "10001"
      USERMAP_GID: "10001"
      MONKEY_DATA_PATH: /storage/data
      MONKEY_DEFAULT_LOCALE: de-DE
      MONKEY_CURRENCY: EUR
      MONKEY_TRANSACTION_RETENTION_MONTHS: "6"
      MONKEY_TRUSTED_PROXIES: ""
      # MONKEY_EXPORT_PATH: /storage/exports
      # MONKEY_EXPORT_KEEP_COUNT: "30"
    volumes:
      - ./storage:/storage
    networks: [proxy]
    labels:
      traefik.enable: "true"
      traefik.docker.network: proxy
      traefik.http.routers.monkey.rule: Host(`monkey.example.com`)
      traefik.http.routers.monkey.entrypoints: websecure
      traefik.http.routers.monkey.tls.certresolver: letsencrypt
      traefik.http.services.monkey.loadbalancer.server.port: "8080"
networks:
  proxy:
    external: true
```

Restrict access to a new instance until the first Manager is created.
The example sets transaction-detail retention to six months. Before applying it
to existing data, review the [retention guidance](docs/wiki/operators/Configuration.md#language-currency-and-time):
startup cleanup can permanently remove older details.

```sh
docker compose pull
docker compose up -d
```

### HTTPS With Traefik

The example assumes an existing Traefik Docker provider, external `proxy` network,
`websecure` entrypoint and `letsencrypt` certificate resolver. Point DNS at Traefik;
TLS terminates there, forwarding HTTP to port 8080. No application port needs
publishing. HTTPS is required for authentication cookies.

## Configuration

Set these under `app.environment`; apply changes with `docker compose up -d`.

The app creates missing data and optional export directories under `./storage`,
then runs as the configured `USERMAP_UID` and `USERMAP_GID` (both default to
`10001`). Existing directories are not modified and must already be writable by
that identity.

Set the public HTTPS origin and business timezone, preserve the storage directory
and trust only the actual reverse proxies. Language and display currency are
independent settings. See the [configuration reference](docs/wiki/operators/Configuration.md).

## First Manager and Password Reset

Restrict access to a new or restored empty instance until setup completes. With
the app running, open its HTTPS URL and create the first Manager in the browser,
then sign in. There is no default account or public registration.

See [Getting Started](docs/wiki/operators/Getting-Started.md) for setup and
user creation. To recover an existing Manager's password:

```sh
docker compose exec --user 10001:10001 app dotnet /app/PocketMonkey.Host.dll recover-manager
```

If you changed `USERMAP_UID` or `USERMAP_GID`, use the configured pair after
`--user` instead of `10001:10001`.

The complete [recovery procedure](docs/wiki/operators/Backup-Restore-and-Upgrades.md#recover-manager-access)
includes the required follow-up password change.

## Backup and Recovery

Preserve the complete stopped data root and deployment configuration for
full backups. Optional financial exports are useful for portable recovery but
exclude users, passwords, authentication keys and images; they are not full
backups. See [Backup, Restore and Upgrades](docs/wiki/operators/Backup-Restore-and-Upgrades.md)
for backups, exports, imports and recovery.

## Project Background

POCKET MONkEY is a revamp of an application I originally built several years ago.
This new version would not be possible without GitHub Copilot, which is heavily
involved throughout its development. I use it as a development partner while
keeping responsibility for the project's direction and decisions.

## Development

Explore the [application architecture](docs/architecture/README.md) and [data model](docs/architecture/data-model.md).

Builds and local development: [Development and Testing](docs/wiki/contributors/Development-and-Testing.md).
Operations: [operator guides](docs/wiki/Home.md#for-operators).
This is a spare-time hobby project, and I do not depend on outside code
contributions to move it forward. Bug reports, feedback and suggestions are
welcome through GitHub Issues. Please read the [contribution guide](CONTRIBUTING.md)
before starting work on a pull request.

## License

Licensed under **AGPL-3.0-only**, without warranty; see [LICENSE](LICENSE).
Third-party components retain their [own licenses and notices](THIRD-PARTY-NOTICES.txt).
