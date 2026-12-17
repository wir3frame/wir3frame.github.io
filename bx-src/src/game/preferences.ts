// Preferences are optional. Retain a damaged value for recovery before the next
// normal write, and never clear a game database to repair a UI setting.
export function preference<T>(key: string, valid: (value: unknown) => value is T, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const data: unknown = JSON.parse(raw);
    if (valid(data)) return data;
  } catch {
    // Continue below with defaults.
  }
  try {
    if (raw !== null && localStorage.getItem(key + ".recovery") === null) localStorage.setItem(key + ".recovery", raw);
  } catch {
    // Storage may be unavailable or full.
  }
  console.warn("Using defaults for unreadable BX setting", key);
  return fallback;
}

export function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(x => typeof x === "string");
}
