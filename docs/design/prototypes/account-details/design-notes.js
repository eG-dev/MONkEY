PrototypeReview.designNotes`
## #account-identity Account identity
[role: manager]
Edit the image and name on active accounts.
Choosing a file opens a square crop step in the dialog: drag to move, slider or +/- to zoom, arrow keys to nudge. Applying the crop returns to the preview; Save uploads the cropped image. Photos up to 20 MiB can be selected without manual resizing.

[role: member]
Read-only details; no edit controls.

## #record-transaction Record transaction
[role: manager]
After opening balance exists, open the deposit/withdrawal dialog. Preserve the draft on close and input after a failed save.

[role: manager][device: phone]
Wrap header actions and open the same dialog full-screen.

## #account-balance Balance
Place the amount directly below its label, left-aligned.

[role: manager][state: uninitialized]
Show a signed opening amount form below Balance and confirm before posting.

[role: member][state: uninitialized]
Explain that no opening amount exists.

## #details-tab-overview Account detail tabs
Overview opens first with the balance and allowance stacked, left-aligned and at most 760px wide, matching the Members pane and Profile settings. Bookings shows credit alerts and transactions; Members holds assignments. Switching tabs preserves the view state.

[state: uninitialized]
Hide Bookings until an opening amount is posted.

[role: member]
Hide Members.

## #account-history Transactions
Show the newest ten transactions first. Load more appends up to ten older entries without scrolling back to the top. Show the loaded count and hide the button at the end. Each single-column row leads with the amount and any comment, then shows the type, date, actor and allowance month.

[state: uninitialized]
Hide this panel.

## #allowance-filter Allowance credits only
Filter retained transactions to allowance credits and restart with the first ten matches. Pending or failed runs are alerts, not posted transactions; older credits may have expired from transaction history.

## #account-allowance Monthly allowance
Show current and scheduled settings.

[role: manager]
Configure allowance through Set allowance on active accounts.

[state: uninitialized]
Hide this panel.

## #account-credit-alerts Credit run alerts
Pending uses an info alert with amount and business month; failures use an error alert above transactions.
Failures also appear on Overview with a link to Bookings.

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

## #account-members Member assignments
[role: manager]
List all Members, including inactive ones. Each switch saves its assignment immediately; while saving, prevent overlapping changes. On failure, retain the committed state and allow retry. Hide the tab when no Member exists, except during loading or a load error.

[state: retired]
Show assignments read-only.
`;
