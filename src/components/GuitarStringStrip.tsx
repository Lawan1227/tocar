import type { ArpeggioStringStatus } from '../audio/types.ts'
import type { GuitarChord } from '../music/chords.ts'
import { GUITAR_STRINGS_STANDARD, findClosestOpenString } from '../music/guitar.ts'

interface GuitarStringStripProps {
  detectedMidi: number | null
  chord?: GuitarChord
  arpeggioStatuses?: readonly [
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
  ]
  selectedStringNumber: number | null
  onSelectString?: (stringNumber: 6 | 5 | 4 | 3 | 2 | 1 | null) => void
}

export function GuitarStringStrip({
  detectedMidi,
  chord,
  arpeggioStatuses,
  selectedStringNumber,
  onSelectString,
}: GuitarStringStripProps) {
  const closest =
    detectedMidi !== null ? findClosestOpenString(detectedMidi) : null

  return (
    <div
      className="grid grid-cols-3 gap-2 sm:grid-cols-6"
      role="group"
      aria-label="Cordas do violão (padrão destro E-A-D-G-B-e)"
    >
      {GUITAR_STRINGS_STANDARD.map((str, idx) => {
        const arpStatus = arpeggioStatuses ? arpeggioStatuses[idx] : null
        const chordTarget = chord?.stringsToPlay.find(
          (t) => t.stringNumber === str.stringNumber,
        )
        const chordFret = chord ? chord.frets[idx] : undefined
        const isDetectedMatch =
          !arpeggioStatuses &&
          closest !== null &&
          closest.stringDef.stringNumber === str.stringNumber &&
          Math.abs(closest.centsDiff) <= 65
        const isSelected = selectedStringNumber === str.stringNumber

        let bg = 'var(--surface-elevated)'
        let border = 'var(--border)'
        let fg = 'var(--ink)'

        if (arpStatus === 'passed') {
          bg = 'var(--ok-soft)'
          border = 'var(--ok)'
          fg = 'var(--ok)'
        } else if (arpStatus === 'active') {
          bg = 'var(--accent)'
          border = 'var(--accent)'
          fg = 'var(--accent-ink)'
        } else if (arpStatus === 'wrong') {
          bg = 'var(--err-soft)'
          border = 'var(--err)'
          fg = 'var(--err)'
        } else if (arpStatus === 'muted') {
          bg = 'var(--bg)'
          border = 'var(--border)'
          fg = 'var(--ink-subtle)'
        } else if (isDetectedMatch) {
          bg = 'var(--accent)'
          border = 'var(--accent)'
          fg = 'var(--accent-ink)'
        } else if (isSelected) {
          bg = 'var(--blow-soft)'
          border = 'var(--blow)'
          fg = 'var(--blow)'
        }

        const primaryText = chord
          ? chordTarget
            ? chordTarget.labelIntl
            : '×'
          : str.stringNumber === 1
            ? 'e4'
            : str.noteIntl

        const secondaryText = chord
          ? chordFret === null
            ? 'abafada'
            : chordFret === 0
              ? 'solta'
              : `casa ${chordFret}`
          : `${str.frequencyHz.toFixed(1)} Hz`

        return (
          <button
            key={str.stringNumber}
            type="button"
            disabled={!onSelectString}
            onClick={() =>
              onSelectString?.(isSelected ? null : str.stringNumber)
            }
            className="tap-target flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 transition-colors disabled:cursor-default"
            style={{
              backgroundColor: bg,
              borderColor: border,
              color: fg,
              opacity: arpStatus === 'muted' ? 0.5 : 1,
            }}
          >
            <span className="font-mono text-xs opacity-80">{str.label} corda</span>
            <span className="font-mono text-lg font-bold tabular-nums">{primaryText}</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              {secondaryText}
            </span>
          </button>
        )
      })}
    </div>
  )
}
