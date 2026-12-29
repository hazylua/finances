import { z } from "./zod";

const KNOWN_CURRENCIES = new Set(Intl.supportedValuesOf("currency"));

export const currencyCodeSchema = z
  .string()
  .refine((code) => KNOWN_CURRENCIES.has(code), "Unknown ISO 4217 currency code");

export const moneySchema = z.object({
  amount: z.bigint(),
  currency: currencyCodeSchema,
});

export type Money = z.infer<typeof moneySchema>;

export function zeroMoney(currency: string): Money {
  return { amount: 0n, currency };
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amount: a.amount + b.amount, currency: a.currency };
}

export function subtractMoney(a: Money, b: Money): Money {
  return addMoney(a, negateMoney(b));
}

export function negateMoney(value: Money): Money {
  return { amount: -value.amount, currency: value.currency };
}

export function sumMoney(values: readonly Money[], currency: string): Money {
  return values.reduce(addMoney, zeroMoney(currency));
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot combine ${a.currency} and ${b.currency} amounts`);
  }
}

const fractionDigitsByCurrency = new Map<string, number>();

export function currencyFractionDigits(currency: string): number {
  let digits = fractionDigitsByCurrency.get(currency);
  if (digits === undefined) {
    digits =
      new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
    fractionDigitsByCurrency.set(currency, digits);
  }
  return digits;
}

export function toDecimalString(value: Money): `${number}` {
  const digits = currencyFractionDigits(value.currency);
  const sign = value.amount < 0n ? "-" : "";
  const magnitude = (value.amount < 0n ? -value.amount : value.amount)
    .toString()
    .padStart(digits + 1, "0");
  const whole = magnitude.slice(0, magnitude.length - digits);
  const fraction = magnitude.slice(magnitude.length - digits);
  return `${sign}${whole}${digits > 0 ? `.${fraction}` : ""}` as `${number}`;
}

export function toMajorUnits(value: Money): number {
  return Number(toDecimalString(value));
}

export const DECIMAL_AMOUNT_PATTERN = /^\d{1,15}(?:[.,]\d{1,4})?$/;

export function compareMagnitude(value: Money, decimal: string): number {
  const digits = currencyFractionDigits(value.currency);
  const [whole = "0", fraction = ""] = decimal.replace(",", ".").split(".");
  const scale = Math.max(digits, fraction.length);
  const magnitude =
    (value.amount < 0n ? -value.amount : value.amount) * 10n ** BigInt(scale - digits);
  const bound = BigInt(whole + fraction.padEnd(scale, "0"));
  if (magnitude === bound) return 0;
  return magnitude < bound ? -1 : 1;
}
