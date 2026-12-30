import type { InstrumentMode } from '../db/tocarDb.ts'
import type { LessonStep } from './types.ts'

export interface PlacementChallenge {
  id: string
  promptPt: string
  step: LessonStep
}

export const HARMONICA_PLACEMENT_CHALLENGES: readonly PlacementChallenge[] = [
  {
    id: 'hp-1',
    promptPt: 'Nota limpa central: toque +4 (C5 / Dó)',
    step: { type: 'harmonica_note', tab: '+4', labelPt: '+4 (C5 / Dó)' },
  },
  {
    id: 'hp-2',
    promptPt: 'Equivalência da 2ª posição: toque -2 (G4 / Sol)',
    step: { type: 'harmonica_note', tab: '-2', labelPt: '-2 (G4 / Sol)' },
  },
  {
    id: 'hp-3',
    promptPt: 'Controle de bend: toque -4\' (Db5 / Ré♭)',
    step: { type: 'harmonica_note', tab: "-4'", labelPt: "-4' (Db5)", isBend: true },
  },
]

export const GUITAR_PLACEMENT_CHALLENGES: readonly PlacementChallenge[] = [
  {
    id: 'gp-1',
    promptPt: 'Corda grave solta: toque a 6ª corda (E2 / Mi)',
    step: { type: 'guitar_note', stringNumber: 6, fret: 0, labelPt: '6ª corda (E2)' },
  },
  {
    id: 'gp-2',
    promptPt: 'Acorde aberto: toque Em corda por corda',
    step: { type: 'guitar_chord', chordId: 'Em', labelPt: 'Acorde Em' },
  },
  {
    id: 'gp-3',
    promptPt: 'Acorde com pestana: toque F corda por corda',
    step: { type: 'guitar_chord', chordId: 'F', labelPt: 'Acorde F (pestana)' },
  },
]

export function getPlacementChallenges(
  instrument: InstrumentMode,
): readonly PlacementChallenge[] {
  return instrument === 'harmonica'
    ? HARMONICA_PLACEMENT_CHALLENGES
    : GUITAR_PLACEMENT_CHALLENGES
}

/**
 * Converte a quantidade de acertos (0..3) no número de lições iniciais liberadas como concluídas.
 * 0 acertos → começa na lição 1 (índice 0).
 * 1 acerto  → libera até lição 2.
 * 2 acertos → libera até lição 4.
 * 3 acertos → libera até lição 6.
 */
export function computeUnlockedLessonsFromPlacement(correctCount: number): number {
  if (correctCount >= 3) return 5
  if (correctCount === 2) return 3
  if (correctCount === 1) return 1
  return 0
}
