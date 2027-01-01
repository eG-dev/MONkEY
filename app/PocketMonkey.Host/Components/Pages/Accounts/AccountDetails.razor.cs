using Microsoft.AspNetCore.Components;
using PocketMonkey.Host.Contracts.Accounts;
using PocketMonkey.Host.Contracts.Authentication;
using PocketMonkey.Host.Identity;
using PocketMonkey.Host.Services;
using PocketMonkey.Storage.Entities;

namespace PocketMonkey.Host.Components.Pages.Accounts;

public partial class AccountDetails
{
    [Parameter, EditorRequired] public string AccountId { get; set; } = "";
    private AccountResponse? account;
    private AllowanceResponse? allowance;
    private string dialog = "";
    private string name = "";
    private string amount = "";
    private string comment = "";
    private TransactionDraft deposit = new();
    private TransactionDraft withdrawal = new();
    private bool isDeposit;
    private TransactionDraft Draft => isDeposit ? deposit : withdrawal;
    private string TransactionMode => isDeposit ? "deposit" : "withdrawal";
    private string openingAmount = "";
    private string openingComment = "";
    private string postingKey = "";
    private string? saved;
    private string SavedMessageId { get; set; } = "account-details-saved";
    private string? policy;
    private bool enabled;
    private bool hasMembers;
    private int refreshVersion;
    private bool Editable => Access.Manager && account?.PurgeAtUtc == null;
    private string AllowanceAction => allowance?.Scheduled?.Enabled == true || allowance?.Current?.Enabled == true
        ? "editAllowance"
        : "setAllowance";

    private string Title => Text.Get("accounts." + (dialog switch
    {
        "rename" => "editNamed",

        "allowance" => AllowanceAction,

        "transaction" => isDeposit ? "depositTitle" : "withdrawalTitle",

        "opening-confirm" => "confirmOpeningTitle",

        _ => Editable ? "deleteAccount" : "reactivate"
    }), ("name", account?.Name));

    private string SubmitId => $"account-details-{dialog}-" + (dialog switch
    {
        "lifecycle" => "confirm",

        "rename" or "allowance" => "save",

        _ => "submit"
    });

    private string SubmitLabel => dialog switch
    {
        "transaction" => Text.Get(isDeposit ? "accounts.recordDeposit" : "accounts.recordWithdrawal"),

        "opening-confirm" => Text.Get("accounts.postOpening"),

        "lifecycle" => Title,

        _ => Text.Get("accounts.save")
    };

    protected override Task OnParametersSetAsync()
    {
        deposit = new();
        withdrawal = new();
        dialog = openingAmount = openingComment = "";
        allowance = null;
        hasMembers = false;
        saved = null;
        account = null;

        return Refresh();
    }

    private Task Refresh() => Access.ExecuteAsync(Load, false);

    private async Task Load(IServiceProvider services, SessionResponse user)
    {
        var memberId = Access.Manager ? null : user.Id;
        account = await services
            .GetRequiredService<AccountAdministration>()
            .FindAsync(AccountId, default, memberId);

        if (account == null)
        {
            Status.Fail("accounts.errors.not_found");
            return;
        }

        allowance = await services
            .GetRequiredService<AllowanceAdministration>()
            .FindAsync(AccountId, default, Access.Manager, memberId);

        if (Editable)
        {
            var users = await services
                .GetRequiredService<UserAdministration>()
                .ListAsync(default);

            hasMembers = users.Any(row => row.User.Role == UserRole.Member);
        }

        refreshVersion++;

        if (dialog == "members" && (!Editable || !hasMembers))
        {
            dialog = "";
        }
    }

    private sealed class TransactionDraft
    {
        public string Amount { get; set; } = "";
        public string Comment { get; set; } = "";
        public string PostingKey { get; } = Guid.NewGuid().ToString();
    }

    private string? PreviewBalance()
    {
        if (!CurrencyAmount.TryParse(account?.Balance, out var balance) ||
            !CurrencyAmount.TryParse(Canonical(Draft.Amount), out var cents) || cents <= 0)
        {
            return null;
        }

        if (isDeposit ? balance > long.MaxValue - cents : balance < long.MinValue + cents)
        {
            return null;
        }

        return CurrencyAmount.Format(isDeposit ? balance + cents : balance - cents);
    }

    private void OpenTransaction(LedgerEntrySource source)
    {
        isDeposit = source == LedgerEntrySource.Deposit;
        Open("transaction");
    }

    private void Open(string action)
    {
        Status.Clear();
        SavedMessageId = action == "allowance" ? "account-details-allowance-saved" : "account-details-saved";
        dialog = action;
        saved = policy = null;
        name = account!.Name;
        var config = allowance?.Scheduled ?? allowance?.Current;
        enabled = config?.Enabled ?? false;
        amount = action == "allowance" ? config?.Amount?.Replace(".", Text.Culture.NumberFormat.NumberDecimalSeparator) ?? "" : "";
        comment = "";
        postingKey = Guid.NewGuid().ToString();
    }

    private void Close()
    {
        if (Status.Busy)
        {
            return;
        }

        dialog = "";
        Status.Clear();
    }

    private async Task ImageSaved()
    {
        Close();
        saved = Text.Get("accounts.imageSaved");
        await Refresh();
    }

    private string Canonical(string input)
    {
        if (Text.Language == "de" && input.Contains('.'))
        {
            return "";
        }

        var value = input.Trim().Replace(Text.Culture.NumberFormat.NumberDecimalSeparator, ".");
        return CurrencyAmount.TryParse(value, out var cents) ? CurrencyAmount.Format(cents) : "";
    }

    private void ConfirmOpening()
    {
        var value = Canonical(openingAmount);

        if (value == "")
        {
            Status.Fail("accounts.errors.invalid_opening_amount");
            return;
        }

        Open("opening-confirm");
        amount = value;
        comment = openingComment;
    }

    private Task Save() => Access.ExecuteAsync(async (services, user) =>
    {
        var admin = services.GetRequiredService<AccountAdministration>();
        string? error;

        switch (dialog)
        {
            case "rename":
                var update = await admin.UpdateAsync(AccountId, new UpdateAccountRequest { Name = name }, default);
                error = update.Error switch
                {
                    null => null,

                    AccountError.DuplicateName => "account_name_taken",

                    AccountError.Retired => "account_retired",

                    AccountError.NotFound => "not_found",

                    _ => "invalid_account_name"
                };
                saved = Text.Get("accounts.savedNamed", ("name", name));
                break;

            case "lifecycle":
                if (Editable)
                {
                    error = (await admin.DeleteAsync(AccountId, default)).Error;

                    if (error == null)
                    {
                        Nav.NavigateTo("/accounts", true);
                        return;
                    }
                }
                else
                {
                    error = await admin.ReactivateAsync(AccountId, policy, default);
                    saved = Text.Get("accounts.reactivated");
                }
                break;

            case "allowance":
                var change = await services
                    .GetRequiredService<AllowanceAdministration>()
                    .SaveAsync(
                        AccountId,
                        new AllowanceRequest
                        {
                            Enabled = enabled,
                            Amount = enabled ? Canonical(amount) : null,
                            ExpectedRevisionId = allowance?.LatestRevisionId
                        },
                        user.Id,
                        default);
                error = change.Error;
                saved = Text.Get("accounts.allowanceSaved");
                break;

            case "opening-confirm":
            case "transaction":
                var ledger = services.GetRequiredService<LedgerAdministration>();
                var opening = dialog == "opening-confirm";
                var result = opening
                    ? await ledger.PostOpeningAsync(AccountId, new OpeningBalanceRequest
                        { Amount = amount, Comment = comment, IdempotencyKey = postingKey }, user.Id, default)
                    : await ledger.PostTransactionAsync(AccountId, new TransactionRequest
                        {
                            Amount = Canonical(Draft.Amount),
                            Comment = Draft.Comment,
                            IdempotencyKey = Draft.PostingKey,
                            Source = isDeposit ? LedgerEntrySource.Deposit : LedgerEntrySource.Withdrawal
                        }, user.Id, default);
                error = result.Error switch
                {
                    null => null,

                    LedgerError.InvalidAmount => opening ? "invalid_opening_amount" : "invalid_transaction_amount",

                    var code => System.Text.Json.JsonNamingPolicy.SnakeCaseLower.ConvertName(code.Value.ToString())
                };

                if (!opening && error == null)
                {
                    if (isDeposit)
                    {
                        deposit = new();
                    }
                    else
                    {
                        withdrawal = new();
                    }
                }

                saved = Text.Get(opening ? "accounts.openingSaved" : "accounts." + TransactionMode + "Saved");
                break;

            default:
                return;
        }

        if (error != null)
        {
            saved = null;
            Status.Fail("accounts.errors." + error);
            return;
        }

        dialog = "";
        await Load(services, user);
    });
}
