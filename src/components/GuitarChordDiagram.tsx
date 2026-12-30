import type { ArpeggioStringStatus } from '../audio/types.ts'
import type { GuitarChord } from '../music/chords.ts'
import { GUITAR_STRINGS_STANDARD } from '../music/guitar.ts'

interface GuitarChordDiagramProps {
  chord: GuitarChord
  stringStatuses?: readonly [
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
  ]
}

const FRET_COUNT = 4
const WIDTH = 264
const HEIGHT = 280
const PAD_LEFT = 42
const PAD_RIGHT = 28
const PAD_TOP = 64
const PAD_BOTTOM = 40
const GRID_W = WIDTH - PAD_LEFT - PAD_RIGHT
const GRID_H = HEIGHT - PAD_TOP - PAD_BOTTOM
const STR_GAP = GRID_W / 5
const FRET_GAP = GRID_H / FRET_COUNT

function statusColor(status: ArpeggioStringStatus): string {
  switch (status) {
    case 'passed':
      return 'var(--ok)'
    case 'active':
      return 'var(--accent)'
    case 'wrong':
      return 'var(--err)'
    case 'muted':
      return 'var(--ink-subtle)'
    default:
      return 'var(--ink-muted)'
  }
}

export function GuitarChordDiagram({ chord, stringStatuses }: GuitarChordDiagramProps) {
  const stringX = (idx: number) => PAD_LEFT + idx * STR_GAP
  const fretY = (fretOffset: number) => PAD_TOP + fretOffset * FRET_GAP

  return (
    <div className="flex flex-col items-center">
      <div className="mb-1 flex items-baseline gap-2">
        <span className="font-mono text-2xl font-bold text-(--ink)">{chord.name}</span>
        <span className="text-sm text-(--ink-muted)">{chord.fullNamePt}</span>
      </div>
      <p className="mb-2 text-xs text-(--ink-subtle)">
        Orientação para destro · 6ª (E) à esquerda → 1ª (e) à direita
      </p>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full max-w-[264px]"
        role="img"
        aria-label={`Diagrama do acorde ${chord.name} (${chord.fullNamePt}) para violão destro`}
      >
        {/* Número da casa base quando > 1 */}
        {chord.baseFret > 1 && (
          <text
            x={PAD_LEFT - 24}
            y={fretY(0.62)}
            fill="var(--ink-muted)"
            fontSize="13"
            fontFamily="var(--font-mono)"
            fontWeight="600"
          >
            {chord.baseFret}ª
          </text>
        )}

        {/* Pestana superior (nut) */}
        <line
          x1={stringX(0)}
          y1={PAD_TOP}
          x2={stringX(5)}
          y2={PAD_TOP}
          stroke="var(--ink)"
          strokeWidth={chord.baseFret === 1 ? 6 : 2}
          strokeLinecap="round"
        />

        {/* Trastes horizontais */}
        {Array.from({ length: FRET_COUNT }, (_, i) => i + 1).map((f) => (
          <line
            key={f}
            x1={stringX(0)}
            y1={fretY(f)}
            x2={stringX(5)}
            y2={fretY(f)}
            stroke="var(--border-strong)"
            strokeWidth="1.5"
          />
        ))}

        {/* Cordas verticais (mais grossa à esquerda → mais fina à direita) */}
        {GUITAR_STRINGS_STANDARD.map((str, idx) => {
          const st = stringStatuses ? stringStatuses[idx] : 'pending'
          const strokeColor =
            st === 'active' || st === 'passed' || st === 'wrong'
              ? statusColor(st)
              : 'var(--ink-subtle)'
          const baseWidth = 1.2 + (str.thicknessRank - 1) * 0.42
          return (
            <line
              key={str.stringNumber}
              x1={stringX(idx)}
              y1={PAD_TOP}
              x2={stringX(idx)}
              y2={PAD_TOP + GRID_H}
              stroke={strokeColor}
              strokeWidth={st === 'active' || st === 'passed' ? baseWidth + 1.1 : baseWidth}
              opacity={chord.frets[idx] === null ? 0.35 : 0.95}
            />
          )
        })}

        {/* Indicador de pestana (barre) */}
        {chord.barre && (() => {
          const fromIdx = 6 - chord.barre.fromString
          const toIdx = 6 - chord.barre.toString
          const relFret = chord.barre.fret - chord.baseFret + 1
          const y = fretY(relFret - 0.5)
          return (
            <rect
              x={stringX(fromIdx) - 10}
              y={y - 10}
              width={stringX(toIdx) - stringX(fromIdx) + 20}
              height={20}
              rx={10}
              fill="var(--ink)"
              opacity="0.92"
            />
          )
        })()}

        {/* Marcadores superiores (× abafada / ○ solta) e nomes das cordas */}
        {GUITAR_STRINGS_STANDARD.map((str, idx) => {
          const fret = chord.frets[idx]
          const finger = chord.fingers[idx]
          const st = stringStatuses ? stringStatuses[idx] : 'pending'
          const x = stringX(idx)
          const noteLabel = str.stringNumber === 1 ? 'e' : str.noteIntl.replace(/\d/, '')

          return (
            <g key={`m-${str.stringNumber}`}>
              {fret === null ? (
                <text
                  x={x}
                  y={PAD_TOP - 22}
                  textAnchor="middle"
                  fill="var(--ink-subtle)"
                  fontSize="16"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  ×
                </text>
              ) : fret === 0 ? (
                <circle
                  cx={x}
                  cy={PAD_TOP - 26}
                  r="7.5"
                  fill={st === 'passed' ? 'var(--ok-soft)' : st === 'active' ? 'var(--accent-soft)' : 'none'}
                  stroke={st === 'pending' ? 'var(--ink)' : statusColor(st)}
                  strokeWidth="2.4"
                />
              ) : (
                (() => {
                  const relFret = fret - chord.baseFret + 1
                  const y = fretY(relFret - 0.5)
                  const dotFill =
                    st === 'passed'
                      ? 'var(--ok)'
                      : st === 'active'
                        ? 'var(--accent)'
                        : st === 'wrong'
                          ? 'var(--err)'
                          : 'var(--ink)'
                  return (
                    <g>
                      <circle cx={x} cy={y} r="12" fill={dotFill} />
                      {finger !== null && (
                        <text
                          x={x}
                          y={y + 4.5}
                          textAnchor="middle"
                          fill="var(--bg)"
                          fontSize="13"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                        >
                          {finger}
                        </text>
                      )}
                    </g>
                  )
                })()
              )}

              {/* Legenda das cordas na base */}
              <text
                x={x}
                y={HEIGHT - 14}
                textAnchor="middle"
                fill={st === 'pending' || st === 'muted' ? 'var(--ink-muted)' : statusColor(st)}
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {noteLabel}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
