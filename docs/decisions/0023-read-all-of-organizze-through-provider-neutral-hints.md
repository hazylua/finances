# 0023. Read all of Organizze through provider-neutral hints

Amends [0021](0021-organizze-provider-with-settings-in-the-database.md).

## Context

0021 read accounts, cards and transactions, and asked `GET /balances` for each account's balance. Organizze's [API documentation](https://github.com/organizze/api-doc) has no such endpoint, so the first real sync would have failed. The API also has more the app can use: each transaction's category, the link between the two legs of a transfer, and which transactions pay a card bill. The app must stay usable on its own and with another provider in Organizze's place, so nothing about Organizze may leak into the domain.

The documentation also covers writing (creating and editing accounts, cards, categories, transactions and transfers) and budgets. The app only reads: Organizze stays unchanged by a sync.

## Decision

- **Balances come from transactions.** An account's balance is the sum of its paid transactions dated up to today, read from the account's creation date. Organizze's app keeps the opening balance as a transaction, so the sum matches what it shows. Long reads go a year per request, and each response is cut back to the window asked for, since Organizze widens every request to whole months.
- **Providers can say a transaction is a transfer.** `ImportedTransaction.transfer` is an optional flag; sync stores it as `transactions.provider_transfer`, and reports count those transactions as transfers without pairing them. Detection still pairs the rest. Organizze sets it for a transaction with an opposite transaction (a transfer between accounts) or a paid card (a bill payment), so paying a card bill doesn't count as spending on top of the purchases it pays.
- **Providers can name a transaction's category.** `TransactionChanges.categories` maps an external id to a category name and kind. Sync creates missing categories by name and files a new transaction under it when none of the user's categorization rules matches. A category that already exists keeps its kind, and a category the user picks in the app is never overwritten, as before. Organizze's categories carry no kind, so a category is an expense category when the transactions filed under it net to money out.
- The client sends `User-Agent: hazylua-finances (hazylua@proton.me)`, the app and a contact, as Organizze asks.

## Consequences

- Both hints are optional, so the fake provider and any future provider work unchanged, and the app keeps working with no provider at all.
- A first sync reads each account's whole history once more for its balance, a request per account per year.
- Subcategories come in under their own name, without their parent.
- Organizze budgets are not imported: the app has no budgets of its own yet, and importing them first would tie that feature to one provider.
- Whether the opening balance really is a transaction, and the sign of `balance_cents` on invoices, are still to check against the first real sync.
