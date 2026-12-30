import type { InstrumentMode } from '../db/tocarDb.ts'
import { getGuitarChordById } from '../music/chords.ts'
import { getGuitarFretNote } from '../music/guitar.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import type {
  ParsedGuitarTabNote,
  ParsedSongEvent,
  ParsedSongResult,
  SongFormat,
} from './types.ts'

const CHORD_TOKEN_REGEX = /^[A-G][#b]?(?:m|maj|min|sus|dim|aug|add)?\d*(?:\/[A-G][#b]?)?$/
const HARMONICA_TOKEN_REGEX = /^([+-]?)(\d{1,2})('{0,3})$/
const GUITAR_TAB_LINE_REGEX = /^([eBGDAE])\|([^|]+)\|?/

export function applySpeedToBpm(baseBpm: number, speedPct: number): number {
  const safeBase = Math.max(30, Math.min(240, baseBpm))
  const safeSpeed = Math.max(50, Math.min(130, speedPct))
  return Math.max(25, Math.min(280, Math.round((safeBase * safeSpeed) / 100)))
}

export function nextLoopIndex(
  currentIndex: number,
  totalEvents: number,
  loopA: number | null,
  loopB: number | null,
): number {
  if (totalEvents <= 0) return 0
  if (
    loopA !== null &&
    loopB !== null &&
    loopA >= 0 &&
    loopB >= loopA &&
    loopB < totalEvents
  ) {
    if (currentIndex >= loopB || currentIndex < loopA) {
      return loopA
    }
    return currentIndex + 1
  }
  return currentIndex + 1 < totalEvents ? currentIndex + 1 : 0
}

export function detectSongFormat(content: string, instrument: InstrumentMode): SongFormat {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const tabLines = lines.filter((l) => GUITAR_TAB_LINE_REGEX.test(l)).length
  if (tabLines >= 6) return 'guitar-tab'

  if (instrument === 'harmonica') return 'harmonica-tab'

  const hasChordPro = lines.some((l) => /\[[A-G][#b]?[^\]]*\]/.test(l))
  if (hasChordPro) return 'chordpro'

  const hasHarmonicaTokens = lines.some((l) =>
    l
      .split(/\s+/)
      .every((tok) => HARMONICA_TOKEN_REGEX.test(tok.replace(/[.,;]/g, ''))),
  )
  if (hasHarmonicaTokens && instrument !== 'guitar') return 'harmonica-tab'

  return 'chordpro'
}

function isChordLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  const tokens = trimmed.split(/\s+/)
  const chordCount = tokens.filter((t) => CHORD_TOKEN_REGEX.test(t)).length
  return chordCount > 0 && chordCount / tokens.length >= 0.7
}

function resolveChordId(symbol: string): string | undefined {
  const cleaned = symbol.split('/')[0].trim()
  if (getGuitarChordById(cleaned)) return cleaned
  // Fallback simples para variações comuns (ex.: C7M → C, G/B → G)
  const simplified = cleaned.replace(/(maj7|7M|9|11|13|add9)$/i, '')
  if (getGuitarChordById(simplified)) return simplified
  return undefined
}

export function parseCifraClub(text: string): ParsedSongResult {
  const lines = text.split(/\r?\n/)
  const events: ParsedSongEvent[] = []
  const warnings: string[] = []
  const unknownChords = new Set<string>()

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || /^\[.*(?:intro|verso|refrão|ponte).*\]$/i.test(trimmed)) {
      continue
    }

    // Formato inline ChordPro: [C]Oh! [G7]Susanna
    if (/\[[A-G][#b]?[^\]]*\]/.test(trimmed)) {
      const regex = /\[([A-G][#b]?[^\]]*)\]([^[]*)/g
      let match: RegExpExecArray | null
      while ((match = regex.exec(trimmed)) !== null) {
        const chordSymbol = match[1].trim()
        const lyric = match[2].trim() || undefined
        const chordId = resolveChordId(chordSymbol)
        if (!chordId) unknownChords.add(chordSymbol)
        events.push({
          index: events.length,
          label: chordSymbol,
          lyric,
          instrument: 'guitar',
          chordSymbol,
          chordId,
          beats: 4,
        })
      }
      continue
    }

    // Formato Cifra Club: linha de acordes acima da linha de letra
    if (isChordLine(line)) {
      const tokens = trimmed.split(/\s+/).filter((t) => CHORD_TOKEN_REGEX.test(t))
      const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : ''
      const hasLyricBelow = nextLine.length > 0 && !isChordLine(nextLine)
      if (hasLyricBelow) {
        i += 1
      }
      tokens.forEach((chordSymbol, tokIdx) => {
        const chordId = resolveChordId(chordSymbol)
        if (!chordId) unknownChords.add(chordSymbol)
        events.push({
          index: events.length,
          label: chordSymbol,
          lyric: hasLyricBelow && tokIdx === 0 ? nextLine : undefined,
          instrument: 'guitar',
          chordSymbol,
          chordId,
          beats: 4,
        })
      })
    }
  }

  if (unknownChords.size > 0) {
    warnings.push(
      `Acordes fora da biblioteca básica (exibidos só como cifra): ${[...unknownChords].join(', ')}.`,
    )
  }

  return { format: 'chordpro', events, warnings }
}

export function parseHarmonicaTab(text: string): ParsedSongResult {
  const lines = text.split(/\r?\n/)
  const events: ParsedSongEvent[] = []
  const warnings: string[] = []
  const invalidTabs = new Set<string>()

  let pendingLyric: string | undefined

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    if (trimmed.startsWith('#')) {
      pendingLyric = trimmed.replace(/^#+\s*/, '')
      continue
    }

    const tokens = trimmed.split(/[\s,|]+/).filter(Boolean)
    const matchedTabs: string[] = []
    for (const token of tokens) {
      const cleaned = token.replace(/[()[\]]/g, '')
      const m = HARMONICA_TOKEN_REGEX.exec(cleaned)
      if (!m) continue
      const sign = m[1] === '-' ? '-' : '+'
      const hole = Number(m[2])
      const ticks = m[3]
      if (hole < 1 || hole > 10) continue
      matchedTabs.push(`${sign}${hole}${ticks}`)
    }

    if (matchedTabs.length === 0) {
      pendingLyric = trimmed
      continue
    }

    matchedTabs.forEach((tab, idx) => {
      const pos = getHarmonicaPositionByTab(tab)
      if (!pos) {
        invalidTabs.add(tab)
        return
      }
      events.push({
        index: events.length,
        label: pos.tab,
        lyric: idx === 0 ? pendingLyric : undefined,
        instrument: 'harmonica',
        harmonicaTab: pos.tab,
        targetHz: pos.frequencyHz,
        beats: 1,
      })
    })
    pendingLyric = undefined
  }

  if (invalidTabs.size > 0) {
    warnings.push(
      `Símbolos não encontrados no mapa Richter em Dó: ${[...invalidTabs].join(', ')}.`,
    )
  }

  return { format: 'harmonica-tab', events, warnings }
}

function mapStringCharToNumber(ch: string, isTopLine: boolean): 6 | 5 | 4 | 3 | 2 | 1 {
  if (ch === 'e') return 1
  if (ch === 'B') return 2
  if (ch === 'G') return 3
  if (ch === 'D') return 4
  if (ch === 'A') return 5
  if (ch === 'E') return isTopLine ? 1 : 6
  return 6
}

export function parseGuitarTab6Lines(text: string): ParsedSongResult {
  const lines = text.split(/\r?\n/)
  const events: ParsedSongEvent[] = []
  const warnings: string[] = []

  const tabRows: { ch: string; body: string }[] = []
  const flushBlock = () => {
    if (tabRows.length < 6) {
      tabRows.length = 0
      return
    }
    const block = tabRows.slice(0, 6)
    const maxLen = Math.max(...block.map((r) => r.body.length))

    let col = 0
    while (col < maxLen) {
      const notesAtCol: ParsedGuitarTabNote[] = []
      let advance = 1

      for (let r = 0; r < 6; r++) {
        const body = block[r].body
        if (col >= body.length) continue
        const ch = body[col]
        if (!/\d/.test(ch)) continue

        // Evita reler o 2º dígito de casas 10..24 quando coluna anterior já era dígito
        if (col > 0 && /\d/.test(body[col - 1])) continue

        let fretStr = ch
        if (col + 1 < body.length && /\d/.test(body[col + 1])) {
          fretStr += body[col + 1]
          advance = 2
        }
        const fret = Number(fretStr)
        if (!Number.isFinite(fret) || fret < 0 || fret > 24) continue
        const stringNumber = mapStringCharToNumber(block[r].ch, r === 0)
        const note = getGuitarFretNote(stringNumber, fret)
        notesAtCol.push({
          stringNumber,
          fret,
          midi: note.midi,
          frequencyHz: note.frequencyHz,
          labelIntl: note.labelIntl,
        })
      }

      if (notesAtCol.length > 0) {
        // Ordena da corda mais grave para a mais aguda
        notesAtCol.sort((a, b) => b.stringNumber - a.stringNumber)
        const label =
          notesAtCol.length === 1
            ? `${notesAtCol[0].stringNumber}ª:${notesAtCol[0].fret} (${notesAtCol[0].labelIntl})`
            : notesAtCol.map((n) => `${n.stringNumber}ª:${n.fret}`).join(' ')
        events.push({
          index: events.length,
          label,
          instrument: 'guitar',
          guitarNotes: notesAtCol,
          targetHz: notesAtCol[0].frequencyHz,
          beats: 1,
        })
      }

      col += advance
    }

    tabRows.length = 0
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    const m = GUITAR_TAB_LINE_REGEX.exec(trimmed)
    if (m) {
      tabRows.push({ ch: m[1], body: m[2] })
      if (tabRows.length === 6) {
        flushBlock()
      }
    } else if (tabRows.length > 0 && tabRows.length < 6) {
      warnings.push('Bloco incompleto de tablatura (esperadas 6 linhas e-B-G-D-A-E).')
      tabRows.length = 0
    }
  }

  return { format: 'guitar-tab', events, warnings }
}

export function parseSongContent(
  content: string,
  instrument: InstrumentMode,
  format: SongFormat | 'auto' = 'auto',
): ParsedSongResult {
  const resolved = format === 'auto' ? detectSongFormat(content, instrument) : format
  if (resolved === 'guitar-tab') return parseGuitarTab6Lines(content)
  if (resolved === 'harmonica-tab') return parseHarmonicaTab(content)
  return parseCifraClub(content)
}
