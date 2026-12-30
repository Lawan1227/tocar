import {
  GUITAR_CHORDS,
  buildChordTemplateVector,
  type GuitarChord,
} from '../music/chords.ts'
import { frequencyToMidi } from '../music/notes.ts'
import { computeMagnitudeSpectrum, computeRms, isPowerOfTwo } from './fft.ts'
import type { ChordCandidate, ChordDetectionResult } from './types.ts'

const CHORD_TEMPLATES: readonly { chord: GuitarChord; vector: Float32Array }[] =
  GUITAR_CHORDS.map((chord) => ({
    chord,
    vector: buildChordTemplateVector(chord),
  }))

export const EXPERIMENTAL_CHORD_CONFIDENCE_THRESHOLD = 0.62

export function computeChromagram(
  samples: Float32Array,
  sampleRate: number,
  minHz = 75,
  maxHz = 2200,
): Float32Array {
  const chroma = new Float32Array(12)
  if (!isPowerOfTwo(samples.length)) {
    return chroma
  }

  const magnitudes = computeMagnitudeSpectrum(samples, true)
  const fftSize = samples.length
  const binWidth = sampleRate / fftSize
  const minBin = Math.max(1, Math.floor(minHz / binWidth))
  const maxBin = Math.min(magnitudes.length - 1, Math.ceil(maxHz / binWidth))

  // Redução suave de piso de ruído espectral para destacar parciais musicais
  let sumMag = 0
  let count = 0
  for (let b = minBin; b <= maxBin; b++) {
    sumMag += magnitudes[b]
    count++
  }
  const meanMag = count > 0 ? sumMag / count : 0
  const floor = meanMag * 0.45

  for (let b = minBin; b <= maxBin; b++) {
    const mag = magnitudes[b] - floor
    if (mag <= 0) continue
    const freq = b * binWidth
    const midi = frequencyToMidi(freq)
    const pitchClass = ((Math.round(midi) % 12) + 12) % 12
    // Compressão logarítmica para evitar que a fundamental ou um único harmônico domine tudo
    chroma[pitchClass] += Math.log1p(mag * 45)
  }

  // Normalização L2
  let normSq = 0
  for (let i = 0; i < 12; i++) normSq += chroma[i] * chroma[i]
  const norm = Math.sqrt(normSq)
  if (norm > 1e-8) {
    for (let i = 0; i < 12; i++) chroma[i] /= norm
  }
  return chroma
}

export function detectChordExperimental(
  samples: Float32Array,
  sampleRate: number,
  noiseGateThresholdRms = 0.012,
): ChordDetectionResult {
  const rms = computeRms(samples)
  const chroma = computeChromagram(samples, sampleRate)
  const chromaArr = Array.from(chroma)

  const minRmsForChord = noiseGateThresholdRms * 1.4
  if (rms < minRmsForChord) {
    return {
      chroma: chromaArr,
      bestMatch: null,
      secondMatch: null,
      confidence: 0,
      isUncertain: true,
      warningPt:
        'Sinal baixo demais para reconhecer acorde inteiro. Toque todas as cordas com firmeza ou use o modo corda por corda.',
      rms,
    }
  }

  // Calcula entropia/uniformidade do chromagrama para detectar ruído branco ou sinal muito poluído
  let chromaSum = 0
  let maxChroma = 0
  for (let i = 0; i < 12; i++) {
    chromaSum += chroma[i]
    if (chroma[i] > maxChroma) maxChroma = chroma[i]
  }
  const flatness = chromaSum > 0 ? maxChroma / chromaSum : 0

  const scored: ChordCandidate[] = CHORD_TEMPLATES.map(({ chord, vector }) => {
    let dot = 0
    for (let i = 0; i < 12; i++) {
      dot += chroma[i] * vector[i]
    }
    // Penalidade para energia relevante fora das notas do acorde
    let outOfChordEnergy = 0
    let missingRequired = 0
    const chordSet = new Set(chord.pitchClasses)
    for (let pc = 0; pc < 12; pc++) {
      if (!chordSet.has(pc)) {
        outOfChordEnergy += chroma[pc]
      }
    }
    for (const req of chord.requiredPitchClasses) {
      if (chroma[req] < 0.16) {
        missingRequired += 0.12
      }
    }
    // Pequeno bônus para tríades puras quando não há evidência forte de 7ª
    const chordSizePenalty = chord.pitchClasses.length === 4 ? 0.025 : 0
    const score = dot - 0.18 * outOfChordEnergy - missingRequired - chordSizePenalty
    return {
      chordId: chord.id,
      name: chord.name,
      fullNamePt: chord.fullNamePt,
      score: Number(score.toFixed(4)),
    }
  })

  scored.sort((a, b) => b.score - a.score)
  const bestMatch = scored[0] ?? null
  const secondMatch = scored[1] ?? null

  if (!bestMatch) {
    return {
      chroma: chromaArr,
      bestMatch: null,
      secondMatch: null,
      confidence: 0,
      isUncertain: true,
      warningPt: 'Não foi possível estimar o acorde neste trecho.',
      rms,
    }
  }

  const margin = secondMatch ? Math.max(0, bestMatch.score - secondMatch.score) : bestMatch.score
  const normalizedScore = Math.max(0, Math.min(1, (bestMatch.score - 0.18) / 0.72))
  const marginBonus = Math.max(0, Math.min(1, margin / 0.18))
  let confidence = normalizedScore * 0.65 + marginBonus * 0.35

  // Se o espectro for muito plano (ruído) ou muito concentrado em 1 nota só, reduz confiança
  const tooFlat = flatness < 0.15
  const singleNoteLike = flatness > 0.78
  if (tooFlat || singleNoteLike) {
    confidence *= 0.45
  }
  confidence = Number(Math.max(0, Math.min(1, confidence)).toFixed(3))

  const isUncertain =
    confidence < EXPERIMENTAL_CHORD_CONFIDENCE_THRESHOLD || tooFlat || singleNoteLike

  let warningPt: string | null = null
  if (tooFlat) {
    warningPt =
      'Ruído ou espectro muito disperso. Para validação confiável, prefira o modo Acorde Corda por Corda.'
  } else if (singleNoteLike) {
    warningPt =
      'Parece haver apenas uma nota soando. Toque o acorde inteiro ou use o modo Acorde Corda por Corda.'
  } else if (isUncertain) {
    warningPt =
      'Confiança baixa no acorde inteiro (modo experimental). Use o modo Corda por Corda para confirmar cada dedo.'
  }

  return {
    chroma: chromaArr,
    bestMatch,
    secondMatch,
    confidence,
    isUncertain,
    warningPt,
    rms,
  }
}
