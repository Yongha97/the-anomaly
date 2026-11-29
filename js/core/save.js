// Save storage. localStorage is the synchronous primary store; inside the Capacitor app the save is
// mirrored to native Preferences too, because iOS may clear a WebView's localStorage under storage pressure.
const KEY = "the-anomaly:save";
const BACKUP = `${KEY}:prev`;

const nativePrefs = () => globalThis.Capacitor?.Plugins?.Preferences ?? null;

function parse(raw) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    // Minimal shape check: anything else is treated as corrupt.
    return data && typeof data === "object" && Array.isArray(data.members) && typeof data.day === "number" ? data : null;
  } catch {
    return null;
  }
}

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // blocked storage (private mode, sandboxed iframe)
  }
}

// Latest good save, falling back to the previous one if the latest is unreadable.
export function readSave() {
  const store = storage();
  if (!store) return null;
  try {
    return parse(store.getItem(KEY)) ?? parse(store.getItem(BACKUP));
  } catch {
    return null;
  }
}

export function writeSave(data) {
  const json = JSON.stringify(data);
  const store = storage();
  try {
    if (store) {
      // Keep the previous save as a backup in case this write is interrupted or turns out corrupt.
      const previous = store.getItem(KEY);
      if (previous) store.setItem(BACKUP, previous);
      store.setItem(KEY, json);
    }
  } catch {
    // Quota exceeded or storage blocked: the game keeps running, it just isn't saved.
  }
  nativePrefs()?.set({ key: KEY, value: json }).catch(() => {});
}

export function clearSave() {
  const store = storage();
  try {
    store?.removeItem(KEY);
    store?.removeItem(BACKUP);
  } catch {
    // nothing to clear
  }
  nativePrefs()?.remove({ key: KEY }).catch(() => {});
}

// In the native app, recover a save that only survives in Preferences (localStorage was wiped).
export async function readNativeSave() {
  const prefs = nativePrefs();
  if (!prefs) return null;
  try {
    const { value } = await prefs.get({ key: KEY });
    return parse(value);
  } catch {
    return null;
  }
}
