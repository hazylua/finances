# 0007. Store Pluggy item ids in plain text

Replaced by [0019](0019-remove-the-pluggy-provider.md).

Decided in Phase 6, during the security review.

## Context

The foundation doc asks that stored provider credentials be encrypted at rest. Each connection stores a Pluggy item id.

## Decision

Item ids are stored in plain text, with no application-level encryption.

## Why

The app stores no bank credentials. The owner connects banks inside Meu Pluggy, and Pluggy holds the consent. An item id is an identifier: reading data with it requires the Pluggy client id and secret, which live only in the server environment (`PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`), never in the database. Someone holding a database dump without the environment can't use the ids. Someone holding both has the decryption key too, since it would sit in the same environment.

## Consequences

- The secrets worth protecting are the environment variables: the Pluggy client secret, the webhook secret, the jobs token and the password hash. They belong in a file readable only by the service user, not in the repository (`.env` is ignored by git).
- The transactions themselves are the sensitive data in the database. They are protected by keeping Postgres off the network and by encrypting backups, which the README covers.
- If the app ever stores a real credential (a bank password, an OAuth refresh token), this decision no longer holds and that field needs encryption.
