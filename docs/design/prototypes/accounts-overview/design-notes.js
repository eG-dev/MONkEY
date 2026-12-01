PrototypeReview.designNotes`
## #overview-heading Access and management
[role: manager]
Offer Manage accounts.

[role: member]
Show assigned active accounts only, read-only.

## #overview-accounts Account cards
Cards open account details and never list assigned Members; Accounts and Account details show assignments. Include loading, empty and error/retry states.

[role: manager][state: empty]
Create first account opens the name dialog, then the new uninitialized account.

[role: member][state: empty]
Explain missing assignments without a create action.

[device: phone]
One full-width card per row.

## #overview-account-ben Uninitialized card
Special-state badges sit upper-right.

[state: uninitialized]
Show identity and Not initialized, without balance or allowance; put the initialize-first hint at the bottom.

## #overview-allowance-emma Allowance execution
Put execution information on a second row. Successful and scheduled information is dimmed; failed execution is explicitly labelled for both roles. Amounts retain their sign-based colors.
`;
