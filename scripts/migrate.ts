import "dotenv/config";
import { database } from "../src/server/db/connection";
import { runPendingMigrations } from "../src/server/db/migrations/runner";
import { ensureDefaultSeeds } from "../src/server/db/seeds";

async function main() {
  console.log("=== EJECUTANDO MIGRACIONES DE BASE DE DATOS (DBHDV) ===");
  const { applied, skipped } = await runPendingMigrations(database);

  console.log(`Resumen: ${applied.length} aplicadas, ${skipped.length} omitidas/existentes.`);

  console.log("Verificando semillas base (perfiles y runas)...");
  await ensureDefaultSeeds(database);

  console.log("=== MIGRACIONES Y SEMILLAS COMPLETADAS CON EXITO ===");
}

main().catch((err) => {
  console.error("[Migrations CLI] Error fatal al ejecutar migraciones:", err);
  process.exit(1);
});
