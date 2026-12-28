#!/usr/bin/env node
// Measures every shipped song against docs/audio/score-v2.md (V11-13): nobody on this project can hear, so the
// numbers stand in until Craig listens. Writes output/audio-review/v2-report.md, the compact table
// docs/audio/score-v2-measurements.md, and output/audio-review/listen.html, a page with a player per track (and
// the old track beside it where output/audio-review/old/ holds one). Needs ffmpeg.
//
//   node scripts/audio/measure-music.mjs
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { decodeStereo, encodeOgg, measureLoudness } from './audio-lib.mjs'
import { trackList } from './composer/arrange.mjs'
import { SR } from './composer/dsp.mjs'
import { measureChannels, sectionRange, spectralDistance } from './composer/measure.mjs'
import { BAND_TARGETS } from './composer/mix.mjs'
import { writtenPhrases } from './composer/scores.mjs'
import { dissonances, isChordTone, melodyStats, parsePhrase } from './composer/theory.mjs'

const ROOT = resolve(import.meta.dirname, '..', '..')
const OUT = resolve(ROOT, 'output/audio-review')
const REFERENCE = 'assets/audio/music/source/boss_loop.ogg'
const f1 = (value) => (value === null || value === undefined ? '-' : value.toFixed(1))
const f2 = (value) => value.toFixed(2)

function trackRow(id, entry, song) {
  const channels = decodeStereo(resolve(ROOT, entry.file), SR)
  const at = (seconds) => Math.round(seconds * SR)
  const region = entry.oneShot ? { from: 0, to: Math.min(channels[0].length, at(entry.loopBars * entry.barSeconds)) } : { from: at(entry.loopStart), to: at(entry.loopEnd) }
  const measured = measureChannels(channels, region)
  const loudness = measureLoudness(resolve(ROOT, entry.file))
  const sections = entry.oneShot ? null : sectionRange(channels, { loopStart: region.from, loopEnd: region.to, bar: at(entry.barSeconds) })
  // What the jump adds to the waveform: the loop start against the sample it replaces, the natural next one.
  const at0 = (i) => (channels[0][i] + channels[1][i]) / 2
  const click = entry.oneShot ? null : Math.max(...[entry, entry.phaseTwo].filter(Boolean).map((loop) => 20 * Math.log10(Math.max(1e-6, Math.abs(at0(at(loop.loopStart)) - at0(at(loop.loopEnd)))))))
  const strong = song.leadNotes.filter((note) => note.role !== 'run' && note.step % 8 === 0)
  const clashes = strong.filter((note) => !isChordTone(note.key, note.chord, note.midi)).length
  return {
    id, entry, measured, loudness, sections, click, strong: strong.length, clashes,
    phaseTwo: entry.phaseTwo ? spectralDistance(channels, region, { from: at(entry.phaseTwo.loopStart), to: at(entry.phaseTwo.loopEnd) }) : null
  }
}

function melodyTable() {
  const lines = ['| Phrase | Notes | Range (semitones) | MIDI | Repeats | Steps | Leaps of a 4th or more | Off the beat | Strong-beat clashes |', '| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |']
  const all = []
  for (const phrase of writtenPhrases()) {
    if (phrase.part === 'A2nd') continue
    const { notes } = parsePhrase(phrase.key, phrase.line)
    const stats = melodyStats(notes)
    all.push(stats)
    const pct = (value) => `${Math.round(value * 100)}%`
    lines.push(`| ${phrase.track} ${phrase.part} | ${stats.notes} | ${stats.range} | ${stats.low}-${stats.high} | ${pct(stats.repeated)} | ${pct(stats.steps)} | ${stats.leaps} (${pct(stats.leapShare)}) | ${pct(stats.offbeat)} | ${dissonances(phrase.key, notes, (bar) => phrase.chords[bar % phrase.chords.length]).length} |`)
  }
  const mean = (pick) => all.reduce((sum, stats) => sum + pick(stats), 0) / all.length
  return { lines, summary: `Across ${all.length} written phrases: ${Math.round(mean((s) => s.repeated) * 100)}% repeated notes (the old random walk: 34%), ${Math.round(mean((s) => s.leapShare) * 100)}% leaps of a 4th or more (old: 3%).` }
}

function main() {
  mkdirSync(resolve(OUT, 'new'), { recursive: true })
  const manifest = JSON.parse(readFileSync(resolve(ROOT, 'assets/audio/music/generated/music-manifest.json'), 'utf8'))
  const songs = Object.fromEntries(trackList().map((track) => [track.id, track.build(track.seed)[0]]))
  const rows = Object.entries(manifest.tracks).map(([id, entry]) => {
    console.log(`measuring ${id}`)
    return trackRow(id, entry, songs[id])
  })
  const reference = measureChannels(decodeStereo(resolve(ROOT, REFERENCE), SR))
  const failures = []
  for (const { id, entry, measured, loudness, sections, click, clashes, phaseTwo } of rows) {
    const fail = (text) => failures.push(`${id}: ${text}`)
    if (Math.abs(loudness.integratedLufs + 16) > 0.5) fail(`${loudness.integratedLufs} LUFS`)
    if (loudness.truePeakDbtp > -1) fail(`true peak ${loudness.truePeakDbtp} dBTP`)
    if (measured.dcDb > -40) fail(`DC ${f1(measured.dcDb)} dB of RMS`)
    if (measured.clipped > 0) fail(`${measured.clipped} clipped samples`)
    if (measured.quietest1s < measured.rmsDb - 20) fail('a silent second')
    if (clashes > 0) fail(`${clashes} strong-beat clashes`)
    if (entry.seamDb?.some((value) => value > -50)) fail(`seam ${entry.seamDb.join('/')} dB`)
    if (click !== null && click > -20) fail(`the loop jump adds a ${f1(click)} dBFS step`)
    if (entry.kind === 'stage' && measured.range3s < 3) fail(`level range ${f1(measured.range3s)} dB`)
    if (phaseTwo !== null && phaseTwo < 3) fail(`phase two only ${f2(phaseTwo)} dB away`)
    if (sections && !Number.isFinite(sections.range)) fail('no sections')
  }

  const head = '| Track | Loop s | LUFS | dBTP | LRA | Level range 3 s dB | 20-80 | 80-250 | 250-1k | 1-4k | 4-8k | 8k+ | >2k | >6k | DC dB | Seam dB (before encoding) | Step added at the jump dBFS | Mono loss dB | Phase two distance dB | kB |'
  const rule = `|${' ---: |'.repeat(20).replace(' ---: |', ' --- |')}`
  const table = [head, rule, ...rows.map(({ id, entry, measured, loudness, click, phaseTwo }) =>
    `| ${id} | ${f1(measured.seconds)} | ${f1(loudness.integratedLufs)} | ${f1(loudness.truePeakDbtp)} | ${f1(loudness.rangeLu)} | ${f1(measured.range3s)} | ${measured.bands.map(f1).join(' | ')} | ${f1(measured.above2k)} | ${f1(measured.above6k)} | ${f1(measured.dcDb)} | ${entry.seamDb?.map(f1).join(' / ') ?? '-'} | ${click === null ? '-' : f1(click)} | ${f1(measured.monoLossDb)} | ${phaseTwo === null ? '-' : f2(phaseTwo)} | ${Math.round(entry.bytes / 1000)} |`),
  `| CC0 boss track (reference) | ${f1(reference.seconds)} | - | - | - | ${f1(reference.range3s)} | ${reference.bands.map(f1).join(' | ')} | ${f1(reference.above2k)} | ${f1(reference.above6k)} | ${f1(reference.dcDb)} | - | - | ${f1(reference.monoLossDb)} | - | - |`]
  const melody = melodyTable()
  const verdict = failures.length ? `${failures.length} outside the rules:\n\n${failures.map((line) => `- ${line}`).join('\n')}` : 'Every track is inside every automatic rule.'
  const strong = rows.reduce((sum, row) => sum + row.strong, 0)
  const intro = `Measured from the shipped Ogg files by \`scripts/audio/measure-music.mjs\`; loops only, without intro and tail (a one-shot without its last ring). **Nobody has listened to these tracks: numbers say the files are clean and balanced, not that they are good.** Band columns are shares of total power in dB (targets ${BAND_TARGETS.join(', ')}); \`>2k\` and \`>6k\` are the share above 2 and 6 kHz. Phase two distance is the mean difference between the two phases' spectra, in dB over bands of 0.3 octave; both play at the same loudness.`
  const checked = `${verdict}\n\nStrong beats checked against the chord (lead, harmony, doubles and answers): ${strong}, clashes ${rows.reduce((sum, row) => sum + row.clashes, 0)}. The loudest step any loop jump adds to the decoded waveform is ${f1(Math.max(...rows.map((row) => row.click ?? -120)))} dBFS (-120 means the two points decode identically). ${melody.summary}`
  writeFileSync(resolve(OUT, 'v2-report.md'), `# Score v2 measurements\n\n${intro}\n\n${checked}\n\n${table.join('\n')}\n\n## Written phrases\n\n${melody.lines.join('\n')}\n\n## Master EQ and sections\n\n${rows.map(({ id, entry, sections }) => `- ${id}: EQ ${entry.masterEqDb.map((gains) => gains.join('/')).join(' and ')} dB; four-bar levels ${sections ? sections.values.map(f1).join(' ') : '-'} dBFS`).join('\n')}\n`)
  const small = ['| Track | Loop s | LUFS | dBTP | Range 3 s dB | >2k dB | >6k dB | Seam dB | Phase two dB | kB |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |', ...rows.map(({ id, entry, measured, loudness, phaseTwo }) => `| ${id} | ${f1(measured.seconds)} | ${f1(loudness.integratedLufs)} | ${f1(loudness.truePeakDbtp)} | ${f1(measured.range3s)} | ${f1(measured.above2k)} | ${f1(measured.above6k)} | ${entry.seamDb?.map(f1).join(' / ') ?? '-'} | ${phaseTwo === null ? '-' : f2(phaseTwo)} | ${Math.round(entry.bytes / 1000)} |`), `| CC0 boss track (reference) | ${f1(reference.seconds)} | - | - | ${f1(reference.range3s)} | ${f1(reference.above2k)} | ${f1(reference.above6k)} | - | - | - |`]
  writeFileSync(resolve(ROOT, 'docs/audio/score-v2-measurements.md'), `# Score v2 measurements\n\n${intro}\n\n${checked}\n\n${small.join('\n')}\n\nThe full table (every band, DC, stereo, every phrase) is written to \`output/audio-review/v2-report.md\` by the same command, with \`listen.html\` beside it.\n`)
  listenPage(rows)
  console.log(`measured ${rows.length} tracks, ${failures.length} outside the rules (output/audio-review/v2-report.md)`)
  failures.forEach((line) => console.log(`  ${line}`))
}

/** The old file a new track replaces, by name; the menus and story cues all shared one track. */
function oldFile(id) {
  const name = existsSync(resolve(OUT, 'old', `${id}.ogg`)) ? id : ['title', 'prologue', 'game_over', 'ending', 'credits'].includes(id) ? 'stage_select' : null
  return name && existsSync(resolve(OUT, 'old', `${name}.ogg`)) ? `old/${name}.ogg` : null
}

/** Four seconds before the loop end, then the loop start, exactly as the game jumps: a file, so the page needs no server. */
function seamClip(id, entry) {
  const at = (seconds) => Math.round(seconds * SR)
  const parts = decodeStereo(resolve(ROOT, entry.file), SR).map((channel) => {
    const clip = new Float32Array(at(8))
    clip.set(channel.subarray(at(entry.loopEnd) - at(4), at(entry.loopEnd)))
    clip.set(channel.subarray(at(entry.loopStart), at(entry.loopStart) + at(4)), at(4))
    return clip
  })
  const interleaved = new Float32Array(parts[0].length * 2)
  parts.forEach((part, side) => part.forEach((value, index) => (interleaved[index * 2 + side] = value)))
  encodeOgg(resolve(OUT, 'seam', `${id}.ogg`), interleaved, SR, { bitrate: '96k', channels: 2 })
  return `seam/${id}.ogg`
}

function listenPage(rows) {
  mkdirSync(resolve(OUT, 'seam'), { recursive: true })
  const player = (src) => `<audio controls preload="none" src="${src}"></audio>`
  const body = rows.map(({ id, entry }) => {
    copyFileSync(resolve(ROOT, entry.file), resolve(OUT, 'new', `${id}.ogg`))
    const old = oldFile(id)
    const phase = existsSync(resolve(OUT, 'old', `${id}_phase2.ogg`)) ? `<br><small>phase two</small> ${player(`old/${id}_phase2.ogg`)}` : ''
    const loop = entry.oneShot ? '' : `<br><small>the loop point, at 4 s</small> ${player(seamClip(id, entry))}`
    const two = entry.phaseTwo ? ` <button data-seek="${entry.phaseTwo.from}">phase two</button>` : ''
    return `<tr><th>${id}<br><small>${entry.bpm} BPM, ${entry.key.scale}</small></th><td>${player(`new/${id}.ogg`)}${loop}${two}</td><td>${old ? `${player(old)}${phase}` : '<small>no old track: this screen was silent</small>'}</td></tr>`
  }).join('\n')
  const sfxDir = resolve(OUT, 'new-sfx')
  mkdirSync(sfxDir, { recursive: true })
  const sfx = []
  for (const dir of ['assets/audio/sfx', 'assets/audio/sfx/generated']) {
    for (const name of readdirSync(resolve(ROOT, dir)).filter((file) => /\.(ogg|wav)$/.test(file)).sort()) {
      copyFileSync(resolve(ROOT, dir, name), resolve(sfxDir, name))
      const base = name.replace(/\.\w+$/, '')
      const old = ['ogg', 'wav'].map((ext) => `${base}.${ext}`).find((file) => existsSync(resolve(OUT, 'old-sfx', file)))
      const same = old === name && readFileSync(resolve(OUT, 'old-sfx', old)).equals(readFileSync(resolve(ROOT, dir, name)))
      if (!same) sfx.push(`<tr><th>${base}</th><td>${player(`new-sfx/${name}`)}</td><td>${old ? player(`old-sfx/${old}`) : '<small>new sound</small>'}</td></tr>`)
    }
  }
  writeFileSync(resolve(OUT, 'listen.html'), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>OMEGA Relay: listen to the new music</title>
<style>body{font:16px/1.5 system-ui;margin:2rem auto;max-width:70rem;padding:0 1rem;background:#10151f;color:#e8eef8}table{width:100%;border-collapse:collapse}th,td{padding:.6rem;text-align:left;vertical-align:top;border-top:1px solid #33405a}audio{width:20rem;max-width:100%}button{margin-top:.3rem}small{color:#9fb0cc}</style>
<h1>New music, old music</h1>
<p>Everything here was written and measured by programs; nobody has heard it. Please judge with speakers, headphones and a phone: does each stage have a tune you could hum, does the lead sit in front of the band, is anything harsh, and does the boss change when phase two starts?</p>
<table><tr><th>Track</th><td>New</td><td>Old</td></tr>
${body}
</table>
<h2>Sound effects that changed</h2>
<table><tr><th>Sound</th><td>New</td><td>Old</td></tr>
${sfx.join('\n')}
</table>
<script>
document.addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!button) return
  const song = button.closest('td').querySelector('audio')
  song.currentTime = Number(button.dataset.seek)
  song.play()
})
</script></html>
`)
}

main()
