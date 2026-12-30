export interface MicrophoneSession {
  audioContext: AudioContext
  stream: MediaStream
  analyser: AnalyserNode
  bufferSize: number
  sampleRate: number
  timeDomainBuffer: Float32Array<ArrayBuffer>
  stop: () => Promise<void>
}

export interface MicrophoneError {
  code: 'insecure_context' | 'unsupported' | 'permission_denied' | 'not_found' | 'unknown'
  messagePt: string
}

export function mapMicrophoneError(err: unknown): MicrophoneError {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      code: 'insecure_context',
      messagePt:
        'O microfone exige conexão HTTPS (ou localhost). Abra o app pela URL HTTPS do GitHub Pages.',
    }
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      code: 'unsupported',
      messagePt:
        'Este navegador não oferece captura de áudio via Web Audio API. Tente Chrome atualizado no Android ou computador.',
    }
  }

  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return {
        code: 'permission_denied',
        messagePt:
          'Permissão do microfone negada. Libere o acesso ao microfone nas configurações do navegador e tente novamente.',
      }
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return {
        code: 'not_found',
        messagePt:
          'Nenhum microfone encontrado neste dispositivo. Conecte um microfone e tente novamente.',
      }
    }
  }

  return {
    code: 'unknown',
    messagePt:
      'Não foi possível iniciar o microfone. Feche outros apps que usam áudio e tente novamente.',
  }
}

export async function startMicrophoneCapture(bufferSize = 4096): Promise<MicrophoneSession> {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw mapMicrophoneError(null)
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw mapMicrophoneError(null)
  }

  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    })
  } catch (err) {
    throw mapMicrophoneError(err)
  }

  const AudioCtx = window.AudioContext
  const audioContext = new AudioCtx({ latencyHint: 'interactive' })
  if (audioContext.state === 'suspended') {
    await audioContext.resume()
  }

  const source = audioContext.createMediaStreamSource(stream)
  const analyser = audioContext.createAnalyser()
  analyser.fftSize = bufferSize
  analyser.smoothingTimeConstant = 0
  source.connect(analyser)

  const timeDomainBuffer = new Float32Array(new ArrayBuffer(bufferSize * 4))

  const stop = async () => {
    try {
      source.disconnect()
      analyser.disconnect()
    } catch {
      // ignora erro de desconexão
    }
    stream.getTracks().forEach((track) => track.stop())
    if (audioContext.state !== 'closed') {
      await audioContext.close()
    }
  }

  return {
    audioContext,
    stream,
    analyser,
    bufferSize,
    sampleRate: audioContext.sampleRate,
    timeDomainBuffer,
    stop,
  }
}
