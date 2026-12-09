import { database } from "../connection";
import { getActivePriceProfileId } from "../serverProfiles";
import { invalidateServerBootstrapCache } from "./sync";

export async function getProfileCoefficients(profileId?: number): Promise<{
  coefficients: Record<number, number>;
  coefficientUpdatedAt: Record<number, number>;
  manualEdits: Record<number, number>;
  activePriceProfileId: number;
}> {
  const pid = profileId || (await getActivePriceProfileId());
  const result = await database.execute({
    sql: "SELECT item_id, coefficient, updated_at, is_manual, manual_updated_at FROM profile_coefficients WHERE profile_id = ?",
    args: [pid],
  });
  const coefficients: Record<number, number> = {};
  const coefficientUpdatedAt: Record<number, number> = {};
  const manualEdits: Record<number, number> = {};
  for (const row of result.rows) {
    const itemId = Number(row.item_id);
    coefficients[itemId] = Number(row.coefficient);
    coefficientUpdatedAt[itemId] = Number(row.updated_at);
    if (Number(row.is_manual) === 1) {
      manualEdits[itemId] = Number(row.manual_updated_at) || Number(row.updated_at);
    }
  }
  return {
    coefficients,
    coefficientUpdatedAt,
    manualEdits,
    activePriceProfileId: pid,
  };
}

export async function setItemCoefficient(
  itemId: number,
  coefficient: number,
  profileId?: number,
  updatedAt?: number,
  isManual = true,
) {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  const ts = updatedAt || Date.now();
  const validCoeff = Math.max(1, Math.min(10000, Number(coefficient) || 100));
  const manualFlag = isManual ? 1 : 0;
  const manualTs = isManual ? ts : 0;

  await database.execute({
    sql: `
      INSERT INTO profile_coefficients (profile_id, item_id, coefficient, updated_at, is_manual, manual_updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id, item_id) DO UPDATE SET
        coefficient = excluded.coefficient,
        updated_at = excluded.updated_at,
        is_manual = excluded.is_manual,
        manual_updated_at = excluded.manual_updated_at
    `,
    args: [pid, itemId, validCoeff, ts, manualFlag, manualTs],
  });

  return await getProfileCoefficients(pid);
}

export async function bulkSaveProfileCoefficients(
  entries: Array<{ itemId: number; coefficient: number; updatedAt?: number; isManual?: boolean }>,
  profileId?: number,
  isManualBatch = false,
  forceOverwriteManual = false,
) {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  if (!entries || entries.length === 0) {
    const existing = await getProfileCoefficients(pid);
    return {
      ...existing,
      updatedCount: 0,
      skippedCount: 0,
      totalProcessed: 0,
    };
  }

  const now = Date.now();

  const existingRows = await database.execute({
    sql: "SELECT item_id, updated_at, is_manual FROM profile_coefficients WHERE profile_id = ?",
    args: [pid],
  });
  const existingMap = new Map<number, { updatedAt: number; isManual: number }>();
  for (const r of existingRows.rows) {
    existingMap.set(Number(r.item_id), {
      updatedAt: Number(r.updated_at) || 0,
      isManual: Number(r.is_manual) || 0,
    });
  }

  let updatedCount = 0;
  let skippedCount = 0;

  for (const entry of entries) {
    const isManualEntry = isManualBatch || Boolean(entry.isManual);
    const entryTs = isManualEntry
      ? (Number(entry.updatedAt) || now)
      : (Number(entry.updatedAt) > 0 ? Number(entry.updatedAt) : 0);
    const existing = existingMap.get(Number(entry.itemId));

    if (forceOverwriteManual || !existing) {
      updatedCount++;
    } else if (isManualEntry) {
      updatedCount++;
    } else if (existing.isManual === 1 && existing.updatedAt > entryTs) {
      skippedCount++;
    } else {
      updatedCount++;
    }
  }

  const chunkSize = 200;
  for (let i = 0; i < entries.length; i += chunkSize) {
    const chunk = entries.slice(i, i + chunkSize);
    const statements = chunk.map((entry) => {
      const isManualEntry = isManualBatch || Boolean(entry.isManual);
      const validCoeff = Math.max(1, Math.min(10000, Number(entry.coefficient) || 100));
      const entryTs = isManualEntry
        ? (Number(entry.updatedAt) || now)
        : (Number(entry.updatedAt) > 0 ? Number(entry.updatedAt) : 0);
      const manualTs = isManualEntry ? entryTs : 0;

      if (isManualEntry || forceOverwriteManual) {
        return {
          sql: `
            INSERT INTO profile_coefficients (profile_id, item_id, coefficient, updated_at, is_manual, manual_updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(profile_id, item_id) DO UPDATE SET
              coefficient = excluded.coefficient,
              updated_at = excluded.updated_at,
              is_manual = excluded.is_manual,
              manual_updated_at = excluded.manual_updated_at
          `,
          args: [pid, entry.itemId, validCoeff, entryTs, 1, manualTs],
        };
      }

      return {
        sql: `
          INSERT INTO profile_coefficients (profile_id, item_id, coefficient, updated_at, is_manual, manual_updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(profile_id, item_id) DO UPDATE SET
            coefficient = excluded.coefficient,
            updated_at = excluded.updated_at
          WHERE profile_coefficients.is_manual = 0
        `,
        args: [pid, entry.itemId, validCoeff, entryTs, 0, 0],
      };
    });

    await database.batch(statements, "write");
  }

  const result = await getProfileCoefficients(pid);
  return {
    ...result,
    updatedCount,
    skippedCount,
    totalProcessed: entries.length,
  };
}
