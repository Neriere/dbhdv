import { database } from "./connection.js";
import { runPendingMigrations } from "./migrations/runner.js";
import { ensureDefaultSeeds } from "./seeds.js";

export * from "./migrations/types.js";
export * from "./migrations/runner.js";
export * from "./seeds.js";

let initDbPromise: Promise<void> | null = null;

/**
 * Inicializa la base de datos aplicando de forma idempotente las migraciones
 * pendientes registradas en _migrations y asegurando las semillas base.
 */
export async function initDB(): Promise<void> {
  if (initDbPromise) return initDbPromise;

  initDbPromise = (async () => {
    try {
      const { applied, skipped } = await runPendingMigrations(database);
      if (applied.length > 0) {
        console.log(`[Database] Se aplicaron ${applied.length} migraciones nuevas.`);
      }

      await ensureDefaultSeeds(database);

      console.log("[Database] Database initialized successfully.");
    } catch (e) {
      console.warn("[Database] Initialization warning (running in resilience mode):", e);
    }
  })();

  return initDbPromise;
}
