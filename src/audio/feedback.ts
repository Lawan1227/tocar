import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import { centsBetween, formatCents, frequencyToNoteInfo, midiToLabels } from '../music/notes.ts'
import { evaluateOnsetTiming } from './onsetDetector.ts'
import { getStrictnessConfig } from './strictness.ts'
import type {
  InstrumentMode,
  PedagogicalFeedback,
  PitchFrameResult,
  StrictnessLevel,
} from './types.ts'

export interface EvaluateAttemptParams {
  instrument: InstrumentMode
  strictness: StrictnessLevel
  frame: PitchFrameResult | null
  targetHz: number
  targetLabel?: string
  targetTab?: string | null
  isBend?: boolean
  expectedTimeMs?: number | null
  detectedOnsetMs?: number | null
}

function getBendTip(targetTab: string | null | undefined, direction: 'sharp' | 'flat'): string {
  const pos = targetTab ? getHarmonicaPositionByTab(targetTab) : undefined
  if (!pos || !pos.isBend) {
    return direction === 'sharp'
      ? 'Relaxe um pouco a embocadura e reduza a pressão do ar.'
      : 'Apoie melhor o ar e feche levemente a boca para centralizar a nota.'
  }
  if (pos.action === 'draw') {
    if (direction === 'sharp') {
      return 'O bend ainda está alto: recue a língua em "i→u" e abra o fundo da garganta sem puxar mais forte.'
    }
    return 'O bend desceu demais: avance um pouco a língua e alivie a abertura da garganta até o ponto certo.'
  }
  if (direction === 'sharp') {
    return 'No bend soprado agudo, forme um espaço menor na frente da boca (som de "i" firme) e direcione o ar devagar.'
  }
  return 'Relaxe levemente a posição da língua para o bend soprado subir até a afinação alvo.'
}

function getHarmonicaWrongTip(
  detectedTab: string | null,
  targetTab: string | null | undefined,
): string {
  if (!detectedTab || !targetTab) {
    return 'Isole um único furo com os lábios relaxados e confira se deve soprar (↑) ou puxar (↓).'
  }
  const detected = getHarmonicaPositionByTab(detectedTab)
  const target = getHarmonicaPositionByTab(targetTab)
  if (!detected || !target) {
    return `Tente tocar ${targetTab} isolando bem um furo por vez.`
  }
  if (detected.hole === target.hole && detected.action !== target.action) {
    const move = target.action === 'blow' ? 'SOPRE (↑)' : 'PUXE (↓)'
    return `Você acertou o furo ${target.hole}, mas inverteu o ar: agora ${move}.`
  }
  if (detected.hole === target.hole && detected.action === target.action) {
    return target.isBend
      ? `Furo e direção corretos, mas o bend ainda não chegou em ${target.tab}. Ajuste a língua devagar.`
      : `Você entrou em bend no furo ${target.hole}. Relaxe a boca e a garganta para soar a nota limpa ${target.tab}.`
  }
  const delta = target.hole - detected.hole
  const direction = delta > 0 ? 'para a direita (agudos)' : 'para a esquerda (graves)'
  const count = Math.abs(delta)
  const plural = count === 1 ? 'furo' : 'furos'
  return `Você tocou ${detected.tab}. Deslize ${count} ${plural} ${direction} até ${target.tab}.`
}

function getGuitarWrongTip(
  detectedHz: number,
  targetHz: number,
  targetLabel?: string,
): string {
  const detInfo = frequencyToNoteInfo(detectedHz, false)
  const targetInfo = frequencyToNoteInfo(targetHz, false)
  const semitones = Math.round(detInfo.midi - targetInfo.midi)
  const direction =
    semitones > 0
      ? 'mais aguda (solte ou suba para uma corda mais grossa/casa menor)'
      : 'mais grave (aperte uma casa acima ou toque uma corda mais fina)'
  const label = targetLabel ?? targetInfo.displayLabel
  if (Math.abs(semitones) === 12) {
    return `Soou ${detInfo.displayLabel}, uma oitava ${semitones > 0 ? 'acima' : 'abaixo'} de ${label}. Confira a corda certa.`
  }
  return `Soou ${detInfo.displayLabel}, mas o alvo é ${label}. Procure uma nota ${direction}.`
}

export function evaluateNoteAttempt(params: EvaluateAttemptParams): PedagogicalFeedback {
  const {
    instrument,
    strictness,
    frame,
    targetHz,
    targetLabel,
    targetTab,
    isBend = false,
    expectedTimeMs = null,
    detectedOnsetMs = null,
  } = params

  const cfg = getStrictnessConfig(strictness)
  const toleranceCents = isBend ? cfg.bendToleranceCents : cfg.pitchToleranceCents

  if (!frame || !frame.isActive || frame.frequencyHz === null) {
    return {
      status: 'waiting',
      titlePt: 'Aguardando som',
      tipPt:
        instrument === 'harmonica'
          ? 'Toque uma nota limpa e sustentada na gaita para receber feedback.'
          : 'Toque uma corda de cada vez perto do microfone para avaliar afinação e ritmo.',
      centsDiff: null,
      timingOffsetMs: null,
      toleranceCents,
    }
  }

  const centsDiff = Math.round(centsBetween(frame.frequencyHz, targetHz))
  const absCents = Math.abs(centsDiff)
  const timing =
    expectedTimeMs !== null && detectedOnsetMs !== null
      ? evaluateOnsetTiming(detectedOnsetMs, expectedTimeMs, strictness)
      : null

  // Se a nota estiver fora da faixa próxima (> 120 cents), classifica como Errado
  if (absCents > 120) {
    const tipPt =
      instrument === 'harmonica'
        ? getHarmonicaWrongTip(frame.harmonica?.primary.tab ?? null, targetTab)
        : getGuitarWrongTip(frame.frequencyHz, targetHz, targetLabel)

    return {
      status: 'wrong',
      titlePt: 'Errado',
      tipPt,
      centsDiff,
      timingOffsetMs: timing ? timing.offsetMs : null,
      toleranceCents,
    }
  }

  // Nota próxima, mas acima ou abaixo da tolerância
  if (absCents > toleranceCents) {
    if (centsDiff > 0) {
      return {
        status: 'sharp',
        titlePt: `Alto (${formatCents(centsDiff)})`,
        tipPt:
          instrument === 'harmonica'
            ? getBendTip(targetTab, 'sharp')
            : 'A nota está um pouco aguda. Alivie a pressão excessiva do dedo na casa ou confira a afinação da corda.',
        centsDiff,
        timingOffsetMs: timing ? timing.offsetMs : null,
        toleranceCents,
      }
    }
    return {
      status: 'flat',
      titlePt: `Baixo (${formatCents(centsDiff)})`,
      tipPt:
        instrument === 'harmonica'
          ? getBendTip(targetTab, 'flat')
          : 'A nota está um pouco grave. Posicione o dedo bem perto do traste ou aperte levemente a tarraxa se for corda solta.',
      centsDiff,
      timingOffsetMs: timing ? timing.offsetMs : null,
      toleranceCents,
    }
  }

  // Afinação correta — verifica tempo quando houver referência rítmica
  if (timing && !timing.withinWindow) {
    if (timing.status === 'early') {
      return {
        status: 'early',
        titlePt: `Adiantado (${timing.offsetMs} ms)`,
        tipPt:
          'A afinação está ótima, mas o ataque entrou antes do tempo. Respire e espere o pulso do metrônomo.',
        centsDiff,
        timingOffsetMs: timing.offsetMs,
        toleranceCents,
      }
    }
    return {
      status: 'late',
      titlePt: `Atrasado (+${timing.offsetMs} ms)`,
      tipPt:
        'A afinação está ótima, mas o ataque entrou depois do tempo. Antecipe o movimento do dedo ou do ar.',
      centsDiff,
      timingOffsetMs: timing.offsetMs,
      toleranceCents,
    }
  }

  if (!frame.isStable && frame.stability < 0.35) {
    return {
      status: 'unstable',
      titlePt: 'Estabilizando',
      tipPt:
        instrument === 'harmonica'
          ? 'Mantenha o fluxo de ar constante por mais um instante.'
          : 'Deixe a corda soar firme sem abafar com a mão direita.',
      centsDiff,
      timingOffsetMs: timing ? timing.offsetMs : null,
      toleranceCents,
    }
  }

  const label = targetLabel ?? midiToLabels(frequencyToNoteInfo(targetHz).nearestMidi).displayLabel
  return {
    status: 'correct',
    titlePt: 'Certo',
    tipPt: `Excelente! ${label} dentro da tolerância (±${toleranceCents} cents).`,
    centsDiff,
    timingOffsetMs: timing ? timing.offsetMs : null,
    toleranceCents,
  }
}

export function buildFreePlayFeedback(
  instrument: InstrumentMode,
  strictness: StrictnessLevel,
  frame: PitchFrameResult | null,
): PedagogicalFeedback {
  const cfg = getStrictnessConfig(strictness)
  if (!frame || !frame.isActive || !frame.note || frame.frequencyHz === null) {
    return {
      status: 'waiting',
      titlePt: 'Aguardando som',
      tipPt:
        instrument === 'harmonica'
          ? 'Toque um furo isolado na gaita em Dó (soprando, puxando ou fazendo bend).'
          : 'Toque uma corda do violão de nylon por vez (E2 até E4 e notas presas).',
      centsDiff: null,
      timingOffsetMs: null,
      toleranceCents: cfg.pitchToleranceCents,
    }
  }

  const cents = frame.note.cents
  const absCents = Math.abs(cents)
  const tolerance =
    instrument === 'harmonica' && frame.harmonica?.primary.isBend
      ? cfg.bendToleranceCents
      : cfg.pitchToleranceCents

  if (absCents <= tolerance) {
    const label =
      instrument === 'harmonica' && frame.harmonica
        ? `${frame.harmonica.primary.tab} · ${frame.harmonica.primary.displayNote}`
        : frame.note.displayLabel
    return {
      status: 'correct',
      titlePt: 'Certo',
      tipPt: frame.harmonica?.isEquivalent
        ? `Nota ${label} afinada. Esta altura existe em -2 (2↓) e +3 (3↑).`
        : `Nota ${label} afinada dentro de ±${tolerance} cents.`,
      centsDiff: cents,
      timingOffsetMs: null,
      toleranceCents: tolerance,
    }
  }

  if (cents > 0) {
    return {
      status: 'sharp',
      titlePt: `Alto (${formatCents(cents)})`,
      tipPt:
        instrument === 'harmonica'
          ? getBendTip(frame.harmonica?.primary.tab, 'sharp')
          : 'Um pouco acima da nota central. Confira a tensão da corda ou pressão do dedo.',
      centsDiff: cents,
      timingOffsetMs: null,
      toleranceCents: tolerance,
    }
  }

  return {
    status: 'flat',
    titlePt: `Baixo (${formatCents(cents)})`,
    tipPt:
      instrument === 'harmonica'
        ? getBendTip(frame.harmonica?.primary.tab, 'flat')
        : 'Um pouco abaixo da nota central. Aperte mais perto do traste ou ajuste a afinação.',
    centsDiff: cents,
    timingOffsetMs: null,
    toleranceCents: tolerance,
  }
}
