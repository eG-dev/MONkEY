PrototypeReview.designNotes`
## #overview-heading Access and management
[role: manager]
Offer Manage accounts.

[role: member]
Show assigned active accounts only, read-only.

## #overview-accounts Account cards
Cards open account details and never list assigned Members; Accounts and Account details show assignments. Include loading, empty and error/retry states. Reserve a third of each card for a square portrait or a patterned initial. Keep the name, signed balance and status beside the image, never over it. Use up to three columns.

[role: manager][state: empty]
Create first account opens the name dialog, then the new uninitialized account.

[role: member][state: empty]
Explain missing assignments without a create action.

[device: phone]
One full-width card per row.

## #overview-account-ben Uninitialized card
Use the summary line for missing opening balances.

[state: uninitialized]
Show identity and Opening balance missing without balance or allowance.

## #overview-allowance-emma Allowance execution
Show scheduled changes ahead of the current rate. A pending or failed credit replaces the rate for both roles. Amounts retain sign-based colors.
`;
