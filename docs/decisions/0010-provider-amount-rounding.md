# 0010. Convert provider amounts from their shortest decimal text

Decided in Phase 6.

## Context

Money is stored as integer minor units (`bigint`) with a currency. Pluggy sends amounts as JSON floats in major units. Multiplying a float by 100 picks up binary noise: `142.41 * 100` is `14241.000000000002`, and some values land just below the integer instead. Rounding that product can be off by a centavo, and rounding a purchase and its refund differently means they stop cancelling out.

## Decision

`toMinorUnits` in `src/pluggy/mapping.ts` takes the shortest decimal text that reads back as the float (JavaScript's `String(amount)`, so `"142.41"`), splits it at the point, and builds the integer from the digits. The number of decimals comes from the currency (two for BRL). Digits past that round half away from zero, the same way for negative and positive amounts. Text in exponent form only occurs for magnitudes far below a centavo and converts to 0. Amounts too large for a float to hold exactly throw a `RangeError` naming the currency. The provider turns that into an `unavailable` error, so the sync records a failed run, writes nothing, and the scheduled job moves on to the next connection.

## Consequences

- Every amount the provider sends with at most two decimals converts exactly, whatever the float noise.
- A purchase of -10.005 and its refund of 10.005 become -1001 and 1001, so they still sum to zero.
- Rounding happens only at this boundary. Inside the app, sums and differences are exact `bigint` arithmetic.
