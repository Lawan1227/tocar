import { getHarmonicaHoleLayout, type HarmonicaPosition } from '../music/harmonica.ts'

interface HarmonicaBarProps {
  activePosition: HarmonicaPosition | null
  equivalentTabs: readonly string[]
  targetTab: string | null
  onSelectTargetTab: (tab: string | null) => void
}

const HOLE_LAYOUT = getHarmonicaHoleLayout()

export function HarmonicaBar({
  activePosition,
  equivalentTabs,
  targetTab,
  onSelectTargetTab,
}: HarmonicaBarProps) {
  const eqSet = new Set(equivalentTabs)

  return (
    <section
      className="studio-panel rounded-2xl p-4 sm:p-5"
      aria-label="Mapa visual dos 10 furos da gaita em Dó"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-(--ink)">
            Gaita Diatônica em Dó · 10 Furos (Richter)
          </h2>
          <p className="text-xs text-(--ink-muted)">
            Toque livremente ou clique em uma nota/bend abaixo para fixar como alvo de teste.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-(--ink-muted)">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-(--blow)" aria-hidden="true" />
            ↑ Soprar (+)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-(--draw)" aria-hidden="true" />
            ↓ Puxar (−)
          </span>
          {targetTab && (
            <button
              type="button"
              onClick={() => onSelectTargetTab(null)}
              className="rounded-lg border border-(--border-strong) px-2.5 py-1 text-xs text-(--ink) hover:bg-(--surface-hover)"
            >
              Limpar alvo ({targetTab})
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[660px] grid-cols-10 gap-2">
          {HOLE_LAYOUT.map((hole) => {
            const blowActive = activePosition?.tab === hole.blow.tab
            const drawActive = activePosition?.tab === hole.draw.tab
            const holeActive = activePosition?.hole === hole.hole
            const blowEq = eqSet.has(hole.blow.tab)
            const drawEq = eqSet.has(hole.draw.tab)
            const blowTarget = targetTab === hole.blow.tab
            const drawTarget = targetTab === hole.draw.tab

            return (
              <div key={hole.hole} className="flex flex-col gap-1.5">
                {/* Bends soprados (furos 8, 9, 10) */}
                <div className="flex min-h-[54px] flex-col-reverse justify-start gap-1">
                  {hole.blowBends.map((bend) => {
                    const isAct = activePosition?.tab === bend.tab
                    const isTgt = targetTab === bend.tab
                    return (
                      <button
                        key={bend.tab}
                        type="button"
                        onClick={() =>
                          onSelectTargetTab(isTgt ? null : bend.tab)
                        }
                        title={`${bend.tab} · ${bend.displayNote} · ${bend.actionLabelPt}`}
                        className="rounded-lg border px-1 py-1 font-mono text-[11px] font-medium transition-colors"
                        style={{
                          backgroundColor: isAct
                            ? 'var(--blow)'
                            : isTgt
                              ? 'var(--blow-soft)'
                              : 'var(--surface-elevated)',
                          color: isAct ? 'var(--accent-ink)' : 'var(--blow)',
                          borderColor: isAct || isTgt ? 'var(--blow)' : 'var(--border)',
                        }}
                      >
                        {bend.tab}
                      </button>
                    )
                  })}
                </div>

                {/* Nota soprada principal */}
                <button
                  type="button"
                  onClick={() =>
                    onSelectTargetTab(blowTarget ? null : hole.blow.tab)
                  }
                  title={`${hole.blow.tab} · ${hole.blow.displayNote} · Soprar`}
                  className="flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors"
                  style={{
                    backgroundColor: blowActive
                      ? 'var(--blow)'
                      : blowTarget || blowEq
                        ? 'var(--blow-soft)'
                        : 'var(--surface-elevated)',
                    color: blowActive ? 'var(--accent-ink)' : 'var(--ink)',
                    borderColor:
                      blowActive || blowTarget || blowEq
                        ? 'var(--blow)'
                        : 'var(--border)',
                  }}
                >
                  <span className="font-mono text-xs font-semibold leading-none">
                    ↑ {hole.blow.tab}
                  </span>
                  <span className="mt-1 font-mono text-[11px] opacity-85">
                    {hole.blow.noteIntl}
                  </span>
                </button>

                {/* Corpo do furo (número grande para leitura a distância) */}
                <div
                  className="flex h-12 items-center justify-center rounded-xl border font-mono text-xl font-bold tabular-nums transition-colors"
                  style={{
                    backgroundColor: holeActive
                      ? 'var(--accent)'
                      : 'var(--bg)',
                    color: holeActive ? 'var(--accent-ink)' : 'var(--ink)',
                    borderColor: holeActive
                      ? 'var(--accent)'
                      : 'var(--border-strong)',
                  }}
                >
                  {hole.hole}
                </div>

                {/* Nota aspirada principal */}
                <button
                  type="button"
                  onClick={() =>
                    onSelectTargetTab(drawTarget ? null : hole.draw.tab)
                  }
                  title={`${hole.draw.tab} · ${hole.draw.displayNote} · Puxar`}
                  className="flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors"
                  style={{
                    backgroundColor: drawActive
                      ? 'var(--draw)'
                      : drawTarget || drawEq
                        ? 'var(--draw-soft)'
                        : 'var(--surface-elevated)',
                    color: drawActive ? 'var(--accent-ink)' : 'var(--ink)',
                    borderColor:
                      drawActive || drawTarget || drawEq
                        ? 'var(--draw)'
                        : 'var(--border)',
                  }}
                >
                  <span className="font-mono text-xs font-semibold leading-none">
                    ↓ {hole.draw.tab}
                  </span>
                  <span className="mt-1 font-mono text-[11px] opacity-85">
                    {hole.draw.noteIntl}
                  </span>
                </button>

                {/* Bends aspirados (furos 1, 2, 3, 4, 6) */}
                <div className="flex min-h-[78px] flex-col justify-start gap-1">
                  {hole.drawBends.map((bend) => {
                    const isAct = activePosition?.tab === bend.tab
                    const isTgt = targetTab === bend.tab
                    return (
                      <button
                        key={bend.tab}
                        type="button"
                        onClick={() =>
                          onSelectTargetTab(isTgt ? null : bend.tab)
                        }
                        title={`${bend.tab} · ${bend.displayNote} · ${bend.actionLabelPt}`}
                        className="rounded-lg border px-1 py-1 font-mono text-[11px] font-medium transition-colors"
                        style={{
                          backgroundColor: isAct
                            ? 'var(--draw)'
                            : isTgt
                              ? 'var(--draw-soft)'
                              : 'var(--surface-elevated)',
                          color: isAct ? 'var(--accent-ink)' : 'var(--draw)',
                          borderColor: isAct || isTgt ? 'var(--draw)' : 'var(--border)',
                        }}
                      >
                        {bend.tab}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
