import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { evaluateNoteAttempt } from '../audio/feedback.ts'
import { MetronomeEngine } from '../audio/metronome.ts'
import { getStrictnessConfig } from '../audio/strictness.ts'
import {
  BluesBackingTrack,
  playSequence,
  type SynthPlaybackHandle,
} from '../audio/synthAudio.ts'
import type { CalibrationResult, StrictnessLevel } from '../audio/types.ts'
import {
  recordMistake,
  recordPracticeSession,
  saveLessonResult,
} from '../db/tocarDb.ts'
import { useAudioEngine } from '../hooks/useAudioEngine.ts'
import {
  buildLessonDemoSequence,
  evaluateExamPass,
  getNextLessonId,
  getStepMistakeKey,
  getStepTargetFrequency,
} from '../lessons/lessonEngine.ts'
import { PASSING_SCORE_PCT, type LessonDef } from '../lessons/types.ts'
import { GUITAR_CHORDS, getGuitarChordById } from '../music/chords.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import { centsBetween } from '../music/notes.ts'
import { CentsMeter } from './CentsMeter.tsx'
import { FeedbackBanner } from './FeedbackBanner.tsx'
import { GuitarChordDiagram } from './GuitarChordDiagram.tsx'
import { GuitarStringStrip } from './GuitarStringStrip.tsx'
import { HarmonicaBar } from './HarmonicaBar.tsx'

type LessonPhase = 'learn' | 'practice' | 'exam' | 'result'

interface LessonRunnerProps {
  lesson: LessonDef
  strictness: StrictnessLevel
  noiseGateThresholdRms: number
  onCalibrated: (result: CalibrationResult) => void
  onBack: () => void
  onProgressUpdated: () => void
}

export function LessonRunner({
  lesson,
  strictness,
  noiseGateThresholdRms,
  onCalibrated,
  onBack,
  onProgressUpdated,
}: LessonRunnerProps) {
  const [phase, setPhase] = useState<LessonPhase>('learn')
  const [stepIdx, setStepIdx] = useState(0)
  const [demoStepIdx, setDemoStepIdx] = useState<number | null>(null)
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [examResults, setExamResults] = useState<boolean[]>([])
  const [examOutcome, setExamOutcome] = useState<{ scorePct: number; passed: boolean } | null>(
    null,
  )

  // Estado de batida rítmica (MPB / Sertanejo)
  const [strumRunning, setStrumRunning] = useState(false)
  const [strumBeatIdx, setStrumBeatIdx] = useState<number | null>(null)
  const [strumHits, setStrumHits] = useState(0)
  const [strumFeedbackText, setStrumFeedbackText] = useState<string>(
    'Inicie o guia rítmico e acompanhe as setas ↓ ↑ com o violão.',
  )
  const strumMetronomeRef = useRef<MetronomeEngine>(new MetronomeEngine())
  const lastStrumBeatTimeRef = useRef<number>(0)
  const lastProcessedOnsetRef = useRef<number>(0)

  // Estado do improviso blues em Sol
  const [backingRunning, setBackingRunning] = useState(false)
  const [backingInfo, setBackingInfo] = useState<{ bar: number; beat: number; chordName: string } | null>(
    null,
  )
  const [improvHits, setImprovHits] = useState(0)
  const backingRef = useRef<BluesBackingTrack>(new BluesBackingTrack())
  const lastImprovNoteTimeRef = useRef<number>(0)

  const demoHandleRef = useRef<SynthPlaybackHandle | null>(null)
  const sessionStartRef = useRef<number>(0)
  const holdStartRef = useRef<number | null>(null)
  const stepDoneGuardRef = useRef<string | null>(null)

  useEffect(() => {
    sessionStartRef.current = Date.now()
  }, [])

  const currentStep = lesson.steps[stepIdx] ?? lesson.steps[0]
  const strictCfg = getStrictnessConfig(strictness)

  const activeChord = useMemo(() => {
    if (currentStep.type === 'guitar_chord' || currentStep.type === 'guitar_strum') {
      return getGuitarChordById(currentStep.chordId) ?? GUITAR_CHORDS[0]
    }
    return GUITAR_CHORDS[0]
  }, [currentStep])

  const engine = useAudioEngine({
    instrument: lesson.instrument,
    guitarSubMode: currentStep.type === 'guitar_chord' ? 'arpeggio' : 'note',
    strictness,
    noiseGateThresholdRms,
    harmonicaExpectedTab:
      currentStep.type === 'harmonica_note' ? currentStep.tab : null,
    activeChord,
    onCalibrated,
  })

  const stopAuxAudio = useCallback(() => {
    demoHandleRef.current?.stop()
    demoHandleRef.current = null
    setDemoPlaying(false)
    setDemoStepIdx(null)
    strumMetronomeRef.current.stop()
    setStrumRunning(false)
    setStrumBeatIdx(null)
    backingRef.current.stop()
    setBackingRunning(false)
    setBackingInfo(null)
  }, [])

  useEffect(() => {
    return () => {
      stopAuxAudio()
    }
  }, [stopAuxAudio])

  const startDemo = useCallback(() => {
    if (demoPlaying) {
      demoHandleRef.current?.stop()
      setDemoPlaying(false)
      setDemoStepIdx(null)
      return
    }
    const seq = buildLessonDemoSequence(lesson)
    setDemoPlaying(true)
    demoHandleRef.current = playSequence(seq, (idx) => {
      setDemoStepIdx(idx)
      if (idx === null) {
        setDemoPlaying(false)
      }
    })
  }, [demoPlaying, lesson])

  const finishExam = useCallback(
    async (results: boolean[]) => {
      stopAuxAudio()
      void engine.stop()
      const correctCount = results.filter(Boolean).length
      const outcome = evaluateExamPass(correctCount, lesson.steps.length)
      const nextId = getNextLessonId(lesson)
      await saveLessonResult(lesson.id, lesson.instrument, outcome.scorePct, nextId)
      const durationSec = Math.max(10, Math.round((Date.now() - sessionStartRef.current) / 1000))
      await recordPracticeSession({
        timestamp: new Date().toISOString(),
        instrument: lesson.instrument,
        type: 'lesson',
        durationSec,
        accuracyPct: outcome.scorePct,
        label: `Lição ${lesson.order}: ${lesson.title}`,
      })
      setExamOutcome(outcome)
      setPhase('result')
      onProgressUpdated()
    },
    [stopAuxAudio, engine, lesson, onProgressUpdated],
  )

  const advanceStep = useCallback(
    (wasCorrect: boolean) => {
      holdStartRef.current = null
      stepDoneGuardRef.current = null
      setStrumHits(0)
      setImprovHits(0)

      if (!wasCorrect) {
        void recordMistake(getStepMistakeKey(currentStep), lesson.instrument, currentStep.labelPt)
      }

      if (phase === 'exam') {
        const nextResults = [...examResults, wasCorrect]
        setExamResults(nextResults)
        if (stepIdx + 1 >= lesson.steps.length) {
          void finishExam(nextResults)
        } else {
          setStepIdx((prev) => prev + 1)
          engine.resetArpeggio()
        }
      } else {
        if (stepIdx + 1 >= lesson.steps.length) {
          stopAuxAudio()
          setStepIdx(0)
          setExamResults([])
          setPhase('exam')
          engine.resetArpeggio()
        } else {
          setStepIdx((prev) => prev + 1)
          engine.resetArpeggio()
        }
      }
    },
    [currentStep, lesson, phase, examResults, stepIdx, finishExam, engine, stopAuxAudio],
  )

  const activeFrame = engine.frame?.isActive ? engine.frame : null
  const targetHz = getStepTargetFrequency(currentStep)

  const stepFeedback = useMemo(() => {
    if (currentStep.type === 'guitar_chord') {
      return engine.arpeggioState.feedback
    }
    if (targetHz === null) {
      return {
        status: 'waiting' as const,
        titlePt: currentStep.type === 'guitar_strum' ? 'Acompanhe o pulso' : 'Improviso livre',
        tipPt: currentStep.hintPt ?? currentStep.labelPt,
        centsDiff: null,
        timingOffsetMs: null,
        toleranceCents: strictCfg.pitchToleranceCents,
      }
    }
    return evaluateNoteAttempt({
      instrument: lesson.instrument,
      strictness,
      frame: engine.frame,
      targetHz,
      targetTab: currentStep.type === 'harmonica_note' ? currentStep.tab : null,
      targetLabel: currentStep.labelPt,
      isBend: currentStep.type === 'harmonica_note' && Boolean(currentStep.isBend),
    })
  }, [currentStep, engine.arpeggioState.feedback, engine.frame, lesson.instrument, strictness, targetHz, strictCfg.pitchToleranceCents])

  // Avalia progresso automático nas notas e acordes
  useEffect(() => {
    if (phase !== 'practice' && phase !== 'exam') return
    const guardKey = `${phase}-${stepIdx}`

    if (currentStep.type === 'guitar_chord') {
      if (engine.arpeggioState.completed && stepDoneGuardRef.current !== guardKey) {
        stepDoneGuardRef.current = guardKey
        const t = window.setTimeout(() => advanceStep(true), 320)
        return () => window.clearTimeout(t)
      }
      return
    }

    if (currentStep.type === 'harmonica_note' || currentStep.type === 'guitar_note') {
      if (stepFeedback.status === 'correct') {
        const now = performance.now()
        const holdTarget =
          currentStep.type === 'harmonica_note' && currentStep.holdMs
            ? currentStep.holdMs
            : Math.max(180, strictCfg.minHoldMs)
        if (holdStartRef.current === null) {
          holdStartRef.current = now
        } else if (now - holdStartRef.current >= holdTarget && stepDoneGuardRef.current !== guardKey) {
          stepDoneGuardRef.current = guardKey
          advanceStep(true)
        }
      } else {
        holdStartRef.current = null
      }
    }
  })

  // Detecta batidas rítmicas (MPB / Sertanejo) via onsetDetector sincronizado ao metrônomo
  useEffect(() => {
    if (
      (phase !== 'practice' && phase !== 'exam') ||
      currentStep.type !== 'guitar_strum' ||
      !strumRunning ||
      !engine.lastOnset
    ) {
      return
    }
    const ts = engine.lastOnset.timestampMs
    if (ts === lastProcessedOnsetRef.current) return
    lastProcessedOnsetRef.current = ts

    const deltaMs = Math.round(ts - lastStrumBeatTimeRef.current)
    const beatMs = 60000 / currentStep.bpm / 2
    const wrapped = Math.abs(deltaMs) <= beatMs ? deltaMs : deltaMs % beatMs
    if (Math.abs(wrapped) <= strictCfg.rhythmWindowMs) {
      setStrumFeedbackText(`No tempo! (${wrapped >= 0 ? '+' : ''}${Math.round(wrapped)} ms)`)
      setStrumHits((prev) => {
        const next = prev + 1
        if (next >= 6) {
          window.setTimeout(() => advanceStep(true), 250)
        }
        return next
      })
    } else if (wrapped < 0) {
      setStrumFeedbackText(`Adiantado (${Math.round(wrapped)} ms) — aguarde a seta acender.`)
    } else {
      setStrumFeedbackText(`Atrasado (+${Math.round(wrapped)} ms) — antecipe levemente a batida.`)
    }
  }, [phase, currentStep, strumRunning, engine.lastOnset, strictCfg.rhythmWindowMs, advanceStep])

  // Detecta notas válidas na escala Blues em Sol durante o improviso guiado
  useEffect(() => {
    if (
      (phase !== 'practice' && phase !== 'exam') ||
      currentStep.type !== 'harmonica_improv' ||
      !activeFrame?.harmonica
    ) {
      return
    }
    const tab = activeFrame.harmonica.primary.tab
    const now = performance.now()
    if (
      currentStep.scaleTabs.includes(tab) &&
      now - lastImprovNoteTimeRef.current > 550
    ) {
      lastImprovNoteTimeRef.current = now
      setImprovHits((prev) => {
        const next = prev + 1
        if (next >= currentStep.targetHits) {
          window.setTimeout(() => advanceStep(true), 300)
        }
        return next
      })
    }
  }, [phase, currentStep, activeFrame, advanceStep])

  const toggleStrumGuide = useCallback(() => {
    if (currentStep.type !== 'guitar_strum') return
    if (strumRunning) {
      strumMetronomeRef.current.stop()
      setStrumRunning(false)
      setStrumBeatIdx(null)
      return
    }
    setStrumHits(0)
    strumMetronomeRef.current.start({
      bpm: currentStep.bpm,
      timeSignature: '4/4',
      accentFirstBeat: true,
      subdivideEighth: true,
      onBeat: (ev) => {
        const patternIdx = (ev.beatIndex * 2 + (ev.isSubdivision ? 1 : 0)) % currentStep.pattern.length
        setStrumBeatIdx(patternIdx)
        lastStrumBeatTimeRef.current = ev.scheduledPerfMs
      },
    })
    setStrumRunning(true)
    if (!engine.isRunning) {
      void engine.start()
    }
  }, [currentStep, strumRunning, engine])

  const toggleBackingTrack = useCallback(() => {
    if (currentStep.type !== 'harmonica_improv') return
    if (backingRunning) {
      backingRef.current.stop()
      setBackingRunning(false)
      setBackingInfo(null)
      return
    }
    backingRef.current.start(currentStep.bpm, (info) => {
      setBackingInfo(info)
    })
    setBackingRunning(true)
    if (!engine.isRunning) {
      void engine.start()
    }
  }, [currentStep, backingRunning, engine])

  const startPhase = (nextPhase: LessonPhase) => {
    stopAuxAudio()
    holdStartRef.current = null
    stepDoneGuardRef.current = null
    setStepIdx(0)
    setStrumHits(0)
    setImprovHits(0)
    setExamResults([])
    setExamOutcome(null)
    setPhase(nextPhase)
    engine.resetArpeggio()
    if (nextPhase === 'practice' || nextPhase === 'exam') {
      sessionStartRef.current = Date.now()
      void engine.start()
    }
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
            onClick={() => {
              stopAuxAudio()
              void engine.stop()
              onBack()
            }}
            className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar à trilha
          </button>

          <div className="flex flex-wrap gap-1 rounded-xl border border-(--border) bg-(--surface-elevated) p-1 text-xs font-medium">
            {(
              [
                { id: 'learn', label: '1. Explicação & Demo' },
                { id: 'practice', label: '2. Prática' },
                { id: 'exam', label: '3. Prova (≥ 80%)' },
              ] as const
            ).map((tab) => {
              const active = phase === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => startPhase(tab.id)}
                  className={`tap-target rounded-lg px-3 transition-colors sm:min-h-[34px] ${
                    active ? 'bg-(--surface) text-(--ink)' : 'text-(--ink-muted)'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4">
          <span className="font-mono text-xs text-(--accent)">
            Lição {lesson.order} · {lesson.difficulty}
          </span>
          <h2 className="text-xl font-bold text-(--ink)">{lesson.title}</h2>
          <p className="text-sm text-(--ink-muted)">{lesson.subtitle}</p>
        </div>
      </section>

      {phase === 'learn' && (
        <section className="studio-panel space-y-5 rounded-2xl p-5 sm:p-6">
          <div className="space-y-2.5 text-sm leading-relaxed text-(--ink)">
            {lesson.explanation.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="studio-subpanel space-y-3 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-(--ink)">
                Demonstração em áudio (100% offline · Web Audio)
              </h3>
              <button
                type="button"
                onClick={startDemo}
                className="tap-target inline-flex items-center gap-2 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
              >
                {demoPlaying ? (
                  <>
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    Parar demo
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    Ouvir demonstração
                  </>
                )}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {lesson.steps.map((s, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors"
                  style={{
                    backgroundColor: demoStepIdx === idx ? 'var(--accent)' : 'var(--surface)',
                    color: demoStepIdx === idx ? 'var(--accent-ink)' : 'var(--ink-muted)',
                    borderColor: demoStepIdx === idx ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  {idx + 1}. {s.labelPt}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => startPhase('practice')}
              className="tap-target inline-flex items-center gap-2 rounded-xl bg-(--accent) px-5 text-sm font-semibold text-(--accent-ink)"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Ir para Prática Guiada
            </button>
            <button
              type="button"
              onClick={() => startPhase('exam')}
              className="tap-target rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-4 text-sm font-medium text-(--ink)"
            >
              Ir direto para Prova Final
            </button>
          </div>
        </section>
      )}

      {(phase === 'practice' || phase === 'exam') && (
        <section className="studio-panel space-y-5 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-semibold text-(--accent)">
                {phase === 'exam' ? 'PROVA FINAL' : 'PRÁTICA GUIADA'} · Passo {stepIdx + 1} de{' '}
                {lesson.steps.length}
              </span>
              <h3 className="text-lg font-semibold text-(--ink)">{currentStep.labelPt}</h3>
            </div>
            <button
              type="button"
              onClick={() => (engine.isRunning ? void engine.stop() : void engine.start())}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-sm font-medium text-(--ink)"
            >
              {engine.isRunning ? (
                <>
                  <MicOff className="h-4 w-4 text-(--err)" aria-hidden="true" />
                  Pausar mic
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-(--accent)" aria-hidden="true" />
                  Ativar mic
                </>
              )}
            </button>
          </div>

          {currentStep.type === 'guitar_chord' && (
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
                <FeedbackBanner feedback={engine.arpeggioState.feedback} />
              </div>
            </div>
          )}

          {currentStep.type === 'guitar_strum' && (
            <div className="space-y-4">
              <div className="grid gap-6 md:grid-cols-12 md:items-center">
                <div className="md:col-span-4">
                  <GuitarChordDiagram chord={activeChord} />
                </div>
                <div className="space-y-4 md:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-(--ink)">
                      {currentStep.stylePt} · <span className="font-mono">{currentStep.bpm} BPM</span>
                    </span>
                    <button
                      type="button"
                      onClick={toggleStrumGuide}
                      className="tap-target inline-flex items-center gap-2 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
                    >
                      {strumRunning ? (
                        <>
                          <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                          Parar guia
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          Iniciar guia ↓ ↑
                        </>
                      )}
                    </button>
                  </div>

                  {/* Guia visual de setas sincronizado ao metrônomo */}
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {currentStep.pattern.map((stroke, i) => {
                      const active = strumRunning && strumBeatIdx === i
                      return (
                        <div
                          key={i}
                          className="flex h-20 flex-col items-center justify-center rounded-xl border transition-colors"
                          style={{
                            backgroundColor: active
                              ? stroke === 'rest'
                                ? 'var(--surface-hover)'
                                : 'var(--accent)'
                              : 'var(--surface-elevated)',
                            color: active
                              ? stroke === 'rest'
                                ? 'var(--ink)'
                                : 'var(--accent-ink)'
                              : 'var(--ink-muted)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          {stroke === 'down' ? (
                            <ArrowDown className="h-7 w-7" aria-hidden="true" />
                          ) : stroke === 'up' ? (
                            <ArrowUp className="h-7 w-7" aria-hidden="true" />
                          ) : (
                            <span className="font-mono text-lg">·</span>
                          )}
                          <span className="mt-1 font-mono text-[10px]">
                            {i % 2 === 0 ? Math.floor(i / 2) + 1 : 'e'}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  <div className="studio-subpanel flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm">
                    <span className="text-(--ink)">{strumFeedbackText}</span>
                    <span className="font-mono font-semibold text-(--accent) tabular-nums">
                      {strumHits}/6 no tempo
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {currentStep.type === 'harmonica_improv' && (
            <div className="space-y-4">
              <div className="studio-subpanel flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
                <div>
                  <p className="text-sm font-semibold text-(--ink)">
                    Base Blues em Sol (12 compassos · {currentStep.bpm} BPM)
                  </p>
                  <p className="font-mono text-xs text-(--ink-muted)">
                    {backingInfo
                      ? `Compasso ${backingInfo.bar}/12 · Acorde ${backingInfo.chordName} · Tempo ${backingInfo.beat}`
                      : `Escala sugerida: ${currentStep.scaleTabs.join('  ')}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-(--accent) tabular-nums">
                    {improvHits}/{currentStep.targetHits} notas
                  </span>
                  <button
                    type="button"
                    onClick={toggleBackingTrack}
                    className="tap-target inline-flex items-center gap-2 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
                  >
                    {backingRunning ? (
                      <>
                        <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                        Parar base
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        Soltar base Blues
                      </>
                    )}
                  </button>
                </div>
              </div>

              <HarmonicaBar
                activePosition={activeFrame?.harmonica?.primary ?? null}
                equivalentTabs={[]}
                targetTab={null}
                onSelectTargetTab={() => {}}
              />
            </div>
          )}

          {(currentStep.type === 'harmonica_note' || currentStep.type === 'guitar_note') && (
            <div className="space-y-4">
              <CentsMeter
                cents={displayedCents}
                toleranceCents={
                  currentStep.type === 'harmonica_note' && currentStep.isBend
                    ? strictCfg.bendToleranceCents
                    : strictCfg.pitchToleranceCents
                }
                isActive={Boolean(activeFrame)}
                stability={activeFrame?.stability ?? 0}
                isStable={activeFrame?.isStable ?? false}
                clarity={activeFrame?.clarity ?? 0}
                frequencyHz={activeFrame?.frequencyHz ?? null}
              />
              {currentStep.type === 'harmonica_note' && (
                <HarmonicaBar
                  activePosition={activeFrame?.harmonica?.primary ?? null}
                  equivalentTabs={
                    activeFrame?.harmonica?.isEquivalent
                      ? [
                          activeFrame.harmonica.primary.tab,
                          ...activeFrame.harmonica.alternatives.map((a) => a.tab),
                        ]
                      : []
                  }
                  targetTab={currentStep.tab}
                  onSelectTargetTab={() => {}}
                />
              )}
              <FeedbackBanner feedback={stepFeedback} />
              {currentStep.type === 'harmonica_note' && (
                <p className="font-mono text-xs text-(--ink-muted)">
                  Alvo exato: {currentStep.tab} ·{' '}
                  {getHarmonicaPositionByTab(currentStep.tab)?.displayNote}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border) pt-4">
            <span className="text-xs text-(--ink-muted)">
              {phase === 'exam'
                ? `Acertos na prova: ${examResults.filter(Boolean).length}/${examResults.length}`
                : 'Acerte o passo no microfone ou avance manualmente.'}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => advanceStep(true)}
                className="tap-target rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-xs font-medium text-(--ink)"
              >
                Marcar como acerto
              </button>
              <button
                type="button"
                onClick={() => advanceStep(false)}
                className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border) px-3.5 text-xs font-medium text-(--ink-muted) hover:text-(--ink)"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                {phase === 'exam' ? 'Pular (registra erro)' : 'Pular passo'}
              </button>
            </div>
          </div>
        </section>
      )}

      {phase === 'result' && examOutcome && (
        <section className="studio-panel space-y-4 rounded-2xl p-6 text-center">
          <div className="flex justify-center">
            {examOutcome.passed ? (
              <CheckCircle2 className="h-14 w-14 text-(--ok)" aria-hidden="true" />
            ) : (
              <XCircle className="h-14 w-14 text-(--err)" aria-hidden="true" />
            )}
          </div>
          <div>
            <p
              className="font-mono text-5xl font-bold tabular-nums"
              style={{ color: examOutcome.passed ? 'var(--ok)' : 'var(--err)' }}
            >
              {examOutcome.scorePct}%
            </p>
            <h3 className="mt-2 text-xl font-bold text-(--ink)">
              {examOutcome.passed
                ? 'Aprovado! Próxima lição desbloqueada.'
                : `Ainda não atingiu ${PASSING_SCORE_PCT}%.`}
            </h3>
            <p className="mt-1 text-sm text-(--ink-muted)">
              {examOutcome.passed
                ? 'Excelente consistência. Os erros eventuais foram adicionados à sua fila de revisão automática.'
                : 'Pratique mais uma vez os passos que geraram dificuldade e refaça a prova para avançar.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => startPhase('practice')}
              className="tap-target inline-flex items-center gap-2 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-4 text-sm font-medium text-(--ink)"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Repetir lição
            </button>
            <button
              type="button"
              onClick={onBack}
              className="tap-target rounded-xl bg-(--accent) px-5 text-sm font-semibold text-(--accent-ink)"
            >
              Voltar para a trilha
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
