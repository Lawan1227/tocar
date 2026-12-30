import type { InstrumentMode, LessonProgressEntry } from '../db/tocarDb.ts'
import { getGuitarChordById } from '../music/chords.ts'
import { getGuitarFretNote } from '../music/guitar.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import type { SynthSequenceEvent } from '../audio/synthAudio.ts'
import { GUITAR_LESSONS } from './guitarLessons.ts'
import { HARMONICA_LESSONS } from './harmonicaLessons.ts'
import { PASSING_SCORE_PCT, type LessonDef, type LessonStep } from './types.ts'

export function getLessonsForInstrument(instrument: InstrumentMode): readonly LessonDef[] {
  return instrument === 'harmonica' ? HARMONICA_LESSONS : GUITAR_LESSONS
}

export function getLessonById(lessonId: string): LessonDef | undefined {
  return (
    HARMONICA_LESSONS.find((l) => l.id === lessonId) ??
    GUITAR_LESSONS.find((l) => l.id === lessonId)
  )
}

export function getNextLessonId(lesson: LessonDef): string | undefined {
  const list = getLessonsForInstrument(lesson.instrument)
  const idx = list.findIndex((item) => item.id === lesson.id)
  if (idx < 0 || idx + 1 >= list.length) return undefined
  return list[idx + 1].id
}

export function isLessonUnlocked(
  lesson: LessonDef,
  progressMap: ReadonlyMap<string, LessonProgressEntry>,
): boolean {
  if (lesson.order === 1) return true
  const entry = progressMap.get(lesson.id)
  if (entry && entry.status !== 'locked') return true
  const list = getLessonsForInstrument(lesson.instrument)
  const prev = list.find((l) => l.order === lesson.order - 1)
  if (!prev) return true
  const prevEntry = progressMap.get(prev.id)
  return Boolean(prevEntry && prevEntry.bestScore >= PASSING_SCORE_PCT)
}

export function evaluateExamPass(correctCount: number, totalSteps: number): {
  scorePct: number
  passed: boolean
  passingThreshold: number
} {
  if (totalSteps <= 0) {
    return { scorePct: 0, passed: false, passingThreshold: PASSING_SCORE_PCT }
  }
  const scorePct = Math.round((correctCount / totalSteps) * 100)
  return {
    scorePct,
    passed: scorePct >= PASSING_SCORE_PCT,
    passingThreshold: PASSING_SCORE_PCT,
  }
}

export function getStepTargetFrequency(step: LessonStep): number | null {
  if (step.type === 'harmonica_note') {
    return getHarmonicaPositionByTab(step.tab)?.frequencyHz ?? null
  }
  if (step.type === 'guitar_note') {
    return getGuitarFretNote(step.stringNumber, step.fret).frequencyHz
  }
  return null
}

export function getStepMistakeKey(step: LessonStep): string {
  switch (step.type) {
    case 'harmonica_note':
      return `harmonica:${step.tab}`
    case 'guitar_note':
      return `guitar:s${step.stringNumber}f${step.fret}`
    case 'guitar_chord':
      return `guitar:chord:${step.chordId}`
    case 'guitar_strum':
      return `guitar:strum:${step.chordId}:${step.stylePt}`
    case 'harmonica_improv':
      return 'harmonica:improv:g-blues'
  }
}

export function buildLessonDemoSequence(lesson: LessonDef): SynthSequenceEvent[] {
  const events: SynthSequenceEvent[] = []
  lesson.steps.forEach((step, idx) => {
    if (step.type === 'harmonica_note') {
      const pos = getHarmonicaPositionByTab(step.tab)
      if (!pos) return
      let startHz = pos.frequencyHz
      let endHz: number | undefined
      if (pos.isBend) {
        const cleanTab = `${pos.action === 'blow' ? '+' : '-'}${pos.hole}`
        const cleanPos = getHarmonicaPositionByTab(cleanTab)
        if (cleanPos) {
          startHz = cleanPos.frequencyHz
          endHz = pos.frequencyHz
        }
      }
      events.push({
        instrument: 'harmonica',
        freqHz: startHz,
        endFreqHz: endHz,
        durationSec: pos.isBend ? 1.15 : 0.72,
        stepIndex: idx,
      })
    } else if (step.type === 'guitar_note') {
      const note = getGuitarFretNote(step.stringNumber, step.fret)
      events.push({
        instrument: 'guitar',
        freqHz: note.frequencyHz,
        durationSec: 0.78,
        stepIndex: idx,
      })
    } else if (step.type === 'guitar_chord') {
      const chord = getGuitarChordById(step.chordId)
      if (!chord) return
      events.push({
        instrument: 'guitar',
        chordFreqs: chord.stringsToPlay.map((s) => s.frequencyHz),
        direction: 'down',
        durationSec: 1.15,
        stepIndex: idx,
      })
    } else if (step.type === 'guitar_strum') {
      const chord = getGuitarChordById(step.chordId)
      if (!chord) return
      const freqs = chord.stringsToPlay.map((s) => s.frequencyHz)
      const stepSec = 60 / step.bpm / 2
      step.pattern.forEach((stroke) => {
        events.push({
          instrument: 'guitar',
          chordFreqs: stroke === 'rest' ? [] : freqs,
          direction: stroke === 'up' ? 'up' : 'down',
          durationSec: Math.max(0.22, stepSec),
          stepIndex: idx,
        })
      })
    } else if (step.type === 'harmonica_improv') {
      step.scaleTabs.slice(0, 6).forEach((tab) => {
        const pos = getHarmonicaPositionByTab(tab)
        if (!pos) return
        events.push({
          instrument: 'harmonica',
          freqHz: pos.frequencyHz,
          durationSec: 0.55,
          stepIndex: idx,
        })
      })
    }
  })
  return events
}
