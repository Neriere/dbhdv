import type { JobPlanState } from "./types";

const STORAGE_KEY_JOB_PLAN_V2 = "dofus_job_leveling_plan_v2";

export function getStoredJobPlanV2(): JobPlanState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_JOB_PLAN_V2);
    if (!raw) return null;
    return JSON.parse(raw) as JobPlanState;
  } catch (err) {
    console.warn("[jobLevelingService] Error cargando plan guardado v2:", err);
    return null;
  }
}

export function saveStoredJobPlanV2(plan: JobPlanState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_JOB_PLAN_V2, JSON.stringify(plan));
    window.dispatchEvent(new CustomEvent("dofus_job_plan_v2_updated", { detail: plan }));
  } catch (err) {
    console.warn("[jobLevelingService] Error guardando plan v2:", err);
  }
}

export function clearStoredJobPlanV2(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_JOB_PLAN_V2);
    window.dispatchEvent(new CustomEvent("dofus_job_plan_v2_cleared"));
  } catch (err) {
    console.warn("[jobLevelingService] Error limpiando plan v2:", err);
  }
}
