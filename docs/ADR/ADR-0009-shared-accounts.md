# ADR-0009 Shared Accounts

_Creation date_: 2026-10-08

_Updated_: 2026-11-28

## Context

POCKET MONkEY keeps accounts as shared instance resources. Managers administer
all accounts; Members read only explicitly assigned active accounts under
[ADR-0003](ADR-0003-shared-instance-access.md). Names must be useful human-readable
labels without becoming account identity or permitting ambiguous duplicates.
Validation and concurrent writes require backend and database enforcement.

## Decision

- An account belongs to the shared instance, not a tenant or individual user. Its generated immutable ID is its identity; renaming preserves that ID.
- Trim names at the application boundary and require 1-40 characters. Account names are user-entered content, not translated UI text.
- Names are unique ignoring case. Persist an invariant-uppercase normalized name and enforce uniqueness with a database index, including concurrent writes. Reject conflicts rather than silently modifying another account.
- Do not impose an arbitrary nine-account limit.
- Ready authenticated Managers can list all active accounts and view active or retired accounts by ID. Members can list and read only their assigned active accounts, including account images, transaction history and allowances. An unassigned Member sees an empty overview, not an account-creation prompt. Only Managers can list retired accounts and create, edit, delete, retire or reactivate accounts; the backend enforces access and antiforgery requirements.
- Commit account mutations and their audit events atomically, retaining immutable actor and account IDs until account deletion. Failed mutations must not leave partial changes or audit events. Deletion purges account-linked audit events without a surviving account-linked deletion event. Assignment changes are separate access administration: keep no assignment audit/history and do not add assignment diffs to account-lifecycle events.
- Account labels do not include an editable balance. Financial amounts belong to explicit ledger behavior, not account-name administration.
- Managers may immediately delete accounts without manual transactions or credited allowances, including accounts with an opening or uncredited allowance configuration. Otherwise retirement blocks business writes and allowance credits, hides the account from the overview, and schedules permanent deletion after 30 elapsed days. Managers can reactivate before the deadline. During retirement, only Managers retain direct-link reads and see the scheduled deletion date.
- Remove all assignments to an account atomically with retirement. Retired accounts are unavailable for assignment, including through forged requests or retirement during editing. Reactivation restores no assignments; a Manager must assign the account again.
- Permanently delete the account, assignments, linked ledger details, balance, audit events, allowance records and attributable retry keys atomically; clean up associated image files durably after commit. Preserve global posting sequence state. Backups and exports can retain older copies.
- A deliberately confirmed, offline development-only installation reset may discard all data under [ADR-0021](ADR-0021-portable-financial-recovery.md); it is not a product account-deletion workflow.

Related: [shared-instance access](ADR-0003-shared-instance-access.md) and
[application boundaries](ADR-0002-application-boundaries.md).

## Change History

- 2026-11-28: Clarified the separate test-only development reset exception.
- 2026-10-31: Removed assignment-version invalidation in favor of last-committed assignment replacement; atomic retirement/deletion cleanup and active-account validation remain required.
- 2026-10-30: Scoped Member reads to assigned active accounts. Retirement now removes assignments and Member direct-link access; reactivation requires reassignment. Assignment changes have no audit/history, while existing account and financial audit rules remain intact.
- 2026-10-28: Approved immediate deletion or a 30-day reversible retirement according to financial activity, with eventual account-data purge and preserved direct-link reads during retirement.