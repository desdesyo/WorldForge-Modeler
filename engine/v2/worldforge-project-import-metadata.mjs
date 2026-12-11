const MAX_METADATA_BYTES = 1_000_000;

const isPlainObject = value => value !== null &&
  typeof value === "object" &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

/**
 * Remove diagnostic command history before importing a shared project.
 * Command history is not model state; it can exceed the typed command's 1 MB
 * metadata envelope even when the actual editable project metadata is small.
 */
export function prepareWorldForgeImportMetadata(metadata) {
  if (metadata == null) return {};
  if (!isPlainObject(metadata)) throw new TypeError("Shared project metadata must be a plain object.");

  const prepared = { ...metadata };
  delete prepared.commandHistory;

  let serialized;
  try {
    serialized = JSON.stringify(prepared);
  } catch {
    throw new TypeError("Shared project metadata must be JSON-serializable.");
  }
  if (typeof serialized !== "string" || new TextEncoder().encode(serialized).length > MAX_METADATA_BYTES) {
    throw new RangeError("Shared project metadata exceeds the 1 MB import limit after removing diagnostic history.");
  }
  return prepared;
}
