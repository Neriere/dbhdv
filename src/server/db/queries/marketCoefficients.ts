import { database } from "../connection.js";
import { getActivePriceProfileId } from "../serverProfiles.js";
import { invalidateServerBootstrapCache } from "./sync.js";

export async function getProfileCoefficients(profileId?: number): Promise<{
  coefficients: Record<number, number>;
  coefficientUpdatedAt: Record<number, number>;
  coefficientSourceUpdatedAt: Record<number, number>;
  manualEdits: Record<number, number>;
  activePriceProfileId: number;
}> {
  const pid = profileId || (await getActivePriceProfileId());
  const result = await database.execute({
    sql: `SELECT item_id, coefficient, updated_at, source_updated_at, is_manual, manual_updated_at
          FROM profile_coefficients WHERE profile_id = ?`,
    args: [pid],
  });
  const coefficients: Record<number, number> = {};
  const coefficientUpdatedAt: Record<number, number> = {};
  const coefficientSourceUpdatedAt: Record<number, number> = {};
  const manualEdits: Record<number, number> = {};
  for (const row of result.rows) {
    const itemId = Number(row.item_id);
    const updatedAt = Number(row.updated_at) || 0;
    const sourceUpdatedAt = Number(row.source_updated_at) || 0;
    coefficients[itemId] = Number(row.coefficient);
    coefficientUpdatedAt[itemId] = sourceUpdatedAt > 0 ? sourceUpdatedAt : updatedAt;
    if (sourceUpdatedAt > 0) {
      coefficientSourceUpdatedAt[itemId] = sourceUpdatedAt;
    }
    if (Number(row.is_manual) === 1) {
      manualEdits[itemId] = Number(row.manual_updated_at) || updatedAt;
    }
  }
  return {
    coefficients,
    coefficientUpdatedAt,
    coefficientSourceUpdatedAt,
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
  sourceUpdatedAt?: number,
) {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  const ts = updatedAt && updatedAt > 0 ? updatedAt : Date.now();
  const sourceTs = sourceUpdatedAt && sourceUpdatedAt > 0 ? sourceUpdatedAt : ts;
  const validCoeff = Math.max(1, Math.min(10000, Number(coefficient) || 100));
  const manualFlag = isManual ? 1 : 0;
  const manualTs = isManual ? ts : 0;

  await database.execute({
    sql: `
      INSERT INTO profile_coefficients (
        profile_id, item_id, coefficient, updated_at, source_updated_at, is_manual, manual_updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id, item_id) DO UPDATE SET
        coefficient = excluded.coefficient,
        updated_at = excluded.updated_at,
        source_updated_at = excluded.source_updated_at,
        is_manual = excluded.is_manual,
        manual_updated_at = excluded.manual_updated_at
    `,
    args: [pid, itemId, validCoeff, ts, sourceTs, manualFlag, manualTs],
  });

  return await getProfileCoefficients(pid);
}

export async function bulkSaveProfileCoefficients(
  entries: Array<{
    itemId: number;
    coefficient: number;
    updatedAt?: number;
    sourceUpdatedAt?: number;
    isManual?: boolean;
  }>,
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
    sql: `SELECT item_id, updated_at, source_updated_at, is_manual, manual_updated_at
          FROM profile_coefficients WHERE profile_id = ?`,
    args: [pid],
  });
  const existingMap = new Map<
    number,
    { updatedAt: number; sourceUpdatedAt: number; isManual: number; manualUpdatedAt: number }
  >();
  for (const r of existingRows.rows) {
    const upd = Number(r.updated_at) || 0;
    existingMap.set(Number(r.item_id), {
      updatedAt: upd,
      sourceUpdatedAt: Number(r.source_updated_at) || 0,
      isManual: Number(r.is_manual) || 0,
      manualUpdatedAt: Number(r.manual_updated_at) || upd,
    });
  }

  let updatedCount = 0;
  let skippedCount = 0;

  for (const entry of entries) {
    const isManualEntry = isManualBatch || Boolean(entry.isManual);
    const sourceTs =
      Number(entry.sourceUpdatedAt) > 0
        ? Number(entry.sourceUpdatedAt)
        : Number(entry.updatedAt) > 0
          ? Number(entry.updatedAt)
          : 0;
    const existing = existingMap.get(Number(entry.itemId));

    if (forceOverwriteManual || !existing || isManualEntry) {
      updatedCount++;
    } else if (
      existing.isManual === 1 &&
      (sourceTs === 0 || existing.manualUpdatedAt >= sourceTs)
    ) {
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
      const sourceTs =
        Number(entry.sourceUpdatedAt) > 0
          ? Number(entry.sourceUpdatedAt)
          : Number(entry.updatedAt) > 0
            ? Number(entry.updatedAt)
            : 0;
      const effectiveUpdatedAt = sourceTs > 0 ? sourceTs : now;
      const manualTs = isManualEntry ? effectiveUpdatedAt : 0;

      if (isManualEntry || forceOverwriteManual) {
        return {
          sql: `
            INSERT INTO profile_coefficients (
              profile_id, item_id, coefficient, updated_at, source_updated_at, is_manual, manual_updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(profile_id, item_id) DO UPDATE SET
              coefficient = excluded.coefficient,
              updated_at = excluded.updated_at,
              source_updated_at = excluded.source_updated_at,
              is_manual = excluded.is_manual,
              manual_updated_at = excluded.manual_updated_at
          `,
          args: [
            pid,
            entry.itemId,
            validCoeff,
            effectiveUpdatedAt,
            sourceTs,
            isManualEntry ? 1 : 0,
            manualTs,
          ],
        };
      }

      return {
        sql: `
          INSERT INTO profile_coefficients (
            profile_id, item_id, coefficient, updated_at, source_updated_at, is_manual, manual_updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(profile_id, item_id) DO UPDATE SET
            coefficient = excluded.coefficient,
            updated_at = excluded.updated_at,
            source_updated_at = excluded.source_updated_at,
            is_manual = 0,
            manual_updated_at = 0
          WHERE profile_coefficients.is_manual = 0
             OR (excluded.source_updated_at > 0 AND excluded.source_updated_at > profile_coefficients.manual_updated_at)
        `,
        args: [pid, entry.itemId, validCoeff, effectiveUpdatedAt, sourceTs, 0, 0],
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
