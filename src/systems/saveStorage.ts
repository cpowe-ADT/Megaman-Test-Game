/**
 * Save file safety (V11-07): what is kept beside a stored value so one bad write or one unreadable file never costs a
 * campaign. `<key>.bak` is the last good text before the newest write; `<key>.corrupt` is the last text that would not
 * read, kept so it can still be rescued by hand. The stored text itself is never changed here: same key, same format,
 * same version. Works on anything with getItem and setItem, so it is tested without a browser.
 */
export type TextStorage = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>

export type StoredRead = {
  /** The text to use, or null when there is nothing readable. */
  text: string | null
  /** `backup`: the main text was unreadable and `.bak` stood in for it; `lost`: neither would read. */
  source: 'main' | 'backup' | 'none' | 'lost'
}

export const backupKey = (key: string): string => `${key}.bak`
export const corruptKey = (key: string): string => `${key}.corrupt`

/** A stored value is only ever a JSON object; `null`, an array or cut-off text is damage, not an empty save. */
export function readsAsObject(text: string): boolean {
  try {
    const parsed = JSON.parse(text) as unknown
    return Boolean(parsed) && typeof parsed === 'object' && !Array.isArray(parsed)
  } catch {
    return false
  }
}

function trySet(storage: TextStorage, key: string, text: string): boolean {
  try {
    storage.setItem(key, text)
    return true
  } catch {
    return false
  }
}

function tryRemove(storage: TextStorage, key: string): void {
  try {
    storage.removeItem?.(key)
  } catch {
    // Storage that refuses a delete has nothing else to offer.
  }
}

/** Reads `key`. Unreadable text moves to `.corrupt` and `.bak` takes its place, so the next read is a normal one. */
export function readStored(storage: TextStorage, key: string, readable: (text: string) => boolean = readsAsObject): StoredRead {
  const text = storage.getItem(key)
  if (!text) return { text: null, source: 'none' }
  if (readable(text)) return { text, source: 'main' }
  if (storage.getItem(corruptKey(key)) !== text) trySet(storage, corruptKey(key), text)
  const backup = storage.getItem(backupKey(key))
  if (!backup || !readable(backup)) return { text: null, source: 'lost' }
  trySet(storage, key, backup)
  return { text: backup, source: 'backup' }
}

/**
 * Writes `key`, keeping the text it replaces as `.bak` when that text reads. A damaged file never replaces a good
 * backup, and writing the same text again keeps the older backup. When storage is full the backup gives up its room
 * first (the campaign matters more), but only while the main text is itself good. Returns false when nothing was written.
 */
export function writeStored(storage: TextStorage, key: string, text: string, readable: (text: string) => boolean = readsAsObject): boolean {
  let current: string | null = null
  try {
    current = storage.getItem(key)
  } catch {
    current = null
  }
  if (current === text) return true
  const currentReads = Boolean(current) && readable(current as string)
  if (currentReads) trySet(storage, backupKey(key), current as string)
  if (trySet(storage, key, text)) return true
  if (!currentReads) return false
  tryRemove(storage, backupKey(key))
  return trySet(storage, key, text)
}

/** Deleting a save deletes its copies too: a deleted campaign must not come back. */
export function removeStored(storage: TextStorage, key: string): void {
  tryRemove(storage, key)
  removeCopies(storage, key)
}

export function removeCopies(storage: TextStorage, key: string): void {
  tryRemove(storage, backupKey(key))
  tryRemove(storage, corruptKey(key))
}

export type SaveNotice = 'write_failed' | 'restored' | 'unreadable'

export const SAVE_NOTICE_TEXT: Readonly<Record<SaveNotice, string>> = {
  write_failed: 'SAVE FAILED: THIS BROWSER IS NOT KEEPING PROGRESS',
  restored: 'SAVE FILE DAMAGED: LAST GOOD COPY RESTORED',
  unreadable: 'SAVE FILE DAMAGED: IT COULD NOT BE READ'
}

/** Holds what the player should be told, once: a write failure shows a single time until a write works again. */
export class SaveNotices {
  private readonly waiting: SaveNotice[] = []
  private readonly damageTold = new Set<SaveNotice>()
  private failing = false

  writeResult(ok: boolean): void {
    if (!ok && !this.failing) this.waiting.push('write_failed')
    this.failing = !ok
  }

  /** Damage found on a read; true the first time (an unreadable file is read again at every menu). */
  damage(notice: 'restored' | 'unreadable'): boolean {
    if (this.damageTold.has(notice)) return false
    this.damageTold.add(notice)
    this.waiting.push(notice)
    return true
  }

  /** The next notice, or null; a menu calls this as it opens and shows the line. */
  take(): SaveNotice | null {
    return this.waiting.shift() ?? null
  }
}
