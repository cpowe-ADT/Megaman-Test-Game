/**
 * Save copies. File safety (V11-07): what is kept beside a stored value so one bad write or one unreadable file never costs a
 * campaign. `<key>.bak` is the last good text before the newest write; `<key>.corrupt` is the last text that would not
 * read, kept so it can still be rescued by hand; `<key>.previous` is the campaign a new one replaced, kept until the new
 * one has real progress. The stored text itself is never changed here: same key, same format,
 * same version. Works on anything with getItem and setItem, so it is tested without a browser.
 */
export type TextStorage = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>

type Readable = (text: string) => boolean

export type StoredRead = {
  /** The text to use, or null when there is nothing readable. */
  text: string | null
  /** `backup`: the main text was unreadable and `.bak` stood in for it; `lost`: neither would read. */
  source: 'main' | 'backup' | 'none' | 'lost'
}

export const backupKey = (key: string): string => `${key}.bak`
export const corruptKey = (key: string): string => `${key}.corrupt`
export const previousKey = (key: string): string => `${key}.previous`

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

function tryRemove(storage: TextStorage, key: string): boolean {
  try {
    storage.removeItem?.(key)
    return storage.getItem(key) === null
  } catch {
    return false
  }
}

/**
 * Reads `key`. Text that will not read moves to `.corrupt` and `.bak` takes its place, so the next read is a normal
 * one. Only an absent key is "no save": an empty string is damage. Throws when the store itself refuses to answer.
 */
export function readStored(storage: TextStorage, key: string, readable: Readable = readsAsObject): StoredRead {
  const text = storage.getItem(key)
  if (text === null) return { text: null, source: 'none' }
  if (readable(text)) return { text, source: 'main' }
  if (text && storage.getItem(corruptKey(key)) !== text) trySet(storage, corruptKey(key), text)
  const backup = storage.getItem(backupKey(key))
  if (backup === null || !readable(backup)) return { text: null, source: 'lost' }
  trySet(storage, key, backup)
  return { text: backup, source: 'backup' }
}

/**
 * Writes `key`, keeping the text it replaces as `.bak` when that text reads. A damaged file never replaces a good
 * backup, and writing the same text again keeps the older backup. When storage is full the backup gives up its room
 * first (the campaign matters more), but only while the main text is itself good. Returns false when nothing was
 * written, which includes a store that will not say what it holds: that text may be a campaign.
 */
export function writeStored(storage: TextStorage, key: string, text: string, readable: Readable = readsAsObject): boolean {
  let current: string | null
  try {
    current = storage.getItem(key)
  } catch {
    return false
  }
  if (current === text) return true
  const currentReads = current !== null && readable(current)
  if (currentReads) trySet(storage, backupKey(key), current as string)
  if (trySet(storage, key, text)) return true
  if (!currentReads) return false
  tryRemove(storage, backupKey(key))
  return trySet(storage, key, text)
}

/** Deleting a save deletes its copies too: a deleted campaign must not come back. False when the store kept any of them. */
export function removeStored(storage: TextStorage, key: string): boolean {
  const removed = tryRemove(storage, key)
  return removeCopies(storage, key) && removed
}

export function removeCopies(storage: TextStorage, key: string): boolean {
  return [backupKey(key), corruptKey(key), previousKey(key)].map((copy) => tryRemove(storage, copy)).every(Boolean)
}

/** After a new campaign: the read fallback would bring the old one back by itself, so only `.previous` may hold it. */
export function removeBackup(storage: TextStorage, key: string): boolean {
  return tryRemove(storage, backupKey(key))
}

export type PreviousCampaign<Profile> = { profile: Profile | null; save: string }

/**
 * Keeps the campaign a new one is about to replace, with its pilot. False when the store would not take it, and then
 * nothing may be replaced. `.bak` gives up its room if it must: it is an older copy of the same campaign.
 */
export function keepPrevious(storage: TextStorage, key: string, save: string, profile: unknown): boolean {
  const text = `{"profile":${JSON.stringify(profile ?? null)},"save":${save}}`
  if (trySet(storage, previousKey(key), text)) return true
  return tryRemove(storage, backupKey(key)) && trySet(storage, previousKey(key), text)
}

export function readPrevious<Profile>(storage: TextStorage, key: string, readable: Readable = readsAsObject): PreviousCampaign<Profile> | null {
  try {
    const text = storage.getItem(previousKey(key))
    if (text === null || !readsAsObject(text)) return null
    const value = JSON.parse(text) as { profile?: Profile | null; save?: unknown }
    const save = JSON.stringify(value.save) ?? ''
    return readable(save) ? { profile: value.profile ?? null, save } : null
  } catch {
    return null
  }
}

export function dropPrevious(storage: TextStorage, key: string): void {
  try {
    if (storage.getItem(previousKey(key)) !== null) tryRemove(storage, previousKey(key))
  } catch {
    // A store that will not answer keeps the copy, which is the safe side.
  }
}

export type VaultRead = { text: string | null; source: StoredRead['source'] | 'session' | 'refused' }

/**
 * One session's view of the store, for when the store stops cooperating (review of a099406):
 * - A write that fails is held here and served to every later read, so progress is not lost within the session; the
 *   next write that works carries it, because it was built from that read.
 * - A store that throws on a read may still hold a campaign. If this session has seen the text before, that copy
 *   stands in and changes to it are held for later. If not, the caller got a blank: nothing built on it is ever
 *   written, and it is dropped as soon as a read works.
 */
export class SaveVault {
  private readonly held = new Map<string, { text: string; mayWrite: boolean }>()
  private readonly lastGood = new Map<string, string>()
  private readonly refused = new Set<string>()

  read(storage: TextStorage, key: string, readable: Readable = readsAsObject): VaultRead {
    const held = this.held.get(key)
    if (held?.mayWrite) return { text: held.text, source: 'session' }
    try {
      const read = readStored(storage, key, this.known(key, readable))
      this.refused.delete(key)
      this.held.delete(key)
      if (read.text === null) this.lastGood.delete(key)
      else this.lastGood.set(key, read.text)
      return read
    } catch {
      this.refused.add(key)
      return { text: held?.text ?? this.lastGood.get(key) ?? null, source: 'refused' }
    }
  }

  write(storage: TextStorage, key: string, text: string, readable: Readable = readsAsObject): boolean {
    const mayWrite = !this.refused.has(key) || this.lastGood.has(key)
    if (mayWrite && writeStored(storage, key, text, this.known(key, readable))) {
      this.refused.delete(key)
      this.held.delete(key)
      this.lastGood.set(key, text)
      return true
    }
    this.held.set(key, { text, mayWrite })
    return false
  }

  /** Whether this session holds text for `key` that the store does not. */
  holds(key: string): boolean {
    return this.held.has(key)
  }

  /** A delete or a deliberate replacement: whatever this session was holding must not come back. */
  forget(key: string): void {
    this.held.delete(key)
    if (!this.refused.has(key)) this.lastGood.delete(key)
  }

  /** The full check parses and rebuilds a save, so text already seen to be good is not checked again. */
  private known(key: string, readable: Readable): Readable {
    const good = this.lastGood.get(key)
    return (text) => text === good || readable(text)
  }
}

export type SaveNotice = 'write_failed' | 'read_failed' | 'delete_failed' | 'restored' | 'unreadable'

export const SAVE_NOTICE_TEXT: Readonly<Record<SaveNotice, string>> = {
  write_failed: 'SAVE FAILED: THIS BROWSER IS NOT KEEPING PROGRESS',
  read_failed: 'SAVE LOCKED BY THE BROWSER: PROGRESS IS ON HOLD',
  delete_failed: 'THE BROWSER REFUSED TO DELETE THE SAVE',
  restored: 'SAVE FILE DAMAGED: LAST GOOD COPY RESTORED',
  unreadable: 'SAVE FILE DAMAGED: IT COULD NOT BE READ'
}

/** Holds what the player should be told, once: a write failure shows a single time until a write works again. */
export class SaveNotices {
  private readonly waiting: SaveNotice[] = []
  private readonly told = new Set<SaveNotice>()
  private failing = false

  writeResult(ok: boolean): void {
    if (!ok && !this.failing) this.waiting.push('write_failed')
    this.failing = !ok
  }

  /** Trouble found on a read; true the first time (an unreadable file is read again at every menu). */
  once(notice: 'restored' | 'unreadable' | 'read_failed'): boolean {
    if (this.told.has(notice)) return false
    this.told.add(notice)
    this.waiting.push(notice)
    return true
  }

  /** Something the player just asked for did not happen: said every time. */
  say(notice: SaveNotice): void {
    this.waiting.push(notice)
  }

  /** The next notice, or null; a menu calls this as it opens and shows the line. */
  take(): SaveNotice | null {
    return this.waiting.shift() ?? null
  }
}
