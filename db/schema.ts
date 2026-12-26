import { pgTable, serial, text, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const inscricoes = pgTable(
  "inscricoes",
  {
    id: serial().primaryKey(),
    nome: text().notNull(),
    telefone: text().notNull(),
    autorizaFotos: boolean("autoriza_fotos").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    // Última tentativa de envio à planilha; evita dois envios simultâneos da mesma pessoa.
    planilhaTentativaEm: timestamp("planilha_tentativa_em", { withTimezone: true }),
    // Preenchido quando a planilha do Google aceitou a inscrição.
    planilhaEm: timestamp("planilha_em", { withTimezone: true }),
  },
  (t) => [uniqueIndex("inscricoes_nome_telefone_idx").on(t.nome, t.telefone)],
);
