let sharedAudioContext: AudioContext | null = null

export function getPlaybackAudioContext(): AudioContext {
  if (typeof window === 'undefined') {
    throw new Error('Web Audio API indisponível fora do navegador.')
  }
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    const AudioCtx = window.AudioContext
    sharedAudioContext = new AudioCtx({ latencyHint: 'interactive' })
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume()
  }
  return sharedAudioContext
}

export async function ensurePlaybackAudioRunning(): Promise<AudioContext> {
  const ctx = getPlaybackAudioContext()
  if (ctx.state === 'suspended') {
    await ctx.resume()
  }
  return ctx
}
