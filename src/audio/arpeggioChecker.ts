import type { GuitarChord } from '../music/chords.ts'
import { evaluateNoteAttempt } from './feedback.ts'
import { getStrictnessConfig } from './strictness.ts'
import type {
  ArpeggioState,
  ArpeggioStringStatus,
  PedagogicalFeedback,
  PitchFrameResult,
  StrictnessLevel,
} from './types.ts'

export class ArpeggioChecker {
  private chord: GuitarChord
  private stepIndex = 0
  private completed = false
  private holdAccumMs = 0
  private lastTimestampMs: number | null = null
  private lastWrong = false
  private lastFeedback: PedagogicalFeedback

  constructor(chord: GuitarChord) {
    this.chord = chord
    this.lastFeedback = this.buildWaitingFeedback('easy')
  }

  setChord(chord: GuitarChord): void {
    this.chord = chord
    this.reset()
  }

  reset(): void {
    this.stepIndex = 0
    this.completed = false
    this.holdAccumMs = 0
    this.lastTimestampMs = null
    this.lastWrong = false
    this.lastFeedback = this.buildWaitingFeedback('easy')
  }

  private buildWaitingFeedback(strictness: StrictnessLevel): PedagogicalFeedback {
    const cfg = getStrictnessConfig(strictness)
    const target = this.chord.stringsToPlay[this.stepIndex]
    if (!target) {
      return {
        status: 'correct',
        titlePt: 'Acorde completo',
        tipPt: `Todas as cordas de ${this.chord.name} (${this.chord.fullNamePt}) foram validadas.`,
        centsDiff: 0,
        timingOffsetMs: null,
        toleranceCents: cfg.pitchToleranceCents,
      }
    }
    const actionText = target.fret === 0 ? 'solta' : `casa ${target.fret}`
    return {
      status: 'waiting',
      titlePt: `Toque a ${target.stringNumber}ª corda`,
      tipPt: `Acorde ${this.chord.name}: toque a ${target.stringNumber}ª corda (${actionText}) → ${target.displayLabel}.`,
      centsDiff: null,
      timingOffsetMs: null,
      toleranceCents: cfg.pitchToleranceCents,
    }
  }

  getState(minHoldMs = 120): ArpeggioState {
    const statuses: ArpeggioStringStatus[] = [
      'muted',
      'muted',
      'muted',
      'muted',
      'muted',
      'muted',
    ]

    this.chord.stringsToPlay.forEach((target, idx) => {
      if (this.completed || idx < this.stepIndex) {
        statuses[target.stringIndex] = 'passed'
      } else if (idx === this.stepIndex) {
        statuses[target.stringIndex] = this.lastWrong ? 'wrong' : 'active'
      } else {
        statuses[target.stringIndex] = 'pending'
      }
    })

    const activeTarget = this.completed ? null : this.chord.stringsToPlay[this.stepIndex]
    const safeMinHold = Math.max(1, minHoldMs)

    return {
      chordId: this.chord.id,
      currentStepIndex: this.stepIndex,
      completed: this.completed,
      stringStatuses: [
        statuses[0],
        statuses[1],
        statuses[2],
        statuses[3],
        statuses[4],
        statuses[5],
      ],
      activeStringNumber: activeTarget ? activeTarget.stringNumber : null,
      holdProgress: this.completed
        ? 1
        : Math.min(1, Math.max(0, this.holdAccumMs / safeMinHold)),
      feedback: this.lastFeedback,
    }
  }

  processFrame(
    frame: PitchFrameResult | null,
    strictness: StrictnessLevel,
    timestampMs: number,
  ): ArpeggioState {
    const cfg = getStrictnessConfig(strictness)
    const dt =
      this.lastTimestampMs !== null
        ? Math.max(0, Math.min(120, timestampMs - this.lastTimestampMs))
        : 20
    this.lastTimestampMs = timestampMs

    if (this.completed) {
      return {
        ...this.getState(),
        holdProgress: 1,
      }
    }

    const target = this.chord.stringsToPlay[this.stepIndex]
    if (!target) {
      this.completed = true
      this.lastFeedback = this.buildWaitingFeedback(strictness)
      return {
        ...this.getState(),
        holdProgress: 1,
      }
    }

    if (!frame || !frame.isActive || frame.frequencyHz === null) {
      this.holdAccumMs = Math.max(0, this.holdAccumMs - dt * 0.5)
      this.lastWrong = false
      this.lastFeedback = this.buildWaitingFeedback(strictness)
      return {
        ...this.getState(),
        holdProgress: Math.min(1, this.holdAccumMs / cfg.minHoldMs),
      }
    }

    const evaluation = evaluateNoteAttempt({
      instrument: 'guitar',
      strictness,
      frame,
      targetHz: target.frequencyHz,
      targetLabel: `${target.stringNumber}ª corda (${target.displayLabel})`,
    })

    if (evaluation.status === 'correct') {
      this.lastWrong = false
      this.holdAccumMs += dt
      if (this.holdAccumMs >= cfg.minHoldMs) {
        this.stepIndex += 1
        this.holdAccumMs = 0
        if (this.stepIndex >= this.chord.stringsToPlay.length) {
          this.completed = true
          this.lastFeedback = {
            status: 'correct',
            titlePt: 'Acorde confirmado!',
            tipPt: `Excelente! Todas as cordas de ${this.chord.name} (${this.chord.fullNamePt}) soaram limpas.`,
            centsDiff: evaluation.centsDiff,
            timingOffsetMs: null,
            toleranceCents: evaluation.toleranceCents,
          }
        } else {
          const next = this.chord.stringsToPlay[this.stepIndex]
          this.lastFeedback = {
            status: 'correct',
            titlePt: `${target.stringNumber}ª corda OK!`,
            tipPt: `Agora toque a ${next.stringNumber}ª corda (${next.fret === 0 ? 'solta' : `casa ${next.fret}`}) → ${next.displayLabel}.`,
            centsDiff: evaluation.centsDiff,
            timingOffsetMs: null,
            toleranceCents: evaluation.toleranceCents,
          }
        }
      } else {
        this.lastFeedback = {
          ...evaluation,
          titlePt: `Segure ${target.stringNumber}ª corda…`,
        }
      }
    } else {
      this.holdAccumMs = Math.max(0, this.holdAccumMs - dt * 0.7)
      this.lastWrong = evaluation.status === 'wrong'
      this.lastFeedback = evaluation
    }

    return {
      ...this.getState(),
      holdProgress: this.completed
        ? 1
        : Math.min(1, Math.max(0, this.holdAccumMs / cfg.minHoldMs)),
    }
  }
}
