PrototypeReview.designNotes`
## #accounts-heading Manager account management
[role: manager]
Only Managers see this navigation destination. Members opening its direct link get an explanation and a return to Overview.

## #accounts-table Account rows
Rows open details. Show assigned members, monthly allowance and balance in separate columns. The row menu opens details or the shared assignment dialog.

[device: desktop]
Show failed or pending credit badges below the name. Center the portrait against both lines.

[device: phone]
Align the name with the balance. Below it, show the colored allowance with a neutral monthly label or scheduled change. Omit empty values and member names. Keep assignments available in the row menu and give warnings their own line.

## #accounts-row-emma Assigned members
Use the row menu to change assignments without leaving Accounts. Hide the assignment action and Members column when no Member exists.

## #create-account Create account
Open the name dialog. Success opens the new uninitialized account; validation and failed saves retain input.

[device: phone]
Full-screen dialog.

## #accounts-row-ben Uninitialized row
[state: uninitialized]
Do not show a balance. Show the missing opening balance badge.

## #retired-accounts Scheduled deletion
[role: manager][state: retired]
Open details to reactivate.

[role: manager][state: retired][device: phone]
Stack account identity and scheduled deletion information without overflow.
`;
