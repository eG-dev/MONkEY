# Accounts and Transactions

POCKET MONkEY records pocket money; it does not hold money, connect to a bank or
transfer funds. A deposit or withdrawal records a change you want to track.

All accounts belong to the shared instance. Managers can read all accounts;
Members can read only active accounts assigned to them, including their balances,
images and retained transactions. Naming an account after someone does not assign
it to them or give them write access.

## What Each Role Can Do

| Action | Manager | Member |
| --- | --- | --- |
| View accounts, images and retained history | All, including retired accounts | Assigned active accounts only |
| Create or rename an account | Yes | No |
| Set an opening balance | Yes, once per account | No |
| Record deposits and withdrawals | Yes, after opening | No |
| Upload, replace or remove an account image | Yes | No |
| Assign Members to active accounts | Yes | No |
| Configure monthly allowances | Yes, after opening | No |
| Delete or reactivate an account | Yes | No |

Sign in and complete any required password change before using accounts. See
[Getting Started](../operators/Getting-Started.md) for the first Manager and
[Troubleshooting](../operators/Troubleshooting.md#access-is-locked-or-a-password-must-change)
for access problems.

## Create or Rename an Account

1. As a Manager, open the account overview and choose the create-account action.
2. Enter a name and save it. Names are trimmed, must contain 1-40 characters, and
   must be unique ignoring case. For example, `Alex` and `alex` conflict.
3. Open the new account to set its opening balance or change its image.

An account starts without a balance, not with an implicit zero. Creating or
renaming it does not post money. To rename an existing account, use the pencil
beside its name in account details. Its identity and financial history stay the
same. Account names are your own text and do not change with the UI language.

There is no account limit.

## Assign Members

As a Manager, open an active account and select its **Members** tab. Turn the
switch for each Member on or off; each change is saved immediately. The tab is
available when there are Members to assign, including disabled Members. Multiple
Members can share an account, and a Member can have multiple assigned accounts.

A Member with no assignments sees no accounts. Assignment changes affect
subsequent requests, including in an existing session. Disabled users cannot
access accounts, and assignments do not restrict Managers. For user and role
administration, see [Users and Access](Users-and-Access.md).

## Delete or Reactivate an Account

As a Manager, open an active account and choose **Delete account**. Review the
confirmation before proceeding:

- An account with no deposits, withdrawals or credited allowances is deleted
  immediately, even if it has an opening balance or uncredited allowance settings.
- Otherwise, it is retired and scheduled for permanent deletion after 30 days.
  It disappears from the active overview, Member access ends, and manual postings
  and allowance credits stop. Managers can find it under **Scheduled for
  deletion** and review it until deletion.

Before the deadline, a Manager can open the retired account and choose
**Reactivate**. If eligible allowance months are outstanding, choose whether to
credit them or drop them permanently. Saved allowance settings remain in effect
for future months. Retirement removes all Member assignments; reassign Members
after reactivation.

Permanent deletion removes the account and its linked balance, history and
allowance records; associated image files are cleaned up separately. Backups and
exports may still contain older copies. Do not remove database rows manually.

## Set the Opening Balance

An opening is the account's starting position when you begin recording it here.
It may be positive, zero or negative. Explicit zero means the account is
initialized with no money; a negative opening means it starts owing money.

1. Open an uninitialized account as a Manager.
2. Enter the signed opening amount and, optionally, a comment of up to 500
   characters explaining the starting position.
3. Submit it, review the account and amount in the confirmation dialog, and confirm.
4. Check the displayed balance and the opening entry on the **Bookings** tab.

Only one opening is allowed. It records who posted it, when it was posted and any
comment. You cannot edit or individually delete it, and there is no editable
balance field. Manual transactions become available only after the opening has
been posted.

## Record a Deposit or Withdrawal

1. On the balance panel, choose **Withdraw** (−) or **Deposit** (+).
2. Enter a positive amount without a sign. Check the projected balance above
   the input. To change direction, close the dialog and choose the other action.
   Each action keeps its own draft while you stay on the page.
3. Add an optional comment of up to 500 characters, then select **Withdraw**
   or **Deposit** to confirm.
4. Check the updated balance and newest entry under **Bookings**.

A deposit increases the balance; a withdrawal decreases it. Withdrawals may take
the account below zero: there is no insufficient-funds restriction. For example,
an opening of `10.00`, a deposit of `5.00` and a withdrawal of `18.00` leave a
balance of `-3.00` in the configured currency.

Amounts have at most two decimal places. Extra precision is rejected, not rounded.
Representation limits and balance overflow are also rejected. A failed posting
must not leave a partial balance change or partial financial entry.

Posted entries cannot be individually edited, deleted or reversed. If a recording
mistake needs an offsetting deposit or withdrawal, first check the original entry
and use a clear comment. Retention and permanent account deletion can remove
entries as described below. Never rewrite the stored balance to hide an error.

### If a Submission Appears to Fail

A lost response does not establish that a posting failed. The browser retains a
retry identity for the same pending account, transaction type, amount and comment.
Retrying that unchanged pending request returns its original retained entry
instead of posting twice. Changing the details creates a different request.

This is not general duplicate detection: a newly entered transaction, another tab
or a reloaded page can have a new identity. Do not repeatedly recreate a payment
because a response was unclear. Check the current balance and newest history
before entering another transaction. If you cannot establish the outcome, stop
and investigate rather than guess.

Opening submissions have the same matching-retry protection and the additional
one-opening constraint. If another Manager initializes the account first, refresh
and inspect that opening instead of trying to overwrite it.

## Read the History

The **Bookings** tab shows newest entries first, including the opening and retained
manual transactions or automatic allowance credits. Entries show their signed
amount, type, comment or allowance month, posting actor and timestamp. Automatic
allowances are identified as automatic rather than a signed-in user's posting.
Use **Allowance only** to show retained allowance entries; turn it off to see
all entries. Pending or failed allowance attempts are not transactions.

Use the previous/next controls for older entries. Browsing starts from a bounded
snapshot: new postings do not shift later pages while you read. Refresh the
account to start a new snapshot and see newly posted entries. If retention removes
entries during browsing, the application restarts the history once rather than
continuing from an invalid page. For settings and credit status, see
[Monthly Allowances](Monthly-Allowances.md).

Posting instants are stored in UTC and displayed in the configured business
timezone. Changing UI language changes formatting, not posting times or amounts.

### Why Older Entries May Be Missing

Transaction-detail retention defaults to 24 months. The operator can configure
1-120 months or `0` for unlimited history using
`MONKEY_TRANSACTION_RETENTION_MONTHS`; see [Configuration](../operators/Configuration.md).

Automatic cleanup runs at startup and daily. Its boundary is the first day of the
current UTC month minus the configured number of calendar months. Only strictly
older eligible transaction details are removed; this is not a rolling count of
days and does not use the business timezone.

Until the account is permanently deleted, the opening and exact current balance
remain, along with durable manual-activity and duplicate-posting protection.
Consequently, adding the opening to the remaining visible entries may no longer
reproduce the balance. Missing expired details do not mean that their financial
effects were reversed. Increasing retention later does not restore details
already removed.

Retention is not a backup and does not erase historical backups or exports. Old
backups and financial exports may still contain earlier audit data. An expired
transaction's retry identity cannot be reused to post again while the account
exists.
For recovery options, see [Backup, Restore and Upgrades](../operators/Backup-Restore-and-Upgrades.md).

## Change an Account Image

As a Manager, select the account image in details to open its dialog. Choose a
file, drag or use the arrow keys to position it, and adjust zoom with the slider
or plus and minus controls. The rounded square shows the visible area. Apply the crop,
review the preview and save. Discarding the crop returns to the previous preview;
cancel leaves the saved image unchanged. To remove an image, choose removal in
the dialog and save.

- Supported formats are PNG, JPEG and WebP, with no animated content.
- Files must be at most 20 MiB (20,971,520 bytes), at most 16,384 pixels per side
  and at most 64 megapixels, so current phone photos work as they are.
- The browser checks the selected file and sends the chosen square crop as a
  PNG of at most 512 pixels on each side, not the original photo. Direct server
  uploads must also be PNGs within that size. The server validates the uploaded
  content and stores a fresh PNG without source metadata. A rejected replacement
  leaves the previous saved image intact.
- Images require authentication. Managers can view active and retired account
  images; Members can view images only for their assigned active accounts.

Without an available image, the account uses its name's first letter. Image changes
do not change balances or history. Complete backups must preserve the database
and image files together; financial JSON snapshots do not include these images.

## Currency and Display

The instance uses either `EUR` or `USD` for every account. Language and currency
are separate: changing German/English formatting does not convert money. The
currency symbol follows the amount, with cents omitted for whole amounts and two
fractional digits otherwise.

Changing the configured currency only relabels existing values; it does not
perform an exchange-rate conversion. Ask the operator before changing that
setting on an instance with recorded money.

For deployment or access errors, use [Troubleshooting](../operators/Troubleshooting.md). The
authoritative technical rules are recorded in the
[account](../../ADR/ADR-0009-shared-accounts.md),
[access](../../ADR/ADR-0003-shared-instance-access.md),
[money and history](../../ADR/ADR-0012-manual-transactions-and-signed-balances.md),
[currency](../../ADR/ADR-0011-currency-display-unit.md) and
[image](../../ADR/ADR-0014-private-account-images.md) decisions.