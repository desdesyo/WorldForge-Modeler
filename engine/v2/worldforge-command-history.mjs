const DEFAULT_MAX_ENTRIES = 24;
const DEFAULT_MAX_BYTES = 64 * 1024;

function compactValue(value, depth = 0) {
  if (value == null || typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") return value.length > 800 ? value.slice(0, 797) + "..." : value;
  if (depth >= 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 16).map(item => compactValue(item, depth + 1));
  if (typeof value === "object") {
    const output = {};
    for (const [key, item] of Object.entries(value).slice(0, 32)) output[key] = compactValue(item, depth + 1);
    return output;
  }
  return String(value).slice(0, 200);
}

function compactEntry(entry) {
  const command = entry?.command && typeof entry.command === "object"
    ? compactValue(entry.command)
    : { op: String(entry?.command?.op || "UNKNOWN") };
  const result = entry?.result && typeof entry.result === "object" ? entry.result : {};
  return {
    at: String(entry?.at || new Date(0).toISOString()).slice(0, 40),
    command,
    result: {
      ok: result.ok !== false,
      summary: compactValue(result.summary ?? result.command ?? result.target ?? ""),
      error: result.error ? compactValue(String(result.error)) : null
    }
  };
}

function byteLength(value) {
  return new TextEncoder().encode(value).length;
}

export function compactWorldForgeCommandHistory(history, options = {}) {
  const maxEntries = Math.max(1, Number(options.maxEntries) || DEFAULT_MAX_ENTRIES);
  const maxBytes = Math.max(1024, Number(options.maxBytes) || DEFAULT_MAX_BYTES);
  let entries = (Array.isArray(history) ? history : []).slice(-maxEntries).map(compactEntry);
  while (entries.length > 1 && byteLength(JSON.stringify(entries)) > maxBytes) entries.shift();
  if (byteLength(JSON.stringify(entries)) > maxBytes) {
    const last = entries.at(-1);
    if (last) {
      last.command = { op: String(last.command?.op || "UNKNOWN"), truncated: true };
      last.result.summary = String(last.result.summary || "").slice(0, 120);
      last.result.error = last.result.error ? String(last.result.error).slice(0, 240) : null;
    }
  }
  return entries;
}

export function cleanupInvalidWorldForgeCommandHistory(storage) {
  if (!storage) return 0;
  let removed = 0;
  for (const key of ["worldforge-command-history:null", "worldforge-command-history:undefined"]) {
    try { storage.removeItem(key); removed++; } catch { /* storage may be unavailable */ }
  }
  return removed;
}

export function readWorldForgeCommandHistory(storage, key) {
  if (!storage || typeof key !== "string" || !key || key.endsWith(":null") || key.endsWith(":undefined")) return [];
  try {
    const value = JSON.parse(storage.getItem(key) || "[]");
    return Array.isArray(value) ? compactWorldForgeCommandHistory(value) : [];
  } catch {
    return [];
  }
}

export function saveWorldForgeCommandHistory(storage, key, history, options = {}) {
  const bounded = compactWorldForgeCommandHistory(history, options);
  if (!storage || typeof key !== "string" || !key || key.endsWith(":null") || key.endsWith(":undefined")) {
    return { saved: false, history: bounded, reason: "no-valid-project-key" };
  }
  const attempts = [bounded.length, Math.min(12, bounded.length), Math.min(6, bounded.length), Math.min(3, bounded.length), Math.min(1, bounded.length)];
  const tried = new Set();
  for (const count of attempts) {
    if (!count || tried.has(count)) continue;
    tried.add(count);
    const candidate = bounded.slice(-count);
    try {
      storage.setItem(key, JSON.stringify(candidate));
      return { saved: true, history: candidate };
    } catch {
      // A full browser quota must never turn a successful model command into a failed command.
    }
  }
  try {
    storage.removeItem(key);
    const latest = bounded.slice(-1);
    if (latest.length) {
      storage.setItem(key, JSON.stringify(latest));
      return { saved: true, history: latest, pruned: true };
    }
  } catch {
    // Keep the bounded in-memory history; storage is optional diagnostics only.
  }
  return { saved: false, history: bounded, reason: "storage-quota" };
}
