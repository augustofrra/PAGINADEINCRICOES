import type { Config, Context } from "@netlify/functions";
import { and, asc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "../../db/index.js";
import { inscricoes } from "../../db/schema.js";

const PLANILHA =
  process.env.PLANILHA_URL ||
  "https://script.google.com/macros/s/AKfycbysNCbDMJGFohORIk_ktOdikhtfw7ZtbPawcd938nNVzeb8hCB09-b0s3X9z51iQJ0M/exec";

// Só letras, espaço, ponto, hífen e apóstrofo, começando por letra: o texto vai
// para uma planilha, onde um "=" ou "+" no início viraria fórmula.
const NOME = /^\p{L}[\p{L}\p{M} .'’-]{2,119}$/u;

function formatarTelefone(valor: string) {
  let d = valor.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`;
}

// Envia à planilha quem ainda não chegou lá: a inscrição atual e as que falharam antes.
async function enviarPendentes() {
  const livre = () =>
    and(
      isNull(inscricoes.planilhaEm),
      or(
        isNull(inscricoes.planilhaTentativaEm),
        lt(inscricoes.planilhaTentativaEm, new Date(Date.now() - 60_000)),
      ),
    );
  const pendentes = await db
    .select({ id: inscricoes.id })
    .from(inscricoes)
    .where(livre())
    .orderBy(asc(inscricoes.id))
    .limit(10);

  await Promise.all(
    pendentes.map(async ({ id }) => {
      const [p] = await db
        .update(inscricoes)
        .set({ planilhaTentativaEm: new Date() })
        .where(and(eq(inscricoes.id, id), livre()))
        .returning();
      if (!p) return;
      try {
        // O Apps Script grava a linha e então responde 200 ou um redirecionamento.
        const r = await fetch(PLANILHA, {
          method: "POST",
          redirect: "manual",
          body: new URLSearchParams({
            nome: p.nome,
            tel: p.telefone,
            foto: p.autorizaFotos ? "Sim" : "Não",
          }),
          signal: AbortSignal.timeout(25_000),
        });
        if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
        await db.update(inscricoes).set({ planilhaEm: new Date() }).where(eq(inscricoes.id, id));
      } catch (e) {
        console.error(`Inscrição ${id} não chegou à planilha:`, e instanceof Error ? e.message : e);
      }
    }),
  );
}

export default async (req: Request, context: Context) => {
  const dados = await req.json().catch(() => null);
  const nome = String(dados?.nome ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
  const telefone = formatarTelefone(String(dados?.tel ?? ""));

  if (!NOME.test(nome) || !nome.includes(" "))
    return Response.json({ erro: "Digite seu nome completo, só com letras." }, { status: 400 });
  if (!telefone)
    return Response.json({ erro: "Digite um telefone válido com DDD." }, { status: 400 });
  if (dados.foto !== true)
    return Response.json({ erro: "Para se inscrever é preciso autorizar as fotos." }, { status: 400 });

  await db.insert(inscricoes).values({ nome, telefone, autorizaFotos: true }).onConflictDoNothing();
  context.waitUntil(
    enviarPendentes().catch((e) => console.error("Falha ao enviar pendentes:", e?.message)),
  );
  return Response.json({ ok: true });
};

export const config: Config = {
  path: "/api/inscricoes",
  method: "POST",
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
