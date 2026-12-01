PrototypeReview.designNotes`
## #accounts-heading Manager account management
[role: manager]
Only Managers see this navigation destination. Members opening its direct link get an explanation and a return to Overview.

## #accounts-table Account rows
Rows and chevrons open details, where Members are assigned. Show special-state badges only; a dimmed meta line holds balance and allowance frequency, or No monthly allowance.

[device: phone]
Identity, wrapping badges and balance stay left; Members stay right. Hide the chevron.

## #member-filter Member filter
Show only accounts assigned to the selected Member. Hide the filter and Members column when no Member exists.

## #create-account Create account
Open the name dialog. Success opens the new uninitialized account; validation and failed saves retain input.

[device: phone]
Full-screen dialog.

## #accounts-row-ben Uninitialized row
[state: uninitialized]
Do not show a balance. The dimmed line asks to set the opening balance first.

## #retired-accounts Scheduled deletion
[role: manager][state: retired]
Open details to reactivate.

[role: manager][state: retired][device: phone]
Stack account identity and scheduled deletion information without overflow.
`;
