import {
  JobCategory,
  TYPE_ID_TO_CRAFT_JOB_ID_MAP,
  TYPE_ID_TO_MAGE_JOB_ID_MAP,
  TYPE_NAME_TO_CRAFT_JOB_ID_MAP,
  TYPE_NAME_TO_MAGE_JOB_ID_MAP,
  USER_JOBS_DEFINITIONS,
} from "./userJobsDefinitions";

export {
  USER_JOBS_DEFINITIONS,
  TYPE_ID_TO_MAGE_JOB_ID_MAP,
  TYPE_ID_TO_CRAFT_JOB_ID_MAP,
  TYPE_NAME_TO_CRAFT_JOB_ID_MAP,
  TYPE_NAME_TO_MAGE_JOB_ID_MAP,
} from "./userJobsDefinitions";
export type { JobCategory, JobConfigDefinition } from "./userJobsDefinitions";

export interface UserJobSettings {
  enabled: boolean;
  jobs: Record<number, number>;
}

const STORAGE_KEY = "dofus_user_job_levels_v1";

export function getDefaultUserJobSettings(): UserJobSettings {
  const defaultJobs: Record<number, number> = {};
  USER_JOBS_DEFINITIONS.forEach((job) => {
    defaultJobs[job.id] = 200;
  });
  return {
    enabled: false,
    jobs: defaultJobs,
  };
}

let cachedSettings: UserJobSettings | null = null;

export function getUserJobSettings(): UserJobSettings {
  if (cachedSettings) return cachedSettings;
  if (typeof window === "undefined") return getDefaultUserJobSettings();

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedSettings = getDefaultUserJobSettings();
      return cachedSettings;
    }
    const parsed = JSON.parse(raw);
    const defaults = getDefaultUserJobSettings();
    cachedSettings = {
      enabled: Boolean(parsed.enabled),
      jobs: {
        ...defaults.jobs,
        ...(parsed.jobs || {}),
      },
    };
    return cachedSettings;
  } catch {
    cachedSettings = getDefaultUserJobSettings();
    return cachedSettings;
  }
}

export function saveUserJobSettings(settings: UserJobSettings): void {
  cachedSettings = { ...settings };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      window.dispatchEvent(
        new CustomEvent("dofus_user_jobs_updated", {
          detail: settings,
        }),
      );
    } catch (e) {
      console.warn("Error guardando ajustes de oficios:", e);
    }
  }
}

export function setUserJobLevel(jobId: number, level: number): void {
  const current = getUserJobSettings();
  const validLevel = Math.max(1, Math.min(200, Math.round(level) || 1));
  saveUserJobSettings({
    ...current,
    jobs: {
      ...current.jobs,
      [jobId]: validLevel,
    },
  });
}

export function setAllUserJobLevels(level: number, category?: JobCategory): void {
  const current = getUserJobSettings();
  const validLevel = Math.max(1, Math.min(200, Math.round(level) || 1));
  const newJobs = { ...current.jobs };
  USER_JOBS_DEFINITIONS.forEach((job) => {
    if (!category || job.category === category) {
      newJobs[job.id] = validLevel;
    }
  });
  saveUserJobSettings({
    ...current,
    jobs: newJobs,
  });
}

export function toggleUserJobsEnabled(enabled?: boolean): boolean {
  const current = getUserJobSettings();
  const nextEnabled = enabled !== undefined ? enabled : !current.enabled;
  saveUserJobSettings({
    ...current,
    enabled: nextEnabled,
  });
  return nextEnabled;
}

export interface UserJobCheckItem {
  jobId?: number;
  typeId?: number;
  level?: number;
  type?: string | { id?: number; name?: string | { es?: string; fr?: string; en?: string } } | null;
}

function resolveTypeName(type: UserJobCheckItem["type"]): string {
  if (typeof type === "string") return type;
  if (!type || typeof type !== "object") return "";
  if (typeof type.name === "string") return type.name;
  return type.name?.es || "";
}

export function canUserCraftItem(
  item: UserJobCheckItem | null | undefined,
  settings: UserJobSettings = getUserJobSettings(),
): boolean {
  if (!settings.enabled || !item) return true;

  const itemLevel = item.level || 1;
  const directJobId = item.jobId;
  const resolvedType = Number(
    item.typeId || (typeof item.type === "object" && item.type ? item.type.id : 0) || 0,
  );
  let typeJobId = TYPE_ID_TO_CRAFT_JOB_ID_MAP[resolvedType];

  if (!typeJobId) {
    const rawType = resolveTypeName(item.type);
    if (rawType) {
      typeJobId = TYPE_NAME_TO_CRAFT_JOB_ID_MAP[rawType.toLowerCase().trim()];
    }
  }

  const effectiveJobId = directJobId || typeJobId;
  if (!effectiveJobId) return true;

  const userLevel = settings.jobs[effectiveJobId] ?? 1;
  return userLevel >= itemLevel;
}

export function canUserMageItem(
  item: UserJobCheckItem | null | undefined,
  settings: UserJobSettings = getUserJobSettings(),
): boolean {
  if (!settings.enabled || !item) return true;

  const resolvedType = Number(
    item.typeId || (typeof item.type === "object" && item.type ? item.type.id : 0) || 0,
  );
  let mageJobId = TYPE_ID_TO_MAGE_JOB_ID_MAP[resolvedType];

  if (!mageJobId) {
    const rawType = resolveTypeName(item.type);
    if (rawType) {
      mageJobId = TYPE_NAME_TO_MAGE_JOB_ID_MAP[rawType.toLowerCase().trim()];
    }
  }

  if (!mageJobId) return false;

  const itemLevel = item.level || 1;
  const userLevel = settings.jobs[mageJobId] ?? 1;
  return userLevel >= itemLevel;
}

export function canUserCraftOrMageItem(
  item: UserJobCheckItem | null | undefined,
  settings: UserJobSettings = getUserJobSettings(),
): boolean {
  if (!settings.enabled || !item) return true;
  return canUserCraftItem(item, settings) || canUserMageItem(item, settings);
}
