import type { Client } from "@libsql/client";
import { ensureDefaultPriceProfile } from "./serverProfiles.js";
import { ensureRunesInDatabase } from "./queries/items.js";

export async function ensureDefaultSeeds(_db?: Client): Promise<void> {
  // Asegurar perfiles de servidor base (monocuenta, sombras, etc.)
  try {
    await ensureDefaultPriceProfile();
  } catch (err) {
    console.warn("[Seeds] Advertencia en ensureDefaultPriceProfile:", err);
  }

  // Asegurar catálogo base de runas para el taller de forjamagia
  try {
    await ensureRunesInDatabase();
  } catch (err) {
    console.warn("[Seeds] Advertencia en ensureRunesInDatabase:", err);
  }
}
