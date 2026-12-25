# ADR-0002 Application Boundaries

_Creation date_: 2026-10-04
_Updated_: 2026-12-25

## Context

POCKET MONkEY provides a browser-based pocket-money application. Rendering needs
must not determine authorization or financial correctness, and the frontend and
backend should have explicit responsibilities without requiring a distributed
microservice architecture.

## Decision

- POCKET MONkEY is a family pocket-money application, not a financial-management or regulated accounting platform. Do not introduce compliance-oriented audit, retention or reporting requirements without an explicit product need and approval. This scope does not waive applicable legal obligations or weaken authorization, privacy, exact arithmetic, atomic writes or recovery integrity.
- Render pages with Blazor Interactive Server and prerendering inside the ASP.NET Core host. Bundle MudBlazor and Lucide assets locally.
- Keep authorization, business rules, storage and jobs in server application services. Validate every operation in a fresh scope, including prerendered reads. Retain the same-origin HTTP contracts for existing clients, authentication and file transfers.
- Keep frontend request identity/language isolated and private responses out of shared caches. Credentials and backend-only configuration must not enter browser bundles or hydration data.
- Keep domain/application behavior independent of hosting and storage SDKs. Choose concrete persistence and process-hosting mechanisms through separate decisions when evaluated.
- Use exact monetary arithmetic, atomic ledger/balance writes, and idempotency for retried mutations/jobs; agree on precision and business policies before implementing financial behavior.

```mermaid
flowchart LR
    Browser["Browser"] --> Web["Blazor Interactive Server"]
    Browser -->|HTTP| Backend
    Web --> Backend["ASP.NET Core application services"]
    Backend --> State["Persistent data and media"]
    Backend --> Jobs["Background jobs"]
```

## Change History

- 2026-12-25: Consolidate rendering and HTTP handling in the ASP.NET Core host to simplify deployment and dependency maintenance.

- 2026-10-30: Recorded the family-use product scope to avoid repeatedly assuming financial-platform compliance requirements while preserving security and data-integrity guarantees.