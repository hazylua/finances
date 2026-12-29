import type { CategoryKind } from "../categories";
import type { ImportedTransaction } from "../transactions";
import type { FakeDataset } from "./provider";

export const BANCO_EXEMPLO_CONNECTION = "fake-banco-exemplo";
export const BANCO_MODELO_CONNECTION = "fake-banco-modelo";

const brl = (amount: bigint) => ({ amount, currency: "BRL" });

function posted(
  externalId: string,
  accountExternalId: string,
  amount: bigint,
  date: string,
  description: string,
): ImportedTransaction {
  return {
    externalId,
    accountExternalId,
    amount: brl(amount),
    date,
    postingDate: date,
    description,
    counterparty: null,
    status: "posted",
  };
}

export const sampleDataset: FakeDataset = new Map([
  [
    BANCO_EXEMPLO_CONNECTION,
    {
      accounts: [
        {
          externalId: "exemplo-checking",
          name: "Conta Corrente",
          kind: "checking",
          balance: brl(511_266n),
        },
      ],
      transactions: [
        posted("exemplo-001", "exemplo-checking", 500_000n, "2026-11-05", "SALARIO"),
        posted(
          "exemplo-002",
          "exemplo-checking",
          -200_000n,
          "2026-11-06",
          "PIX ENVIADO - CONTA BANCO MODELO",
        ),
        posted(
          "exemplo-003",
          "exemplo-checking",
          -120_000n,
          "2026-11-10",
          "PIX ENVIADO - IMOBILIARIA CENTRO",
        ),
        posted(
          "exemplo-004",
          "exemplo-checking",
          -18_734n,
          "2026-11-16",
          "PAGAMENTO BOLETO - ENERGIA ELETRICA",
        ),
        posted("exemplo-005", "exemplo-checking", 500_000n, "2026-12-01", "SALARIO"),
        posted(
          "exemplo-006",
          "exemplo-checking",
          -150_000n,
          "2026-12-01",
          "PIX ENVIADO - CONTA BANCO MODELO",
        ),
      ],
    },
  ],
  [
    BANCO_MODELO_CONNECTION,
    {
      accounts: [
        { externalId: "modelo-checking", name: "Conta", kind: "checking", balance: brl(207_984n) },
        {
          externalId: "modelo-card",
          name: "Cartão de crédito",
          kind: "credit_card",
          balance: brl(-6_790n),
        },
      ],
      transactions: [
        posted(
          "modelo-001",
          "modelo-checking",
          200_000n,
          "2026-11-06",
          "Transferência recebida - Banco Exemplo",
        ),
        posted("modelo-002", "modelo-checking", -143_250n, "2026-11-20", "Pagamento de fatura"),
        posted("modelo-003", "modelo-checking", 1_234n, "2026-11-30", "Rendimento"),
        posted(
          "modelo-004",
          "modelo-checking",
          150_000n,
          "2026-12-01",
          "Transferência recebida - Banco Exemplo",
        ),
        posted("modelo-101", "modelo-card", -8_990n, "2026-11-02", "Padaria São João"),
        posted("modelo-102", "modelo-card", -45_210n, "2026-11-08", "Supermercado Bom Preço"),
        posted("modelo-103", "modelo-card", -10_000n, "2026-11-09", "Loja Online"),
        posted("modelo-104", "modelo-card", 4_500n, "2026-11-14", "Estorno parcial - Loja Online"),
        posted("modelo-105", "modelo-card", -7_990n, "2026-11-15", "Farmácia Central"),
        posted("modelo-106", "modelo-card", 7_990n, "2026-11-16", "Estorno - Farmácia Central"),
        posted("modelo-107", "modelo-card", -83_550n, "2026-11-18", "Posto Avenida"),
        posted("modelo-108", "modelo-card", 143_250n, "2026-11-21", "Pagamento recebido"),
        {
          externalId: "modelo-109",
          accountExternalId: "modelo-card",
          amount: brl(-6_790n),
          date: "2026-12-02",
          postingDate: null,
          description: "Restaurante Sabor Caseiro",
          counterparty: null,
          status: "pending",
        },
      ],
    },
  ],
]);

export const sampleCategories: readonly {
  name: string;
  kind: CategoryKind;
  descriptionsContaining: readonly string[];
}[] = [
  { name: "Salary", kind: "income", descriptionsContaining: ["SALARIO"] },
  { name: "Interest", kind: "income", descriptionsContaining: ["Rendimento"] },
  { name: "Rent", kind: "expense", descriptionsContaining: ["IMOBILIARIA"] },
  { name: "Utilities", kind: "expense", descriptionsContaining: ["ENERGIA ELETRICA"] },
  { name: "Food", kind: "expense", descriptionsContaining: ["Supermercado", "Padaria"] },
  { name: "Fuel", kind: "expense", descriptionsContaining: ["Posto"] },
  { name: "Restaurants", kind: "expense", descriptionsContaining: [] },
  { name: "Health", kind: "expense", descriptionsContaining: [] },
];
