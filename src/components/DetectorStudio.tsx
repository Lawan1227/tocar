import { AlertCircle, Mic, MicOff, RotateCcw } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { buildFreePlayFeedback, evaluateNoteAttempt } from '../audio/feedback.ts'
import { getStrictnessConfig } from '../audio/strictness.ts'
import type { CalibrationResult } from '../audio/types.ts'
import { useAudioEngine, type GuitarSubMode } from '../hooks/useAudioEngine.ts'
import { usePwaStatus } from '../hooks/usePwaStatus.ts'
import { useSettings } from '../hooks/useSettings.ts'
import { GUITAR_CHORDS, getGuitarChordById } from '../music/chords.ts'
import { getGuitarString } from '../music/guitar.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import { centsBetween } from '../music/notes.ts'
import { CentsMeter } from './CentsMeter.tsx'
import { ExperimentalChordPanel } from './ExperimentalChordPanel.tsx'
import { FeedbackBanner } from './FeedbackBanner.tsx'
import { GuitarChordDiagram } from './GuitarChordDiagram.tsx'
import { GuitarStringStrip } from './GuitarStringStrip.tsx'
import { HarmonicaBar } from './HarmonicaBar.tsx'
import { OnsetPulseBar } from './OnsetPulseBar.tsx'
import { SignalGateMeter } from './SignalGateMeter.tsx'
import { StudioHeader } from './StudioHeader.tsx'

const QUICK_HARMONICA_TARGETS = ['+4', '-4', '-2', '+3', "-2'", "-2''", "-3'", "-4'", "+8'", "+10'"]

export function DetectorStudio() {
  const { settings, toggleTheme, setStrictness, setInstrument, saveNoiseCalibration } =
    useSettings()
  const pwa = usePwaStatus()

  const [harmonicaTargetTab, setHarmonicaTargetTab] = useState<string | null>(null)
  const [guitarSubMode, setGuitarSubMode] = useState<GuitarSubMode>('note')
  const [guitarTargetString, setGuitarTargetString] = useState<6 | 5 | 4 | 3 | 2 | 1 | null>(
    null,
  )
  const [selectedChordId, setSelectedChordId] = useState<string>('C')

  const activeChord = useMemo(
    () => getGuitarChordById(selectedChordId) ?? GUITAR_CHORDS[0],
    [selectedChordId],
  )

  const handleCalibrated = useCallback(
    (result: CalibrationResult) => {
      saveNoiseCalibration(
        result.noiseFloorRms,
        result.noiseGateThresholdRms,
        result.calibratedAt,
      )
    },
    [saveNoiseCalibration],
  )

  const engine = useAudioEngine({
    instrument: settings.instrument,
    guitarSubMode,
    strictness: settings.strictness,
    noiseGateThresholdRms: settings.noiseGateThresholdRms,
    harmonicaExpectedTab: harmonicaTargetTab,
    activeChord,
    onCalibrated: handleCalibrated,
  })

  const strictCfg = getStrictnessConfig(settings.strictness)
  const activeFrame = engine.frame?.isActive ? engine.frame : null

  const harmonicaTargetPos = harmonicaTargetTab
    ? getHarmonicaPositionByTab(harmonicaTargetTab) ?? null
    : null
  const guitarTargetStringDef =
    guitarTargetString !== null ? getGuitarString(guitarTargetString) : null

  // Tolerância efetiva no medidor (bends têm leve margem extra)
  const effectiveToleranceCents =
    settings.instrument === 'harmonica' &&
    (harmonicaTargetPos?.isBend || activeFrame?.harmonica?.primary.isBend)
      ? strictCfg.bendToleranceCents
      : strictCfg.pitchToleranceCents

  // Calcula cents exibidos: em relação ao alvo fixado ou à nota cromática mais próxima
  const displayedCents = useMemo(() => {
    if (!activeFrame || activeFrame.frequencyHz === null) return null
    if (settings.instrument === 'harmonica' && harmonicaTargetPos) {
      return Math.round(
        centsBetween(activeFrame.frequencyHz, harmonicaTargetPos.frequencyHz),
      )
    }
    if (
      settings.instrument === 'guitar' &&
      guitarSubMode === 'note' &&
      guitarTargetStringDef
    ) {
      return Math.round(
        centsBetween(activeFrame.frequencyHz, guitarTargetStringDef.frequencyHz),
      )
    }
    return activeFrame.note?.cents ?? null
  }, [
    activeFrame,
    settings.instrument,
    harmonicaTargetPos,
    guitarSubMode,
    guitarTargetStringDef,
  ])

  const feedback = useMemo(() => {
    if (settings.instrument === 'guitar' && guitarSubMode === 'arpeggio') {
      return engine.arpeggioState.feedback
    }
    if (settings.instrument === 'harmonica' && harmonicaTargetPos) {
      return evaluateNoteAttempt({
        instrument: 'harmonica',
        strictness: settings.strictness,
        frame: engine.frame,
        targetHz: harmonicaTargetPos.frequencyHz,
        targetTab: harmonicaTargetPos.tab,
        targetLabel: `${harmonicaTargetPos.tab} (${harmonicaTargetPos.displayNote})`,
        isBend: harmonicaTargetPos.isBend,
      })
    }
    if (
      settings.instrument === 'guitar' &&
      guitarSubMode === 'note' &&
      guitarTargetStringDef
    ) {
      return evaluateNoteAttempt({
        instrument: 'guitar',
        strictness: settings.strictness,
        frame: engine.frame,
        targetHz: guitarTargetStringDef.frequencyHz,
        targetLabel: `${guitarTargetStringDef.label} corda (${guitarTargetStringDef.displayNote})`,
      })
    }
    return buildFreePlayFeedback(settings.instrument, settings.strictness, engine.frame)
  }, [
    settings.instrument,
    settings.strictness,
    guitarSubMode,
    engine.arpeggioState.feedback,
    engine.frame,
    harmonicaTargetPos,
    guitarTargetStringDef,
  ])

  const activeHarmonicaPos = activeFrame?.harmonica?.primary ?? null
  const equivalentTabs = activeFrame?.harmonica?.isEquivalent
    ? [
        activeFrame.harmonica.primary.tab,
        ...activeFrame.harmonica.alternatives.map((a) => a.tab),
      ]
    : []

  const mainNoteDisplay =
    activeFrame?.note?.displayLabel ??
    (settings.instrument === 'harmonica'
      ? harmonicaTargetPos
        ? harmonicaTargetPos.displayNote
        : '— / —'
      : guitarTargetStringDef
        ? guitarTargetStringDef.displayNote
        : '— / —')

  const isTargetPreviewOnly = !activeFrame && (harmonicaTargetPos || guitarTargetStringDef)

  return (
    <div className="min-h-screen bg-(--bg) text-(--ink)">
      <StudioHeader
        theme={settings.theme}
        strictness={settings.strictness}
        isOnline={pwa.isOnline}
        offlineReady={pwa.offlineReady}
        canInstall={pwa.canInstall}
        onToggleTheme={toggleTheme}
        onChangeStrictness={setStrictness}
        onInstall={() => {
          void pwa.promptInstall()
        }}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {/* Barra superior de instrumento + botão principal de microfone */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Selecionar instrumento"
            className="inline-flex rounded-xl border border-(--border) bg-(--surface) p-1"
          >
            <button
              id="tab-harmonica"
              role="tab"
              type="button"
              aria-selected={settings.instrument === 'harmonica'}
              onClick={() => setInstrument('harmonica')}
              className={`tap-target rounded-lg px-4 text-sm font-semibold transition-colors ${
                settings.instrument === 'harmonica'
                  ? 'bg-(--surface-elevated) text-(--ink)'
                  : 'text-(--ink-muted) hover:text-(--ink)'
              }`}
            >
              Gaita em Dó
            </button>
            <button
              id="tab-guitar"
              role="tab"
              type="button"
              aria-selected={settings.instrument === 'guitar'}
              onClick={() => setInstrument('guitar')}
              className={`tap-target rounded-lg px-4 text-sm font-semibold transition-colors ${
                settings.instrument === 'guitar'
                  ? 'bg-(--surface-elevated) text-(--ink)'
                  : 'text-(--ink-muted) hover:text-(--ink)'
              }`}
            >
              Violão (Nylon · Destro)
            </button>
          </div>

          <button
            id="btn-toggle-mic"
            type="button"
            onClick={() => {
              if (engine.isRunning) {
                void engine.stop()
              } else {
                void engine.start()
              }
            }}
            disabled={engine.isStarting}
            className="tap-target inline-flex items-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors disabled:opacity-70"
            style={{
              backgroundColor: engine.isRunning ? 'var(--err-soft)' : 'var(--accent)',
              color: engine.isRunning ? 'var(--err)' : 'var(--accent-ink)',
              border: engine.isRunning
                ? '1px solid var(--err)'
                : '1px solid transparent',
            }}
          >
            {engine.isRunning ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                Pausar Microfone
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                {engine.isStarting ? 'Abrindo microfone…' : 'Ativar Microfone'}
              </>
            )}
          </button>
        </section>

        {/* Mensagem de erro de microfone / HTTPS */}
        {engine.micError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-(--err) bg-(--err-soft) px-4 py-3 text-sm"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-(--err)"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-(--err)">Erro no microfone</p>
              <p className="text-(--ink)">{engine.micError.messagePt}</p>
            </div>
          </div>
        )}

        {/* Submodos específicos do violão */}
        {settings.instrument === 'guitar' && (
          <div
            role="group"
            aria-label="Modo de leitura do violão"
            className="flex flex-wrap items-center gap-2"
          >
            {(
              [
                { id: 'note', label: 'Nota / Corda' },
                { id: 'arpeggio', label: 'Acorde Corda por Corda' },
                { id: 'experimental_chord', label: 'Acorde Inteiro (Experimental)' },
              ] as const
            ).map((m) => {
              const active = guitarSubMode === m.id
              return (
                <button
                  key={m.id}
                  id={`guitar-mode-${m.id}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setGuitarSubMode(m.id)}
                  className={`tap-target rounded-xl border px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? 'border-(--accent) bg-(--accent-soft) text-(--accent)'
                      : 'border-(--border) bg-(--surface) text-(--ink-muted) hover:text-(--ink)'
                  }`}
                >
                  {m.label}
                </button>
              )
            })}
          </div>
        )}

        {/* Painel principal do Estúdio de Detecção */}
        {settings.instrument === 'guitar' && guitarSubMode === 'experimental_chord' ? (
          <section className="studio-panel rounded-2xl p-5 sm:p-6">
            <ExperimentalChordPanel
              result={engine.chordResult}
              isRunning={engine.isRunning}
            />
          </section>
        ) : (
          <section className="studio-panel rounded-2xl p-5 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              {/* Leitura principal gigante para enxergar a distância */}
              <div className="space-y-2 lg:col-span-5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-(--ink-muted)">
                  <span>
                    {activeFrame
                      ? 'Nota detectada'
                      : isTargetPreviewOnly
                        ? 'Alvo selecionado'
                        : 'Aguardando áudio'}
                  </span>
                  {engine.sampleRate && (
                    <span className="font-mono text-(--ink-subtle)">
                      · {(engine.sampleRate / 1000).toFixed(1)} kHz
                    </span>
                  )}
                  {activeFrame?.subHarmonicCorrected && (
                    <span className="rounded bg-(--blow-soft) px-1.5 py-0.5 font-mono text-[11px] text-(--blow)">
                      Sub-harmônico OK
                    </span>
                  )}
                </div>

                <div
                  className="font-mono text-5xl font-bold tracking-tight tabular-nums sm:text-6xl"
                  style={{
                    color: activeFrame ? 'var(--ink)' : 'var(--ink-subtle)',
                  }}
                >
                  {mainNoteDisplay}
                </div>

                {settings.instrument === 'harmonica' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {activeHarmonicaPos ? (
                      <>
                        <span
                          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-lg font-bold"
                          style={{
                            backgroundColor:
                              activeHarmonicaPos.action === 'blow'
                                ? 'var(--blow-soft)'
                                : 'var(--draw-soft)',
                            color:
                              activeHarmonicaPos.action === 'blow'
                                ? 'var(--blow)'
                                : 'var(--draw)',
                          }}
                        >
                          Furo {activeHarmonicaPos.hole} ·{' '}
                          {activeHarmonicaPos.arrowWithBend} ·{' '}
                          {activeHarmonicaPos.tab}
                        </span>
                        <span className="text-sm font-medium text-(--ink-muted)">
                          {activeHarmonicaPos.shortTechniquePt}
                        </span>
                        {activeFrame?.harmonica?.isEquivalent && (
                          <span className="rounded-lg border border-(--border-strong) bg-(--surface-elevated) px-2.5 py-1 font-mono text-xs text-(--ink)">
                            Equivalente:{' '}
                            {activeFrame.harmonica.primary.hole}
                            {activeFrame.harmonica.primary.arrow} /{' '}
                            {activeFrame.harmonica.alternatives[0].hole}
                            {activeFrame.harmonica.alternatives[0].arrow}
                          </span>
                        )}
                      </>
                    ) : harmonicaTargetPos ? (
                      <span className="text-sm text-(--ink-muted)">
                        Alvo: <strong className="font-mono text-(--ink)">{harmonicaTargetPos.tab}</strong>{' '}
                        (Furo {harmonicaTargetPos.hole} {harmonicaTargetPos.arrowWithBend} ·{' '}
                        {harmonicaTargetPos.shortTechniquePt})
                      </span>
                    ) : (
                      <span className="text-sm text-(--ink-muted)">
                        Suporte completo: +1 (C4) a +10 (C7) e todos os 12 bends.
                      </span>
                    )}
                  </div>
                )}

                {settings.instrument === 'guitar' && guitarSubMode === 'note' && (
                  <p className="text-sm text-(--ink-muted)">
                    Faixa ajustada para violão de nylon (E2 82,4 Hz até notas agudas).
                    {guitarTargetStringDef
                      ? ` Alvo fixado: ${guitarTargetStringDef.label} corda.`
                      : ' Toque uma corda por vez ou selecione um alvo abaixo.'}
                  </p>
                )}
              </div>

              {/* Medidor de cents -50..+50 */}
              <div className="lg:col-span-7">
                <CentsMeter
                  cents={displayedCents}
                  toleranceCents={effectiveToleranceCents}
                  isActive={Boolean(activeFrame)}
                  stability={activeFrame?.stability ?? 0}
                  isStable={activeFrame?.isStable ?? false}
                  clarity={activeFrame?.clarity ?? 0}
                  frequencyHz={activeFrame?.frequencyHz ?? null}
                />
              </div>
            </div>

            {!(settings.instrument === 'guitar' && guitarSubMode === 'arpeggio') && (
              <div className="mt-5">
                <FeedbackBanner feedback={feedback} />
              </div>
            )}
          </section>
        )}

        {/* Área específica do instrumento */}
        {settings.instrument === 'harmonica' ? (
          <>
            <HarmonicaBar
              activePosition={activeHarmonicaPos}
              equivalentTabs={equivalentTabs}
              targetTab={harmonicaTargetTab}
              onSelectTargetTab={setHarmonicaTargetTab}
            />

            <section className="studio-panel rounded-2xl p-4 sm:p-5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-(--ink)">
                  Atalhos rápidos de teste (inclui equivalência 2↓ / 3↑ e bends)
                </h2>
                {harmonicaTargetTab && (
                  <button
                    type="button"
                    onClick={() => setHarmonicaTargetTab(null)}
                    className="text-xs font-medium text-(--accent) hover:underline"
                  >
                    Modo livre
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_HARMONICA_TARGETS.map((tab) => {
                  const pos = getHarmonicaPositionByTab(tab)
                  if (!pos) return null
                  const active = harmonicaTargetTab === tab
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setHarmonicaTargetTab(active ? null : tab)}
                      className="tap-target rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition-colors sm:min-h-[38px]"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface-elevated)',
                        color: active ? 'var(--accent-ink)' : 'var(--ink)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      {pos.tab} · {pos.noteIntl}
                    </button>
                  )
                })}
              </div>
            </section>
          </>
        ) : guitarSubMode === 'arpeggio' ? (
          <section className="studio-panel rounded-2xl p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-(--ink)">
                  Conferência confiável de acordes · Corda por corda
                </h2>
                <p className="text-xs text-(--ink-muted)">
                  Toque da corda mais grave até a mais aguda. Cordas com × são puladas
                  automaticamente.
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
                <label htmlFor="chord-select" className="sr-only">
                  Selecionar acorde
                </label>
                <select
                  id="chord-select"
                  value={selectedChordId}
                  onChange={(e) => setSelectedChordId(e.target.value)}
                  className="tap-target min-w-0 flex-1 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 font-mono text-sm font-semibold text-(--ink) sm:flex-none"
                >
                  {GUITAR_CHORDS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.fullNamePt}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={engine.resetArpeggio}
                  className="tap-target inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-(--border) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reiniciar
                </button>
              </div>
            </div>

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
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-(--ink-muted)">
                    <span>Progresso da nota atual</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(engine.arpeggioState.holdProgress * 100)}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-(--meter-track)">
                    <div
                      className="h-full rounded-full transition-all duration-75"
                      style={{
                        width: `${Math.round(engine.arpeggioState.holdProgress * 100)}%`,
                        backgroundColor: engine.arpeggioState.completed
                          ? 'var(--ok)'
                          : 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
                <FeedbackBanner feedback={engine.arpeggioState.feedback} />
              </div>
            </div>
          </section>
        ) : guitarSubMode === 'note' ? (
          <section className="studio-panel rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-(--ink)">
                  Cordas Soltas · Violão de Nylon (E-A-D-G-B-e)
                </h2>
                <p className="text-xs text-(--ink-muted)">
                  Clique em uma corda para fixar como alvo de teste ou deixe livre para
                  detectar qualquer nota.
                </p>
              </div>
              {guitarTargetString !== null && (
                <button
                  type="button"
                  onClick={() => setGuitarTargetString(null)}
                  className="rounded-lg border border-(--border-strong) px-2.5 py-1 text-xs text-(--ink) hover:bg-(--surface-hover)"
                >
                  Limpar alvo
                </button>
              )}
            </div>
            <GuitarStringStrip
              detectedMidi={activeFrame?.note?.midi ?? null}
              selectedStringNumber={guitarTargetString}
              onSelectString={setGuitarTargetString}
            />
          </section>
        ) : null}

        {/* Controles secundários: Calibração de ruído + detecção rítmica (onsets) */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SignalGateMeter
              liveRms={engine.liveRms}
              liveDbfs={engine.liveDbfs}
              noiseFloorRms={settings.noiseFloorRms}
              noiseGateThresholdRms={settings.noiseGateThresholdRms}
              calibratedAt={settings.calibratedAt}
              isCalibrating={engine.isCalibrating}
              calibrationProgress={engine.calibrationProgress}
              lastCalibration={engine.lastCalibration}
              onCalibrate={() => {
                void engine.startCalibration()
              }}
            />
          </div>
          <div className="flex flex-col justify-between gap-3 lg:col-span-5">
            <OnsetPulseBar
              lastOnset={engine.lastOnset}
              onsetCount={engine.onsetCount}
              estimatedBpm={engine.estimatedBpm}
              rhythmWindowMs={strictCfg.rhythmWindowMs}
            />
            <div className="studio-panel rounded-2xl px-4 py-3 text-xs text-(--ink-muted)">
              <span className="font-semibold text-(--ink)">Rigor atual:</span>{' '}
              {strictCfg.labelPt} — {strictCfg.shortDescPt}. Sem chat e sem IA: toda a
              análise roda localmente no seu aparelho.
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
