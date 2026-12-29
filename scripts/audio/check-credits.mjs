#!/usr/bin/env node
// Audio credits and quality gate (prompt 04 EVAL-P4-002, prompt 08 8.1, part 12h, V11-13).
//  1. Every .ogg/.wav under assets/audio is named in assets/audio/credits/README.md, and every audio
//     path the credits name exists on disk.
//  2. Every runtime music file (assets/audio/music, not source/) meets the one loudness target
//     (ffmpeg loudnorm, within the tolerance) and the true-peak ceiling, is in the music manifest, and
//     sounds the same just before its loop start and its loop end; stage loops last 60 to 90 seconds.
//  3. Every sound in assets/audio/sfx/generated/sfx-params.json has its rendered file, and every sound's
//     volume is the one its measured level asks for.
// Writes output/audio/check-credits.md and prints one result line; exits 1 on any failure.
//
//   node scripts/audio/check-credits.mjs          (npm run audio:check)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  LOOP_SEAM_MAX_DB,
  MUSIC_LOUDNESS_TARGET_LUFS,
  MUSIC_LOUDNESS_TOLERANCE_LU,
  MUSIC_TRUE_PEAK_MAX_DBTP,
  STAGE_LOOP_MAX_SECONDS,
  STAGE_LOOP_MIN_SECONDS,
  decodeMono,
  loopPointSeamDb,
  measureLoudness,
  round
} from './audio-lib.mjs'
import { measureSfxVolumes, volumeDrift } from './sfx-levels.mjs'

const ROOT = resolve(import.meta.dirname, '..', '..')
const CREDITS = 'assets/audio/credits/README.md'
const REPORT = 'output/audio/check-credits.md'

const MANIFEST = 'assets/audio/music/generated/music-manifest.json'

function audioFiles(dir) {
  const found = []
  for (const entry of readdirSync(resolve(ROOT, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...audioFiles(path))
    else if (/\.(ogg|wav)$/i.test(entry.name)) found.push(path.split('\\').join('/'))
  }
  return found.sort()
}

export function creditedPaths(markdown) {
  return [...new Set([...markdown.matchAll(/`(assets\/audio\/[^`]+\.(?:ogg|wav))`/gi)].map((match) => match[1]))].sort()
}

function main() {
  const failures = []
  const lines = []
  const credits = readFileSync(resolve(ROOT, CREDITS), 'utf8')
  const credited = creditedPaths(credits)
  const onDisk = audioFiles('assets/audio')
  for (const path of onDisk) if (!credited.includes(path)) failures.push(`${path}: on disk but not in ${CREDITS}`)
  for (const path of credited) if (!existsSync(resolve(ROOT, path))) failures.push(`${path}: credited but missing on disk`)

  const params = JSON.parse(readFileSync(resolve(ROOT, 'assets/audio/sfx/generated/sfx-params.json'), 'utf8'))
  for (const [name, entry] of Object.entries(params.sounds)) {
    if (!existsSync(resolve(ROOT, entry.file))) failures.push(`${entry.file}: sfx-params '${name}' has no rendered file (node scripts/audio/sfx-synth.mjs ${name})`)
  }

  // Sound volumes follow the measured level of every file (scripts/audio/sfx-levels.mjs).
  const levels = measureSfxVolumes()
  failures.push(...levels.problems, ...volumeDrift(levels.rows))

  lines.push('| Music file | Loop seconds | Loudness LUFS | True peak dBTP | Level step at the loop dB (250ms) | Result |', '| --- | ---: | ---: | ---: | ---: | --- |')
  const music = onDisk.filter((path) => path.startsWith('assets/audio/music/') && !path.includes('/source/'))
  const manifest = Object.values(JSON.parse(readFileSync(resolve(ROOT, MANIFEST), 'utf8')).tracks)
  for (const entry of manifest) if (!music.includes(entry.file)) failures.push(`${entry.file}: in the music manifest but missing on disk`)
  for (const path of music) {
    const problems = []
    const entry = manifest.find((row) => row.file === path)
    const loud = measureLoudness(resolve(ROOT, path))
    if (Math.abs(loud.integratedLufs - MUSIC_LOUDNESS_TARGET_LUFS) > MUSIC_LOUDNESS_TOLERANCE_LU) problems.push(`loudness ${loud.integratedLufs} LUFS is off the ${MUSIC_LOUDNESS_TARGET_LUFS}±${MUSIC_LOUDNESS_TOLERANCE_LU} target`)
    if (loud.truePeakDbtp > MUSIC_TRUE_PEAK_MAX_DBTP) problems.push(`true peak ${loud.truePeakDbtp} dBTP is over ${MUSIC_TRUE_PEAK_MAX_DBTP}`)
    let loopSeconds = null
    let seams = []
    if (!entry) problems.push(`not in ${MANIFEST}: render it with scripts/audio/compose.mjs`)
    else if (!entry.oneShot) {
      const samples = decodeMono(resolve(ROOT, path), entry.sampleRate)
      const regions = [entry, ...(entry.phaseTwo ? [entry.phaseTwo] : [])]
      seams = regions.map((region) => loopPointSeamDb(samples, entry.sampleRate, region.loopStart, region.loopEnd))
      loopSeconds = entry.loopEnd - entry.loopStart
      if (samples.length / entry.sampleRate < regions.at(-1).loopEnd) problems.push('the file ends before its loop does')
      if (seams.some((seam) => seam > LOOP_SEAM_MAX_DB)) problems.push(`the level steps ${seams.map((seam) => round(seam, 2)).join('/')}dB at the loop, over ${LOOP_SEAM_MAX_DB}dB`)
      if (entry.kind === 'stage' && (loopSeconds < STAGE_LOOP_MIN_SECONDS || loopSeconds > STAGE_LOOP_MAX_SECONDS)) problems.push(`a ${round(loopSeconds, 1)}s stage loop is outside ${STAGE_LOOP_MIN_SECONDS}-${STAGE_LOOP_MAX_SECONDS}s`)
    }
    if (problems.length) failures.push(`${path}: ${problems.join('; ')}`)
    lines.push(`| \`${path}\` | ${loopSeconds === null ? '-' : round(loopSeconds, 2)} | ${loud.integratedLufs} | ${loud.truePeakDbtp} | ${seams.map((seam) => round(seam, 2)).join(' / ') || '-'} | ${problems.length ? `FAIL: ${problems.join('; ')}` : 'PASS'} |`)
  }

  const status = failures.length ? 'FAIL' : 'PASS'
  const summary = `audio:check ${status}: ${onDisk.length} audio files, ${credited.length} credited, ${levels.rows.length} sounds at their level, ${music.length} music files at ${MUSIC_LOUDNESS_TARGET_LUFS}±${MUSIC_LOUDNESS_TOLERANCE_LU} LUFS, TP<=${MUSIC_TRUE_PEAK_MAX_DBTP}dBTP, loop step<=${LOOP_SEAM_MAX_DB}dB, ${failures.length} failures`
  mkdirSync(resolve(ROOT, 'output/audio'), { recursive: true })
  writeFileSync(
    resolve(ROOT, REPORT),
    [`# Audio credits and quality check`, '', summary, '', ...lines, '', failures.length ? '## Failures' : '', ...failures.map((failure) => `- ${failure}`), ''].join('\n')
  )
  for (const failure of failures) console.error(`FAIL ${failure}`)
  console.log(`${summary} (report ${relative(ROOT, resolve(ROOT, REPORT))})`)
  if (failures.length) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
