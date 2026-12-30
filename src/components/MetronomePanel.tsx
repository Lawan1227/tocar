import { Hand, Minus, Play, Plus, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_BPM,
  MIN_BPM,
  MetronomeEngine,
  TIME_SIGNATURES,
  TIME_SIGNATURE_LIST,
  TapTempoCalculator,
  clampBpm,
  type TimeSignatureId,
} from '../audio/metronome.ts'

export function MetronomePanel() {
  const [bpm, setBpm] = useState(90)
  const [timeSignature, setTimeSignature] = useState<TimeSignatureId>('4/4')
  const [accentFirstBeat, setAccentFirstBeat] = useState(true)
  const [subdivideEighth, setSubdivideEighth] = useState(false)
  const [running, setRunning] = useState(false)
  const [activeBeat, setActiveBeat] = useState<number | null>(null)
  const [barNumber, setBarNumber] = useState(1)
  const [tapHint, setTapHint] = useState<string>('Toque 2× ou mais no pulso')

  const engineRef = useRef<MetronomeEngine>(new MetronomeEngine())
  const tapRef = useRef<TapTempoCalculator>(new TapTempoCalculator())

  const sigDef = TIME_SIGNATURES[timeSignature]

  useEffect(() => {
    engineRef.current.configure({
      bpm,
      timeSignature,
      accentFirstBeat,
      subdivideEighth,
      onBeat: (ev) => {
        if (!ev.isSubdivision) {
          setActiveBeat(ev.beatIndex)
          setBarNumber(ev.barIndex + 1)
        }
      },
    })
  }, [bpm, timeSignature, accentFirstBeat, subdivideEighth])

  useEffect(() => {
    const engine = engineRef.current
    return () => {
      engine.stop()
    }
  }, [])

  const toggleRunning = useCallback(() => {
    if (running) {
      engineRef.current.stop()
      setRunning(false)
      setActiveBeat(null)
    } else {
      setBarNumber(1)
      engineRef.current.start({
        bpm,
        timeSignature,
        accentFirstBeat,
        subdivideEighth,
        onBeat: (ev) => {
          if (!ev.isSubdivision) {
            setActiveBeat(ev.beatIndex)
            setBarNumber(ev.barIndex + 1)
          }
        },
      })
      setRunning(true)
    }
  }, [running, bpm, timeSignature, accentFirstBeat, subdivideEighth])

  const adjustBpm = useCallback((delta: number) => {
    setBpm((prev) => clampBpm(prev + delta))
  }, [])

  const handleTap = useCallback(() => {
    const next = tapRef.current.tap(performance.now())
    if (next === null) {
      setTapHint('Continue tocando para medir…')
    } else {
      setBpm(next)
      setTapHint(`Tap tempo medido: ${next} BPM`)
    }
  }, [])

  return (
    <section className="studio-panel rounded-2xl p-5 sm:p-6" aria-label="Metrônomo de baixa latência">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-(--ink)">Metrônomo</h2>
          <p className="text-xs text-(--ink-muted)">
            Agendamento preciso via Web Audio API (100% offline).
          </p>
        </div>
        <span className="rounded-lg bg-(--surface-elevated) px-2.5 py-1 font-mono text-xs text-(--ink-muted) tabular-nums">
          Compasso {running ? barNumber : '—'}
        </span>
      </div>

      {/* Indicadores de tempos do compasso */}
      <div
        className="mt-5 grid gap-2"
        style={{ gridTemplateColumns: `repeat(${sigDef.beatsPerBar}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: sigDef.beatsPerBar }, (_, idx) => {
          const isCurrent = running && activeBeat === idx
          const isFirst = idx === 0 && accentFirstBeat
          return (
            <div
              key={idx}
              className="flex h-16 flex-col items-center justify-center rounded-xl border font-mono transition-colors"
              style={{
                backgroundColor: isCurrent
                  ? isFirst
                    ? 'var(--accent)'
                    : 'var(--blow)'
                  : 'var(--surface-elevated)',
                color: isCurrent ? 'var(--accent-ink)' : isFirst ? 'var(--accent)' : 'var(--ink-muted)',
                borderColor: isCurrent
                  ? isFirst
                    ? 'var(--accent)'
                    : 'var(--blow)'
                  : isFirst
                    ? 'var(--border-strong)'
                    : 'var(--border)',
              }}
            >
              <span className="text-2xl font-bold tabular-nums">{idx + 1}</span>
              <span className="text-[10px] font-medium uppercase">
                {isFirst ? 'Forte' : 'Tempo'}
              </span>
            </div>
          )
        })}
      </div>

      {/* Display BPM + ajustes rápidos */}
      <div className="mt-6 flex flex-col items-center gap-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => adjustBpm(-5)}
            className="tap-target rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 font-mono text-sm font-semibold text-(--ink) hover:bg-(--surface-hover)"
            aria-label="Diminuir 5 BPM"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => adjustBpm(-1)}
            className="tap-target inline-flex w-11 items-center justify-center rounded-xl border border-(--border-strong) bg-(--surface-elevated) text-(--ink) hover:bg-(--surface-hover)"
            aria-label="Diminuir 1 BPM"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-[128px] text-center">
            <div className="font-mono text-5xl font-bold tabular-nums text-(--ink)">
              {bpm}
            </div>
            <div className="text-xs font-medium tracking-wider text-(--ink-muted) uppercase">
              BPM
            </div>
          </div>
          <button
            type="button"
            onClick={() => adjustBpm(1)}
            className="tap-target inline-flex w-11 items-center justify-center rounded-xl border border-(--border-strong) bg-(--surface-elevated) text-(--ink) hover:bg-(--surface-hover)"
            aria-label="Aumentar 1 BPM"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => adjustBpm(5)}
            className="tap-target rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 font-mono text-sm font-semibold text-(--ink) hover:bg-(--surface-hover)"
            aria-label="Aumentar 5 BPM"
          >
            +5
          </button>
        </div>

        <input
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          onChange={(e) => setBpm(clampBpm(Number(e.target.value)))}
          aria-label="Ajustar andamento em BPM"
          className="h-2 w-full max-w-md cursor-pointer accent-(--accent)"
        />
      </div>

      {/* Compasso e opções */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="studio-subpanel rounded-xl p-3.5">
          <div className="mb-2 text-xs font-medium text-(--ink-muted)">Compasso</div>
          <div className="grid grid-cols-4 gap-1.5">
            {TIME_SIGNATURE_LIST.map((sig) => {
              const active = timeSignature === sig.id
              return (
                <button
                  key={sig.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTimeSignature(sig.id)}
                  className="tap-target rounded-lg border font-mono text-sm font-semibold transition-colors sm:min-h-[38px]"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink)',
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  {sig.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="studio-subpanel flex flex-col justify-between gap-2 rounded-xl p-3.5">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-sm text-(--ink)">
            <span>Acentuar 1º tempo</span>
            <input
              type="checkbox"
              checked={accentFirstBeat}
              onChange={(e) => setAccentFirstBeat(e.target.checked)}
              className="h-4 w-4 accent-(--accent)"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 text-sm text-(--ink)">
            <span>Subdivisão em colcheias (e)</span>
            <input
              type="checkbox"
              checked={subdivideEighth}
              onChange={(e) => setSubdivideEighth(e.target.checked)}
              className="h-4 w-4 accent-(--accent)"
            />
          </label>
        </div>
      </div>

      {/* Ações principais */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          id="btn-metronome-toggle"
          type="button"
          onClick={toggleRunning}
          className="tap-target inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors"
          style={{
            backgroundColor: running ? 'var(--err-soft)' : 'var(--accent)',
            color: running ? 'var(--err)' : 'var(--accent-ink)',
            border: running ? '1px solid var(--err)' : '1px solid transparent',
          }}
        >
          {running ? (
            <>
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              Parar metrônomo
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Iniciar metrônomo
            </>
          )}
        </button>

        <button
          id="btn-tap-tempo"
          type="button"
          onClick={handleTap}
          className="tap-target inline-flex flex-col items-center justify-center rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-5 py-2 text-(--ink) hover:bg-(--surface-hover)"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Hand className="h-4 w-4 text-(--accent)" aria-hidden="true" />
            Tap Tempo
          </span>
          <span className="text-[11px] text-(--ink-muted)">{tapHint}</span>
        </button>
      </div>
    </section>
  )
}
