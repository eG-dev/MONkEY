PrototypeReview.designNotes`
## #account-identity Account identity
[role: manager]
Edit the image and name on active accounts.

[role: member]
Read-only details; no edit controls.

## #record-transaction Record transaction
[role: manager]
After opening balance exists, open the deposit/withdrawal dialog. Preserve the draft on close and input after a failed save.

[role: manager][device: phone]
Wrap header actions and open the same dialog full-screen.

## #balance-label Opening balance
[role: manager][state: uninitialized]
Show a signed opening amount form below Balance and confirm before posting.

[role: member][state: uninitialized]
Explain that no opening amount exists.

## #account-history Transactions
Newest first, with pagination and an empty state.

[state: uninitialized]
Hide this panel.

## #account-allowance Monthly allowance
Show current and scheduled settings.

[role: manager]
Configure allowance through Set allowance on active accounts.

[state: uninitialized]
Hide this panel.

## #account-credit-runs Credit runs
Up to three runs, newest business month first, or an empty state. Pending uses an info alert with amount and business month; failures use an error alert.

[role: manager]
Show available attempt details and safe failure reasons.

[state: retired]
Automatic retries are paused.

[state: uninitialized]
Hide this panel.

## #delete-account Delete account
[role: manager]
Confirm deletion; delete or retire according to authoritative history/retention rules.

[role: manager][device: phone]
Full-screen confirmation.

## #reactivate-account Reactivate account
[role: manager][state: retired]
Details are read-only. Reactivate asks to credit or drop outstanding allowance months when any exist.

## #account-members Assigned Members
[role: member]
Hide this panel.

[role: manager]
Hide it when no Member exists in the application, except that a load error still shows the panel. Keep pane actions upper-right and row removal beside its target.

[state: retired]
Read-only; hide assign and remove.

## #assign-members Assign and remove Members
[role: manager]
Open a multi-select dialog, including inactive Members. An empty selection removes every assignment. Failed saves retain the selection; row removal requires confirmation. Access changes immediately after success.

[role: manager][device: phone]
Full-screen assignment dialog.
`;
