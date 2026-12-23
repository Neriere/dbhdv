const REMOTE_DOFUSDB_ICON_BASE = "https://api.dofusdb.fr/img/items";
const LOCAL_ICON_BASE = "/assets/icons/items";

function getConfiguredIconsBaseUrl(): string {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = metaEnv?.VITE_ICONS_BASE_URL || "";
    return raw.trim().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function isLocalRuntime(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  const hostname = (window.location?.hostname || "").toLowerCase();
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".local")
  );
}

export function getRemoteDofusDbIconUrl(iconId: number | string): string {
  return `${REMOTE_DOFUSDB_ICON_BASE}/${iconId}.png`;
}

export function getLocalItemIconUrl(iconId: number | string): string {
  const configuredBase = getConfiguredIconsBaseUrl();
  if (configuredBase) {
    return `${configuredBase}/${iconId}.webp`;
  }
  if (isLocalRuntime()) {
    return `${LOCAL_ICON_BASE}/${iconId}.webp`;
  }
  return getRemoteDofusDbIconUrl(iconId);
}

export function extractIconIdFromUrl(url: string): string | null {
  if (!url || typeof url !== "string") {
    return null;
  }
  const localMatch = url.match(/\/(?:assets\/icons\/)?items\/(\d+)\.webp(?:$|[?#])/i);
  if (localMatch) {
    return localMatch[1];
  }
  const genericWebpMatch = url.match(/\/(\d+)\.webp(?:$|[?#])/i);
  if (genericWebpMatch) {
    return genericWebpMatch[1];
  }
  const remoteMatch = url.match(/api\.dofusdb\.fr\/img\/items\/(\d+)\.png(?:$|[?#])/i);
  if (remoteMatch) {
    return remoteMatch[1];
  }
  return null;
}
