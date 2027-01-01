PrototypeReview.designNotes`
## #account-identity Account identity
[role: manager]
Edit the image and name on active accounts.
Choosing a file opens a square crop step with the same rounded corners as the avatar in the dialog: drag to move, slider or +/- to zoom, arrow keys to nudge. Applying the crop returns to the preview; Save uploads the cropped image. Photos up to 20 MiB can be selected without manual resizing.

[role: member]
Read-only details; no edit controls.

## #transaction-actions Deposit and withdrawal
[role: manager]
On active accounts with an opening balance, choose red − Withdraw or green + Deposit. The dialog title, amount sign and submit action reflect that choice. Close to change direction; each action retains its own draft on close or failure.
Above the input, show the current balance and preview the new balance as the amount changes. Show a dash until the amount is valid and positive. Balance colors reflect each balance's own sign.

[role: manager][device: phone]
Both actions open the same full-screen dialog.

## #account-balance Balance
Place the amount directly below its label, left-aligned.

## #opening-panel Opening balance
[role: manager][state: uninitialized]
Replace the summary with a signed opening amount form and confirm before posting.

[role: member][state: uninitialized]
Explain that no opening amount exists.

## #account-summary Account summary
Place balance and monthly allowance side by side, stacked on compact screens. Bookings follow below without a tab switch.

[state: uninitialized]
Hide the summary and Bookings until an opening amount is posted.

## #account-history Transactions
Show the newest ten transactions first. Load more appends up to ten older entries without scrolling back to the top. Show the loaded count and hide the button at the end. Show type, date and actor above the comment or allowance month. Align the amount at the trailing edge.

[device: phone]
Pair type and amount on the first line. Give the timestamp and actor the full width below it, keeping the actor together when possible. Show the comment or allowance month on its own line only when present.

[state: uninitialized]
Hide this panel.

## #allowance-filter Allowance credits only
Filter retained transactions to allowance credits and restart with the first ten matches. Pending or failed runs are alerts, not posted transactions; older credits may have expired from transaction history.

## #account-allowance Monthly allowance
Show current and scheduled settings.

[role: manager]
Set or edit the allowance on active accounts.

[state: uninitialized]
Hide this panel.

## #account-credit-alerts Credit run alerts
Pending uses an info alert with amount and business month; failures use an error alert above transactions.
Failures also appear on the corresponding Overview card.

[role: manager]
Show available attempt details and safe failure reasons.

[state: retired]
Automatic retries are paused.

[state: uninitialized]
Hide this panel.

## #account-actions Delete account
[role: manager]
Open the actions menu and confirm deletion; delete or retire according to authoritative history/retention rules.

[role: manager][device: phone]
Full-screen confirmation.

## #reactivate-account Reactivate account
[role: manager][state: retired]
Details are read-only. Reactivate asks to credit or drop outstanding allowance months when any exist.

## #members-toggle Member assignments
[role: manager]
Open a dialog listing all Members, including inactive ones. Each switch saves its assignment immediately; while saving, prevent overlapping changes. On failure, retain the committed state and allow retry. Hide the trigger when no Member exists.

[state: retired]
Hide assignment editing.
`;
