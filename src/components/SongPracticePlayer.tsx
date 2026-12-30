import {
  ArrowLeft,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  SkipForward,
  Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { evaluateNoteAttempt } from '../audio/feedback.ts'
import { getStrictnessConfig } from '../audio/strictness.ts'
import {
  playHarmonicaNote,
  playNylonChordStrum,
  playNylonGuitarNote,
} from '../audio/synthAudio.ts'
import type { CalibrationResult, StrictnessLevel } from '../audio/types.ts'
import {
  recordPracticeSession,
  type StoredSong,
} from '../db/tocarDb.ts'
import { useAudioEngine } from '../hooks/useAudioEngine.ts'
import { GUITAR_CHORDS, getGuitarChordById } from '../music/chords.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import { centsBetween } from '../music/notes.ts'
import { applySpeedToBpm, nextLoopIndex, parseSongContent } from '../songs/parsers.ts'
import { CentsMeter } from './CentsMeter.tsx'
import { FeedbackBanner } from './FeedbackBanner.tsx'
import { GuitarChordDiagram } from './GuitarChordDiagram.tsx'
import { GuitarStringStrip } from './GuitarStringStrip.tsx'
import { HarmonicaBar } from './HarmonicaBar.tsx'

interface SongPracticePlayerProps {
  song: StoredSong
  strictness: StrictnessLevel
  noiseGateThresholdRms: number
  onCalibrated: (result: CalibrationResult) => void
  onBack: () => void
}

const SPEED_PRESETS = [50, 75, 90, 100, 115]

export function SongPracticePlayer({
  song,
  strictness,
  noiseGateThresholdRms,
  onCalibrated,
  onBack,
}: SongPracticePlayerProps) {
  const parsed = useMemo(
    () => parseSongContent(song.content, song.instrument, song.format),
    [song],
  )
  const events = parsed.events

  const [currentIdx, setCurrentIdx] = useState(0)
  const [waitMode, setWaitMode] = useState(true)
  const [isPlayingContinuous, setIsPlayingContinuous] = useState(false)
  const [speedPct, setSpeedPct] = useState(100)
  const [loopA, setLoopA] = useState<number | null>(null)
  const [loopB, setLoopB] = useState<number | null>(null)

  const sessionStartRef = useRef<number>(0)
  const holdStartRef = useRef<number | null>(null)
  const advanceGuardRef = useRef<number>(-1)

  useEffect(() => {
    sessionStartRef.current = Date.now()
  }, [])

  const currentEvent = events[currentIdx] ?? null
  const effectiveBpm = applySpeedToBpm(song.bpm, speedPct)
  const strictCfg = getStrictnessConfig(strictness)

  const activeChord = useMemo(() => {
    if (currentEvent?.chordId) {
      return getGuitarChordById(currentEvent.chordId) ?? GUITAR_CHORDS[0]
    }
    return GUITAR_CHORDS[0]
  }, [currentEvent])

  const hasChordTarget = Boolean(currentEvent?.chordId)

  const engine = useAudioEngine({
    instrument: song.instrument,
    guitarSubMode: hasChordTarget ? 'arpeggio' : 'note',
    strictness,
    noiseGateThresholdRms,
    harmonicaExpectedTab: currentEvent?.harmonicaTab ?? null,
    activeChord,
    onCalibrated,
  })

  const activeFrame = engine.frame?.isActive ? engine.frame : null

  const playEventAudio = useCallback(
    (idx: number) => {
      const ev = events[idx]
      if (!ev) return
      if (ev.instrument === 'harmonica' && ev.targetHz) {
        playHarmonicaNote(ev.targetHz, 0.55)
      } else if (ev.chordId) {
        const chord = getGuitarChordById(ev.chordId)
        if (chord) {
          playNylonChordStrum(
            chord.stringsToPlay.map((s) => s.frequencyHz),
            'down',
            0.9,
          )
        }
      } else if (ev.guitarNotes && ev.guitarNotes.length > 0) {
        ev.guitarNotes.forEach((n) => playNylonGuitarNote(n.frequencyHz, 0.7))
      }
    },
    [events],
  )

  const goToNext = useCallback(() => {
    holdStartRef.current = null
    advanceGuardRef.current = -1
    setCurrentIdx((prev) => nextLoopIndex(prev, events.length, loopA, loopB))
    engine.resetArpeggio()
  }, [events.length, loopA, loopB, engine])

  // Modo contínuo guiado por BPM e loop A-B
  useEffect(() => {
    if (!isPlayingContinuous || waitMode || events.length === 0) return
    const beats = currentEvent?.beats ?? 1
    const stepMs = Math.max(250, Math.round((60000 / effectiveBpm) * beats))
    playEventAudio(currentIdx)
    const timer = window.setTimeout(() => {
      goToNext()
    }, stepMs)
    return () => window.clearTimeout(timer)
  }, [isPlayingContinuous, waitMode, events.length, currentEvent, currentIdx, effectiveBpm, playEventAudio, goToNext])

  const targetHz =
    currentEvent?.targetHz ??
    (currentEvent?.guitarNotes?.[0]?.frequencyHz ?? null)

  const feedback = useMemo(() => {
    if (!currentEvent) {
      return {
        status: 'waiting' as const,
        titlePt: 'Música vazia',
        tipPt: 'Nenhum evento musical encontrado nesta música.',
        centsDiff: null,
        timingOffsetMs: null,
        toleranceCents: strictCfg.pitchToleranceCents,
      }
    }
    if (hasChordTarget) {
      return engine.arpeggioState.feedback
    }
    if (targetHz === null) {
      return {
        status: 'waiting' as const,
        titlePt: currentEvent.label,
        tipPt: 'Acorde fora da biblioteca de conferência automática — toque e avance manualmente.',
        centsDiff: null,
        timingOffsetMs: null,
        toleranceCents: strictCfg.pitchToleranceCents,
      }
    }
    return evaluateNoteAttempt({
      instrument: song.instrument,
      strictness,
      frame: engine.frame,
      targetHz,
      targetTab: currentEvent.harmonicaTab ?? null,
      targetLabel: currentEvent.label,
      isBend: Boolean(
        currentEvent.harmonicaTab &&
          getHarmonicaPositionByTab(currentEvent.harmonicaTab)?.isBend,
      ),
    })
  }, [currentEvent, hasChordTarget, targetHz, engine.arpeggioState.feedback, engine.frame, song.instrument, strictness, strictCfg.pitchToleranceCents])

  // Modo Espera: só avança ao acertar a nota/acorde esperado
  useEffect(() => {
    if (!waitMode || !engine.isRunning || !currentEvent) return
    if (hasChordTarget) {
      if (engine.arpeggioState.completed && advanceGuardRef.current !== currentIdx) {
        advanceGuardRef.current = currentIdx
        const t = window.setTimeout(() => goToNext(), 260)
        return () => window.clearTimeout(t)
      }
      return
    }
    if (feedback.status === 'correct') {
      const now = performance.now()
      if (holdStartRef.current === null) {
        holdStartRef.current = now
      } else if (
        now - holdStartRef.current >= Math.max(150, strictCfg.minHoldMs) &&
        advanceGuardRef.current !== currentIdx
      ) {
        advanceGuardRef.current = currentIdx
        goToNext()
      }
    } else {
      holdStartRef.current = null
    }
  })

  const handleBack = () => {
    setIsPlayingContinuous(false)
    void engine.stop()
    const durationSec = Math.round((Date.now() - sessionStartRef.current) / 1000)
    if (durationSec >= 5) {
      void recordPracticeSession({
        timestamp: new Date().toISOString(),
        instrument: song.instrument,
        type: 'song',
        durationSec,
        label: `Música: ${song.title}`,
      })
    }
    onBack()
  }

  const displayedCents = useMemo(() => {
    if (!activeFrame || activeFrame.frequencyHz === null || targetHz === null) {
      return activeFrame?.note?.cents ?? null
    }
    return Math.round(centsBetween(activeFrame.frequencyHz, targetHz))
  }, [activeFrame, targetHz])

  return (
    <div className="space-y-4">
      <section className="studio-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink)"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => playEventAudio(currentIdx)}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink)"
            >
              <Volume2 className="h-4 w-4 text-(--accent)" aria-hidden="true" />
              Ouvir nota
            </button>
            <button
              type="button"
              onClick={() => (engine.isRunning ? void engine.stop() : void engine.start())}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
            >
              {engine.isRunning ? (
                <>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  Pausar mic
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Ativar mic
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-(--ink)">{song.title}</h2>
            <p className="text-xs text-(--ink-muted)">
              {song.artist ?? (song.source === 'public-domain' ? 'Domínio público' : 'Importada')}
            </p>
          </div>
          <span className="font-mono text-sm text-(--ink-muted) tabular-nums">
            Evento {events.length > 0 ? currentIdx + 1 : 0}/{events.length} ·{' '}
            <strong className="text-(--accent)">{effectiveBpm} BPM</strong>
          </span>
        </div>

        {/* Controles de Modo Espera, Velocidade e Loop A-B */}
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <div className="studio-subpanel flex items-center justify-between gap-2 rounded-xl p-3">
            <div>
              <p className="text-xs font-semibold text-(--ink)">Modo de prática</p>
              <p className="text-[11px] text-(--ink-muted)">
                {waitMode ? 'Só avança ao acertar' : 'Avanço automático no BPM'}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                aria-pressed={waitMode}
                onClick={() => {
                  setIsPlayingContinuous(false)
                  setWaitMode(true)
                }}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: waitMode ? 'var(--accent)' : 'var(--surface)',
                  color: waitMode ? 'var(--accent-ink)' : 'var(--ink-muted)',
                }}
              >
                Espera
              </button>
              <button
                type="button"
                aria-pressed={!waitMode}
                onClick={() => setWaitMode(false)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: !waitMode ? 'var(--accent)' : 'var(--surface)',
                  color: !waitMode ? 'var(--accent-ink)' : 'var(--ink-muted)',
                }}
              >
                Contínuo
              </button>
            </div>
          </div>

          <div className="studio-subpanel space-y-2 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-(--ink)">Velocidade</span>
              <span className="font-mono text-(--accent) tabular-nums">{speedPct}%</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {SPEED_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setSpeedPct(pct)}
                  className="rounded-md px-2 py-1 font-mono text-[11px] font-semibold"
                  style={{
                    backgroundColor: speedPct === pct ? 'var(--accent)' : 'var(--surface)',
                    color: speedPct === pct ? 'var(--accent-ink)' : 'var(--ink-muted)',
                  }}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="studio-subpanel flex flex-col justify-between gap-2 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-(--ink)">
                <Repeat className="h-3.5 w-3.5 text-(--accent)" aria-hidden="true" />
                Loop A–B
              </span>
              <span className="font-mono text-(--ink-muted)">
                {loopA !== null ? `A:${loopA + 1}` : 'A:—'} /{' '}
                {loopB !== null ? `B:${loopB + 1}` : 'B:—'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setLoopA(currentIdx)
                  if (loopB !== null && loopB < currentIdx) setLoopB(null)
                }}
                className="rounded-lg border border-(--border) bg-(--surface) px-2 py-1 text-[11px] font-medium text-(--ink)"
              >
                Marcar A
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoopB(currentIdx)
                  if (loopA === null || loopA > currentIdx) setLoopA(0)
                }}
                className="rounded-lg border border-(--border) bg-(--surface) px-2 py-1 text-[11px] font-medium text-(--ink)"
              >
                Marcar B
              </button>
              {(loopA !== null || loopB !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setLoopA(null)
                    setLoopB(null)
                  }}
                  className="rounded-lg px-2 py-1 text-[11px] text-(--err)"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>
        </div>

        {!waitMode && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setIsPlayingContinuous((prev) => !prev)}
              className="tap-target inline-flex items-center gap-2 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
            >
              {isPlayingContinuous ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  Pausar avanço automático
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Iniciar ({effectiveBpm} BPM)
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* Linha interativa de eventos (clique para posicionar ou ajustar loop) */}
      <section className="studio-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-2 flex items-center justify-between text-xs text-(--ink-muted)">
          <span>Sequência da música (clique em qualquer item para pular até ele)</span>
          <button
            type="button"
            onClick={goToNext}
            className="inline-flex items-center gap-1 font-medium text-(--accent) hover:underline"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            Próximo
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {events.map((ev) => {
            const isCurrent = ev.index === currentIdx
            const inLoop =
              loopA !== null && loopB !== null && ev.index >= loopA && ev.index <= loopB
            return (
              <button
                key={ev.index}
                type="button"
                onClick={() => {
                  setCurrentIdx(ev.index)
                  engine.resetArpeggio()
                }}
                className="rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: isCurrent
                    ? 'var(--accent)'
                    : inLoop
                      ? 'var(--blow-soft)'
                      : 'var(--surface-elevated)',
                  color: isCurrent
                    ? 'var(--accent-ink)'
                    : inLoop
                      ? 'var(--blow)'
                      : 'var(--ink)',
                  borderColor: isCurrent
                    ? 'var(--accent)'
                    : inLoop
                      ? 'var(--blow)'
                      : 'var(--border)',
                }}
              >
                {ev.label}
              </button>
            )
          })}
        </div>

        {currentEvent?.lyric && (
          <p className="mt-3 rounded-lg bg-(--surface-elevated) px-3 py-2 text-sm font-medium text-(--ink)">
            “{currentEvent.lyric}”
          </p>
        )}
      </section>

      {/* Painel ativo do instrumento */}
      {song.instrument === 'harmonica' ? (
        <>
          <section className="studio-panel space-y-4 rounded-2xl p-5">
            <CentsMeter
              cents={displayedCents}
              toleranceCents={strictCfg.pitchToleranceCents}
              isActive={Boolean(activeFrame)}
              stability={activeFrame?.stability ?? 0}
              isStable={activeFrame?.isStable ?? false}
              clarity={activeFrame?.clarity ?? 0}
              frequencyHz={activeFrame?.frequencyHz ?? null}
            />
            <FeedbackBanner feedback={feedback} />
          </section>
          <HarmonicaBar
            activePosition={activeFrame?.harmonica?.primary ?? null}
            equivalentTabs={[]}
            targetTab={currentEvent?.harmonicaTab ?? null}
            onSelectTargetTab={() => {}}
          />
        </>
      ) : hasChordTarget ? (
        <section className="studio-panel rounded-2xl p-5">
          <div className="grid gap-6 md:grid-cols-12 md:items-center">
            <div className="md:col-span-5">
              <GuitarChordDiagram
                chord={activeChord}
                stringStatuses={engine.arpeggioState.stringStatuses}
              />
            </div>
            <div className="space-y-4 md:col-span-7">
              <GuitarStringStrip
                detectedMidi={activeFrame?.note?.midi ?? null}
                chord={activeChord}
                arpeggioStatuses={engine.arpeggioState.stringStatuses}
                selectedStringNumber={engine.arpeggioState.activeStringNumber}
              />
              <FeedbackBanner feedback={feedback} />
            </div>
          </div>
        </section>
      ) : (
        <section className="studio-panel space-y-4 rounded-2xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-xs text-(--ink-muted)">Nota da tablatura</span>
              <div className="font-mono text-3xl font-bold text-(--ink)">
                {currentEvent?.label ?? '—'}
              </div>
            </div>
          </div>
          <CentsMeter
            cents={displayedCents}
            toleranceCents={strictCfg.pitchToleranceCents}
            isActive={Boolean(activeFrame)}
            stability={activeFrame?.stability ?? 0}
            isStable={activeFrame?.isStable ?? false}
            clarity={activeFrame?.clarity ?? 0}
            frequencyHz={activeFrame?.frequencyHz ?? null}
          />
          <FeedbackBanner feedback={feedback} />
        </section>
      )}
    </div>
  )
}
