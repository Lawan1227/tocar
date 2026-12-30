import { Music, Play, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CalibrationResult, InstrumentMode, StrictnessLevel } from '../audio/types.ts'
import { tocarDb, type StoredSong } from '../db/tocarDb.ts'
import { PUBLIC_DOMAIN_SONGS } from '../songs/publicDomainSongs.ts'
import { SongImporterModal } from './SongImporterModal.tsx'
import { SongPracticePlayer } from './SongPracticePlayer.tsx'

interface SongsViewProps {
  defaultInstrument: InstrumentMode
  strictness: StrictnessLevel
  noiseGateThresholdRms: number
  onCalibrated: (result: CalibrationResult) => void
}

type SongFilter = 'all' | InstrumentMode

const FORMAT_LABELS: Record<StoredSong['format'], string> = {
  chordpro: 'Cifra Club',
  'harmonica-tab': 'Tab Gaita',
  'guitar-tab': 'Tab 6 linhas',
}

export function SongsView({
  defaultInstrument,
  strictness,
  noiseGateThresholdRms,
  onCalibrated,
}: SongsViewProps) {
  const [importedSongs, setImportedSongs] = useState<StoredSong[]>([])
  const [filter, setFilter] = useState<SongFilter>('all')
  const [showImporter, setShowImporter] = useState(false)
  const [activeSong, setActiveSong] = useState<StoredSong | null>(null)

  const loadImported = useCallback(() => {
    tocarDb.songs
      .toArray()
      .then((rows) => setImportedSongs(rows))
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadImported()
  }, [loadImported])

  const allSongs = useMemo(
    () => [...importedSongs, ...PUBLIC_DOMAIN_SONGS],
    [importedSongs],
  )

  const filtered = useMemo(
    () =>
      filter === 'all' ? allSongs : allSongs.filter((s) => s.instrument === filter),
    [allSongs, filter],
  )

  if (activeSong) {
    return (
      <SongPracticePlayer
        song={activeSong}
        strictness={strictness}
        noiseGateThresholdRms={noiseGateThresholdRms}
        onCalibrated={onCalibrated}
        onBack={() => setActiveSong(null)}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar músicas por instrumento"
          className="inline-flex rounded-xl border border-(--border) bg-(--surface) p-1"
        >
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'harmonica', label: 'Gaita em Dó' },
              { id: 'guitar', label: 'Violão' },
            ] as const
          ).map((item) => {
            const active = filter === item.id
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setFilter(item.id)}
                className={`tap-target rounded-lg px-3.5 text-sm font-semibold transition-colors sm:min-h-[38px] ${
                  active
                    ? 'bg-(--surface-elevated) text-(--ink)'
                    : 'text-(--ink-muted) hover:text-(--ink)'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <button
          id="btn-import-song"
          type="button"
          onClick={() => setShowImporter(true)}
          className="tap-target inline-flex items-center gap-2 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Importar música
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((song) => (
          <article
            key={song.id}
            className="studio-panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-(--surface-elevated) px-2 py-0.5 text-[11px] font-medium text-(--ink-muted)">
                    {song.instrument === 'harmonica' ? 'Gaita em Dó' : 'Violão'}
                  </span>
                  <span className="rounded-md bg-(--blow-soft) px-2 py-0.5 font-mono text-[11px] font-medium text-(--blow)">
                    {FORMAT_LABELS[song.format]}
                  </span>
                  <span
                    className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor:
                        song.source === 'public-domain'
                          ? 'var(--ok-soft)'
                          : 'var(--accent-soft)',
                      color:
                        song.source === 'public-domain' ? 'var(--ok)' : 'var(--accent)',
                    }}
                  >
                    {song.source === 'public-domain' ? 'Domínio público' : 'Importada'}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-(--ink)">{song.title}</h3>
                {song.artist && (
                  <p className="text-xs text-(--ink-muted)">{song.artist}</p>
                )}
              </div>
              <Music className="h-5 w-5 shrink-0 text-(--ink-subtle)" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between border-t border-(--border) pt-3">
              <span className="font-mono text-xs text-(--ink-subtle) tabular-nums">
                {song.bpm} BPM base
              </span>
              <div className="flex items-center gap-2">
                {song.source === 'imported' && (
                  <button
                    type="button"
                    aria-label={`Remover ${song.title}`}
                    onClick={() => {
                      void tocarDb.songs.delete(song.id).then(loadImported)
                    }}
                    className="tap-target inline-flex w-10 items-center justify-center rounded-xl border border-(--border) text-(--err) hover:bg-(--err-soft)"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveSong(song)}
                  className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-sm font-semibold text-(--ink) hover:bg-(--surface-hover)"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-(--accent)" aria-hidden="true" />
                  Praticar
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {showImporter && (
        <SongImporterModal
          defaultInstrument={defaultInstrument}
          onClose={() => setShowImporter(false)}
          onSave={(song) => {
            void tocarDb.songs.put(song).then(() => {
              loadImported()
              setShowImporter(false)
              setActiveSong(song)
            })
          }}
        />
      )}
    </div>
  )
}
