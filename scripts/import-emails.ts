import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { importEmail, sourceEmailSchema } from "../lib/ingest";
import { createServiceClient } from "../lib/supabase-config";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--check")) {
    throw new Error("Uso: npm run import:emails [-- --check]");
  }
  const input = JSON.parse(await readFile(resolve("data/emails.json"), "utf8")) as unknown;
  const emails = z.array(sourceEmailSchema).min(1).parse(input);
  if (new Set(emails.map((email) => email.id)).size !== emails.length) {
    throw new Error("El archivo contiene identificadores de origen repetidos.");
  }
  if (args.includes("--check")) {
    console.log(`Archivo válido: ${emails.length} correos con identificadores únicos.`);
    return;
  }

  const db = createServiceClient();
  const totals = { classified: 0, already_classified: 0, unclassified: 0, errors: 0 };
  for (const email of emails) {
    try {
      const { state } = await importEmail(db, email);
      totals[state]++;
    } catch (error) {
      totals.errors++;
      console.error(email.id, error instanceof Error ? error.message : "Error de importación");
    }
  }
  console.log(`Clasificados ahora: ${totals.classified}. Ya clasificados: ${totals.already_classified}. Pendientes: ${totals.unclassified}. Errores de importación: ${totals.errors}.`);
  if (totals.unclassified || totals.errors) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Error al leer los correos.");
  process.exitCode = 1;
});
