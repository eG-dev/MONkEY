namespace PocketMonkey.Host.Services;

public enum LedgerError
{
    InvalidAmount,
    InvalidComment,
    InvalidIdempotencyKey,
    InvalidSource,
    NotFound,
    AccountRetired,
    AlreadyInitialized,
    NotInitialized,
    IdempotencyConflict,
    BalanceOverflow,
    InvalidPageSize,
    InvalidHistorySource,
    InvalidCursor,
    TransactionHistoryExpired,
    HistoryRetentionChanged
}