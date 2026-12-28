/**
 * Which decoded music tracks may stay in memory.
 *
 * Decoded music is raw PCM: 256KB per second of stereo at 32kHz, so an 80s stage song holds about 20MB. Tracks are therefore decoded when their cue is asked for and dropped as soon as
 * nothing will play them: the track that is playing stays, the track that was asked for stays (it may
 * still be loading while the previous one plays on), everything else goes.
 */
export function musicKeysToEvict(
  residentKeys: readonly string[],
  playingKey: string | null | undefined,
  requestedKey: string | null | undefined
): string[] {
  const keep = new Set([playingKey, requestedKey].filter((key): key is string => Boolean(key)))
  return residentKeys.filter((key) => !keep.has(key))
}

/** Bytes a decoded AudioBuffer holds (Float32 samples per channel). */
export function decodedAudioBytes(buffer: { length: number; numberOfChannels: number }): number {
  return buffer.length * buffer.numberOfChannels * 4
}
