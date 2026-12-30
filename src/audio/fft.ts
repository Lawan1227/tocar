const hannWindowCache = new Map<number, Float32Array>()

export function getHannWindow(size: number): Float32Array {
  const cached = hannWindowCache.get(size)
  if (cached) return cached

  const window = new Float32Array(size)
  if (size <= 1) {
    window.fill(1)
  } else {
    const factor = (2 * Math.PI) / (size - 1)
    for (let i = 0; i < size; i++) {
      window[i] = 0.5 * (1 - Math.cos(factor * i))
    }
  }
  hannWindowCache.set(size, window)
  return window
}

export function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0
}

export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sumSq = 0
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]
    sumSq += v * v
  }
  return Math.sqrt(sumSq / samples.length)
}

export function rmsToDbfs(rms: number): number {
  if (rms <= 1e-6) return -120
  return Math.max(-120, Math.min(0, 20 * Math.log10(rms)))
}

export function removeDcOffsetAndHighPass(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz: number,
  output?: Float32Array,
): Float32Array {
  const n = samples.length
  const out = output && output.length === n ? output : new Float32Array(n)
  if (n === 0) return out

  let mean = 0
  for (let i = 0; i < n; i++) {
    mean += samples[i]
  }
  mean /= n

  if (cutoffHz <= 0 || sampleRate <= 0) {
    for (let i = 0; i < n; i++) {
      out[i] = samples[i] - mean
    }
    return out
  }

  // Filtro passa-alta de 1ª ordem: y[n] = alpha * (y[n-1] + x[n] - x[n-1])
  const rc = 1 / (2 * Math.PI * cutoffHz)
  const dt = 1 / sampleRate
  const alpha = rc / (rc + dt)

  let prevX = samples[0] - mean
  let prevY = 0
  out[0] = 0
  for (let i = 1; i < n; i++) {
    const x = samples[i] - mean
    const y = alpha * (prevY + x - prevX)
    out[i] = y
    prevX = x
    prevY = y
  }
  return out
}

/**
 * FFT iterativa Radix-2 Cooley-Tukey com janela de Hann.
 * Retorna as magnitudes dos primeiros N/2 + 1 bins (de 0 Hz até Nyquist).
 */
export function computeMagnitudeSpectrum(
  samples: Float32Array,
  applyWindow = true,
): Float32Array {
  const n = samples.length
  if (!isPowerOfTwo(n)) {
    throw new Error(`FFT size must be a power of 2, received ${n}`)
  }

  const real = new Float32Array(n)
  const imag = new Float32Array(n)

  if (applyWindow) {
    const win = getHannWindow(n)
    for (let i = 0; i < n; i++) {
      real[i] = samples[i] * win[i]
    }
  } else {
    real.set(samples)
  }

  // Bit-reversal permutation
  let j = 0
  for (let i = 1; i < n; i++) {
    let bit = n >> 1
    while (j & bit) {
      j ^= bit
      bit >>= 1
    }
    j ^= bit
    if (i < j) {
      const tmp = real[i]
      real[i] = real[j]
      real[j] = tmp
    }
  }

  // Butterfly stages
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const angleStep = (-2 * Math.PI) / size
    const wMulRe = Math.cos(angleStep)
    const wMulIm = Math.sin(angleStep)

    for (let start = 0; start < n; start += size) {
      let wRe = 1
      let wIm = 0
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k
        const oddIdx = evenIdx + half

        const tRe = wRe * real[oddIdx] - wIm * imag[oddIdx]
        const tIm = wRe * imag[oddIdx] + wIm * real[oddIdx]

        real[oddIdx] = real[evenIdx] - tRe
        imag[oddIdx] = imag[evenIdx] - tIm
        real[evenIdx] += tRe
        imag[evenIdx] += tIm

        const nextWRe = wRe * wMulRe - wIm * wMulIm
        wIm = wRe * wMulIm + wIm * wMulRe
        wRe = nextWRe
      }
    }
  }

  const bins = (n >> 1) + 1
  const magnitudes = new Float32Array(bins)
  const scale = applyWindow ? 4 / n : 2 / n
  for (let i = 0; i < bins; i++) {
    magnitudes[i] = Math.hypot(real[i], imag[i]) * scale
  }
  return magnitudes
}

export function getSpectralMagnitudeAtFrequency(
  magnitudes: Float32Array,
  freqHz: number,
  sampleRate: number,
  fftSize: number,
  neighborBins = 2,
): number {
  const binWidth = sampleRate / fftSize
  const centerBin = Math.round(freqHz / binWidth)
  const minBin = Math.max(1, centerBin - neighborBins)
  const maxBin = Math.min(magnitudes.length - 1, centerBin + neighborBins)
  let peak = 0
  for (let b = minBin; b <= maxBin; b++) {
    if (magnitudes[b] > peak) {
      peak = magnitudes[b]
    }
  }
  return peak
}
