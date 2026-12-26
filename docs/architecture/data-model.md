# Data model

POCKET MONkEY stores identity, accounts and financial records in `monkey.db`.
Start with **Accounts** for the current balance, **LedgerEntries** for retained
history and **AllowanceExecutions** for the outcome of a monthly credit.

The three views below cover the 15 tables mapped by
[PocketMonkeyDbContext](../../app/PocketMonkey.Storage/PocketMonkeyDbContext.cs).
They show selected columns. Repeated tables are the same records in each view.
Each relationship represents a database foreign key. The forked end means
zero or more rows and the double bar means exactly one. Multiple PK fields
form a composite primary key. UK marks a unique key.

## Who can see an account?

Managers administer accounts. A member can see the accounts assigned to that
user. The assignment joins a user to an account independently of role membership.

```mermaid
erDiagram
    AspNetUsers ||--o{ MemberAccountAssignments : receives
    Accounts ||--o{ MemberAccountAssignments : permits
    AspNetUsers ||--o{ AspNetUserRoles : holds
    AspNetRoles ||--o{ AspNetUserRoles : grants
    AspNetRoles ||--o{ AspNetRoleClaims : defines
    AspNetUsers ||--o{ AspNetUserClaims : has
    AspNetUsers ||--o{ AspNetUserLogins : has
    AspNetUsers ||--o{ AspNetUserTokens : has

    AspNetUsers {
        string Id PK
        string UserName
        string DisplayName
        bool IsActive
    }
    MemberAccountAssignments {
        string UserId PK, FK
        string AccountId PK, FK
    }
    Accounts {
        string Id PK
        string NormalizedName UK
    }
    AspNetUserRoles {
        string UserId PK, FK
        string RoleId PK, FK
    }
```

ASP.NET Core Identity supplies the role, claim, login and token tables.
Deleting a user cascades to their assignments. An account with assignments
cannot be deleted until those assignments are removed.

## What is the balance?

```mermaid
erDiagram
    Accounts ||--o{ LedgerEntries : records
    Accounts ||--o{ RetiredLedgerKeys : retains

    Accounts {
        string Id PK
        long BalanceMinorUnits "nullable"
        string ImageKey "nullable"
        datetime RetiredAtUtc "nullable"
    }
    LedgerEntries {
        string Id PK
        string AccountId FK
        long SequenceNumber UK
        string IdempotencyKey UK
        long AmountMinorUnits
        string Source
        int AllowanceMonth "nullable"
    }
    RetiredLedgerKeys {
        string IdempotencyKey PK
        string AccountId FK
        datetime RetiredAtUtc
    }
    LedgerMaintenanceStates {
        int Id PK "always 1"
        long LastAllocatedSequenceNumber
        long RetentionRevision
    }
    PendingImageDeletions {
        string ImageKey PK
    }
```

- **Opening an account.** A null balance means the opening entry is still
  pending. Zero is a valid initialized balance. A filtered unique index permits
  only one opening entry per account.
- **Posting a booking.** Amounts are signed integers in minor units. Deposits
  and allowance credits are positive, withdrawals negative. The ledger write
  and balance change commit together. The actor ID and display name are stored
  on the entry so history can be read without joining the current user profile.
- **Reading older history.** [Retention](../../app/PocketMonkey.Host/Services/TransactionRetention.cs)
  can remove eligible entries while preserving their idempotency keys and the
  account balance. Summing the remaining entries can therefore give the wrong
  balance. The singleton maintenance row tracks sequence allocation and retention.
- **Deleting an image.** Image bytes live under `images/`. The account holds
  the current image key. Pending deletions track files awaiting cleanup even
  after the account stops referencing them. Neither maintenance table needs
  a foreign key to a live ledger entry or image.

## Which allowance applies this month?

```mermaid
erDiagram
    Accounts ||--o{ AllowanceRevisions : configures
    Accounts ||--o{ AllowanceExecutions : receives
    AllowanceRevisions ||--o{ AllowanceExecutions : governs

    AllowanceRevisions {
        long SequenceNumber PK
        string Id UK
        string AccountId FK
        string PreviousRevisionId
        int EffectiveMonth
        bool Enabled
        long AmountMinorUnits "nullable"
    }
    AllowanceExecutions {
        long Id PK
        string AccountId FK
        string RevisionId FK
        int BusinessMonth
        string IdempotencyKey UK
        int Attempts
        datetime CreditedAtUtc "nullable"
        datetime DroppedAtUtc "nullable"
    }
```

1. A settings change appends a revision. The first uses an empty
   `PreviousRevisionId`. A unique pair of account and predecessor prevents
   competing successors. The application maintains this chain.
2. The [executor](../../app/PocketMonkey.Host/Services/AllowanceExecutor.cs)
   records at most one execution per account and business month (`YYYYMM`).
   Its `RevisionId` references the revision's unique `Id`, while
   `SequenceNumber` is the revision's primary key.
3. A successful credit shares its execution's `IdempotencyKey` with the ledger
   entry. A filtered unique index on account and allowance month prevents
   duplicate credits. The shared key has no foreign key constraint, so the
   execution can survive removal of the corresponding entry.

See the [EF Core snapshot](../../app/PocketMonkey.Storage/Migrations/PocketMonkeyDbContextModelSnapshot.cs)
for all columns and constraints, and the [application architecture](README.md)
for the services that read and write them.
