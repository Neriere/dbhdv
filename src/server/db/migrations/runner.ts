import type { Client } from "@libsql/client";
import { MIGRATIONS } from "./definitions.js";

export async function applyPragmas(db: Client): Promise<void> {
  try {
    await db.execute("PRAGMA journal_mode = WAL;");
    await db.execute("PRAGMA synchronous = NORMAL;");
    await db.execute("PRAGMA temp_store = MEMORY;");
  } catch {
    // Los PRAGMAs locales se ignoran de forma segura en conexiones remotas Turso HTTP
  }
}

export async function ensureMigrationsTable(db: Client): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);
}

export async function getAppliedMigrationIds(db: Client): Promise<Set<string>> {
  const result = await db.execute("SELECT id FROM _migrations ORDER BY applied_at ASC");
  const appliedIds = new Set<string>();
  for (const row of result.rows) {
    if (typeof row.id === "string") {
      appliedIds.add(row.id);
    }
  }
  return appliedIds;
}

export async function runPendingMigrations(
  db: Client
): Promise<{ applied: string[]; skipped: string[] }> {
  await applyPragmas(db);
  await ensureMigrationsTable(db);

  const appliedIds = await getAppliedMigrationIds(db);
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) {
      skipped.push(migration.id);
      continue;
    }

    const start = Date.now();
    console.log(`[Migrations] Aplicando migración: ${migration.id} - ${migration.description}`);
    await migration.up(db);

    await db.execute({
      sql: "INSERT INTO _migrations (id, applied_at) VALUES (?, ?)",
      args: [migration.id, Date.now()],
    });

    const duration = Date.now() - start;
    console.log(`[Migrations] Migración ${migration.id} aplicada exitosamente en ${duration}ms.`);
    applied.push(migration.id);
  }

  if (applied.length === 0) {
    console.log(`[Migrations] Base de datos al día. ${skipped.length} migraciones ya registradas.`);
  }

  return { applied, skipped };
}
