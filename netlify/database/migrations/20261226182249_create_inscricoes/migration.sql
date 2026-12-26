CREATE TABLE "inscricoes" (
	"id" serial PRIMARY KEY,
	"nome" text NOT NULL,
	"telefone" text NOT NULL,
	"autoriza_fotos" boolean NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"planilha_tentativa_em" timestamp with time zone,
	"planilha_em" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "inscricoes_nome_telefone_idx" ON "inscricoes" ("nome","telefone");