/**
 * Geradores determinísticos de áudio sintético (PRNG seeded Mulberry32)
 * para validar o motor DSP sem depender de microfone real nem aleatoriedade instável.
 */

export function createSeededRng(seed = 42): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function whiteNoiseSample(rng: () => number): number {
  return rng() * 2 - 1
}

export interface SynthNoteOptions {
  amplitude?: number
  attackSec?: number
  decayRate?: number
  noiseLevel?: number
  seed?: number
  harmonicAmps?: readonly number[]
}

/**
 * Simula corda de violão de nylon dedilhada: ataque suave (12–20 ms),
 * decaimento exponencial e harmônicos fortes.
 */
export function generateNylonGuitarNote(
  freqHz: number,
  sampleRate: number,
  durationSec: number,
  opts: SynthNoteOptions = {},
): Float32Array {
  const length = Math.round(sampleRate * durationSec)
  const out = new Float32Array(length)
  const amplitude = opts.amplitude ?? 0.5
  const attackSec = opts.attackSec ?? 0.016
  const decayRate = opts.decayRate ?? 1.8
  const noiseLevel = opts.noiseLevel ?? 0
  const rng = createSeededRng(opts.seed ?? 101)
  const harmonics = opts.harmonicAmps ?? [1.0, 0.72, 0.42, 0.24, 0.14]

  let maxAbs = 0
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate
    const attackEnv = attackSec > 0 ? Math.min(1, t / attackSec) : 1
    const env = attackEnv * Math.exp(-decayRate * t)

    let sig = 0
    for (let h = 0; h < harmonics.length; h++) {
      const partialFreq = freqHz * (h + 1)
      if (partialFreq >= sampleRate * 0.48) break
      const partialDecay = Math.exp(-0.35 * h * t)
      sig += harmonics[h] * partialDecay * Math.sin(2 * Math.PI * partialFreq * t)
    }

    const noise = noiseLevel > 0 ? noiseLevel * whiteNoiseSample(rng) : 0
    const val = sig * env + noise
    out[i] = val
    if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val)
  }

  if (maxAbs > 0) {
    const norm = amplitude / maxAbs
    for (let i = 0; i < length; i++) {
      out[i] *= norm
    }
  }
  return out
}

/**
 * Simula palheta metálica de gaita diatônica: harmônicos ímpares e pares
 * sustentados, com opção de ruído branco de sopro.
 */
export function generateHarmonicaReedNote(
  freqHz: number,
  sampleRate: number,
  durationSec: number,
  opts: SynthNoteOptions = {},
): Float32Array {
  const length = Math.round(sampleRate * durationSec)
  const out = new Float32Array(length)
  const amplitude = opts.amplitude ?? 0.45
  const attackSec = opts.attackSec ?? 0.02
  const noiseLevel = opts.noiseLevel ?? 0
  const rng = createSeededRng(opts.seed ?? 202)
  const harmonics = opts.harmonicAmps ?? [1.0, 0.52, 0.48, 0.25, 0.22, 0.12]

  let maxAbs = 0
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate
    const attackEnv = attackSec > 0 ? Math.min(1, t / attackSec) : 1
    let sig = 0
    for (let h = 0; h < harmonics.length; h++) {
      const partialFreq = freqHz * (h + 1)
      if (partialFreq >= sampleRate * 0.48) break
      sig += harmonics[h] * Math.sin(2 * Math.PI * partialFreq * t)
    }
    const noise = noiseLevel > 0 ? noiseLevel * whiteNoiseSample(rng) : 0
    const val = sig * attackEnv + noise
    out[i] = val
    if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val)
  }

  if (maxAbs > 0) {
    const norm = amplitude / maxAbs
    for (let i = 0; i < length; i++) {
      out[i] *= norm
    }
  }
  return out
}

/**
 * Gera um bend deslizante contínuo em fase (sem cliques) da frequência inicial até a final.
 */
export function generateHarmonicaBend(
  startHz: number,
  endHz: number,
  sampleRate: number,
  durationSec: number,
  opts: {
    amplitude?: number
    noiseLevel?: number
    seed?: number
    holdStartFrac?: number
    holdEndFrac?: number
  } = {},
): Float32Array {
  const length = Math.round(sampleRate * durationSec)
  const out = new Float32Array(length)
  const amplitude = opts.amplitude ?? 0.45
  const noiseLevel = opts.noiseLevel ?? 0.015
  const rng = createSeededRng(opts.seed ?? 303)
  const holdStartFrac = opts.holdStartFrac ?? 0.25
  const holdEndFrac = opts.holdEndFrac ?? 0.35
  const harmonics = [1.0, 0.45, 0.36, 0.18]

  let phase = 0
  let maxAbs = 0
  for (let i = 0; i < length; i++) {
    const frac = i / Math.max(1, length - 1)
    let ratio = 0
    if (frac <= holdStartFrac) {
      ratio = 0
    } else if (frac >= 1 - holdEndFrac) {
      ratio = 1
    } else {
      ratio = (frac - holdStartFrac) / (1 - holdStartFrac - holdEndFrac)
    }

    // Interpolação suave em log-frequência (musicalmente linear em semitons)
    const instFreq = startHz * Math.pow(endHz / startHz, ratio)
    phase += (2 * Math.PI * instFreq) / sampleRate

    let sig = 0
    for (let h = 0; h < harmonics.length; h++) {
      if (instFreq * (h + 1) >= sampleRate * 0.48) break
      sig += harmonics[h] * Math.sin(phase * (h + 1))
    }
    const noise = noiseLevel > 0 ? noiseLevel * whiteNoiseSample(rng) : 0
    const val = sig + noise
    out[i] = val
    if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val)
  }

  if (maxAbs > 0) {
    const norm = amplitude / maxAbs
    for (let i = 0; i < length; i++) out[i] *= norm
  }
  return out
}

export function generateNoiseBuffer(
  length: number,
  rmsTarget: number,
  seed = 777,
): Float32Array {
  const out = new Float32Array(length)
  const rng = createSeededRng(seed)
  let sumSq = 0
  for (let i = 0; i < length; i++) {
    const v = whiteNoiseSample(rng)
    out[i] = v
    sumSq += v * v
  }
  const currentRms = Math.sqrt(sumSq / Math.max(1, length)) || 1
  const scale = rmsTarget / currentRms
  for (let i = 0; i < length; i++) {
    out[i] *= scale
  }
  return out
}

/**
 * Gera uma faixa rítmica com ataques de corda/palheta em instantes exatos.
 */
export function generateRhythmTrack(
  onsetTimesSec: readonly number[],
  sampleRate: number,
  totalDurationSec: number,
  baseFreqHz = 196.0,
  noiseLevel = 0.008,
  seed = 505,
): Float32Array {
  const totalLen = Math.round(sampleRate * totalDurationSec)
  const out = generateNoiseBuffer(totalLen, noiseLevel, seed)
  const noteLenSec = 0.28

  for (let idx = 0; idx < onsetTimesSec.length; idx++) {
    const startSample = Math.round(onsetTimesSec[idx] * sampleRate)
    const note = generateNylonGuitarNote(baseFreqHz, sampleRate, noteLenSec, {
      amplitude: 0.55,
      attackSec: 0.006,
      decayRate: 7.5,
      noiseLevel: 0.01,
      seed: seed + idx,
    })
    for (let j = 0; j < note.length && startSample + j < totalLen; j++) {
      out[startSample + j] += note[j]
    }
  }

  return out
}

/**
 * Gera um acorde de violão de nylon com atraso realista de palhetada/dedilhado (~12 ms/corda).
 */
export function generateNylonChord(
  freqsHz: readonly number[],
  sampleRate: number,
  durationSec: number,
  noiseLevel = 0.006,
  seed = 808,
): Float32Array {
  const totalLen = Math.round(sampleRate * durationSec)
  const out = generateNoiseBuffer(totalLen, noiseLevel, seed)
  const strumOffsetSamples = Math.round(0.012 * sampleRate)

  for (let s = 0; s < freqsHz.length; s++) {
    const start = s * strumOffsetSamples
    const note = generateNylonGuitarNote(freqsHz[s], sampleRate, durationSec, {
      amplitude: 0.36,
      attackSec: 0.012,
      decayRate: 1.4,
      harmonicAmps: [1.0, 0.48, 0.25, 0.12],
      seed: seed + s * 13,
    })
    for (let i = 0; i < note.length && start + i < totalLen; i++) {
      out[start + i] += note[i]
    }
  }

  // Normaliza para evitar clipping
  let peak = 0
  for (let i = 0; i < totalLen; i++) {
    const abs = Math.abs(out[i])
    if (abs > peak) peak = abs
  }
  if (peak > 0.85) {
    const scale = 0.85 / peak
    for (let i = 0; i < totalLen; i++) out[i] *= scale
  }
  return out
}
