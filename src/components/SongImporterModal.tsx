import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { InstrumentMode, StoredSong } from '../db/tocarDb.ts'
import { parseSongContent } from '../songs/parsers.ts'
import type { SongFormat } from '../songs/types.ts'

interface SongImporterModalProps {
  defaultInstrument: InstrumentMode
  onClose: () => void
  onSave: (song: StoredSong) => void
}

const EXAMPLE_HARMONICA = `# Minha melodia
+4 -4 +5 +6
4 -4 5 -4'`

const EXAMPLE_CIFRA = `C              G7
Exemplo de cifra acima da letra
         F              C
Troque os acordes no seu ritmo`

const EXAMPLE_GUITAR_TAB = `e|--0--1--3--1--0--|
B|-----------------|
G|-----------------|
D|-----------------|
A|-----------------|
E|-----------------|`

export function SongImporterModal({
  defaultInstrument,
  onClose,
  onSave,
}: SongImporterModalProps) {
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [instrument, setInstrument] = useState<InstrumentMode>(defaultInstrument)
  const [format, setFormat] = useState<SongFormat | 'auto'>('auto')
  const [bpm, setBpm] = useState(90)
  const [content, setContent] = useState('')

  const preview = useMemo(
    () => parseSongContent(content, instrument, format),
    [content, instrument, format],
  )

  const canSave = title.trim().length > 0 && preview.events.length > 0

  const handleSave = () => {
    if (!canSave) return
    const song: StoredSong = {
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim(),
      artist: artist.trim() || 'Importada pelo usuário',
      instrument,
      source: 'imported',
      format: preview.format,
      content: content.trim(),
      bpm: Math.max(40, Math.min(200, Math.round(bpm))),
      updatedAt: new Date().toISOString(),
    }
    onSave(song)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importar música em texto simples"
    >
      <div className="studio-panel max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-(--ink)">Importar música (texto simples)</h2>
            <p className="text-xs text-(--ink-muted)">
              Suporta cifras estilo Cifra Club, tablaturas de gaita (+4 -4 +5 / 4 -4 5) e
              tablaturas de violão em 6 linhas (e|---0---|).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar importador"
            className="tap-target inline-flex w-10 items-center justify-center rounded-xl border border-(--border) bg-(--surface-elevated) text-(--ink)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="imp-title" className="mb-1 block text-xs font-medium text-(--ink-muted)">
              Título
            </label>
            <input
              id="imp-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Meu estudo de blues"
              className="tap-target w-full rounded-xl border border-(--border-strong) bg-(--bg) px-3 text-sm text-(--ink)"
            />
          </div>
          <div>
            <label htmlFor="imp-artist" className="mb-1 block text-xs font-medium text-(--ink-muted)">
              Autor / nota (opcional)
            </label>
            <input
              id="imp-artist"
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Ex.: Estudo pessoal"
              className="tap-target w-full rounded-xl border border-(--border-strong) bg-(--bg) px-3 text-sm text-(--ink)"
            />
          </div>
          <div>
            <label htmlFor="imp-inst" className="mb-1 block text-xs font-medium text-(--ink-muted)">
              Instrumento
            </label>
            <select
              id="imp-inst"
              value={instrument}
              onChange={(e) => setInstrument(e.target.value as InstrumentMode)}
              className="tap-target w-full rounded-xl border border-(--border-strong) bg-(--bg) px-3 text-sm text-(--ink)"
            >
              <option value="harmonica">Gaita em Dó</option>
              <option value="guitar">Violão (Nylon · Destro)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="imp-format" className="mb-1 block text-xs font-medium text-(--ink-muted)">
                Formato
              </label>
              <select
                id="imp-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as SongFormat | 'auto')}
                className="tap-target w-full rounded-xl border border-(--border-strong) bg-(--bg) px-2 text-sm text-(--ink)"
              >
                <option value="auto">Auto</option>
                <option value="harmonica-tab">Tab gaita</option>
                <option value="chordpro">Cifra Club</option>
                <option value="guitar-tab">Tab 6 linhas</option>
              </select>
            </div>
            <div>
              <label htmlFor="imp-bpm" className="mb-1 block text-xs font-medium text-(--ink-muted)">
                BPM base
              </label>
              <input
                id="imp-bpm"
                type="number"
                min={40}
                max={200}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="tap-target w-full rounded-xl border border-(--border-strong) bg-(--bg) px-3 font-mono text-sm text-(--ink)"
              />
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="imp-content" className="text-xs font-medium text-(--ink-muted)">
              Conteúdo em texto simples
            </label>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setInstrument('harmonica')
                  setFormat('harmonica-tab')
                  setContent(EXAMPLE_HARMONICA)
                }}
                className="rounded-md border border-(--border) bg-(--surface-elevated) px-2 py-0.5 text-(--ink-muted) hover:text-(--ink)"
              >
                Exemplo gaita
              </button>
              <button
                type="button"
                onClick={() => {
                  setInstrument('guitar')
                  setFormat('chordpro')
                  setContent(EXAMPLE_CIFRA)
                }}
                className="rounded-md border border-(--border) bg-(--surface-elevated) px-2 py-0.5 text-(--ink-muted) hover:text-(--ink)"
              >
                Exemplo cifra
              </button>
              <button
                type="button"
                onClick={() => {
                  setInstrument('guitar')
                  setFormat('guitar-tab')
                  setContent(EXAMPLE_GUITAR_TAB)
                }}
                className="rounded-md border border-(--border) bg-(--surface-elevated) px-2 py-0.5 text-(--ink-muted) hover:text-(--ink)"
              >
                Exemplo tab 6 linhas
              </button>
            </div>
          </div>
          <textarea
            id="imp-content"
            rows={7}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Cole aqui a cifra ou tablatura..."
            className="w-full rounded-xl border border-(--border-strong) bg-(--bg) p-3 font-mono text-sm text-(--ink)"
          />
        </div>

        <div className="studio-subpanel mt-3 rounded-xl p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-(--ink)">
              Prévia: {preview.events.length} evento(s) reconhecido(s) · Formato:{' '}
              <span className="font-mono text-(--accent)">{preview.format}</span>
            </span>
          </div>
          {preview.warnings.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-(--warn)">
              {preview.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
          {preview.events.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px] text-(--ink-muted)">
              {preview.events.slice(0, 14).map((ev) => (
                <span
                  key={ev.index}
                  className="rounded bg-(--surface) px-1.5 py-0.5 text-(--ink)"
                >
                  {ev.label}
                </span>
              ))}
              {preview.events.length > 14 && (
                <span>+{preview.events.length - 14}…</span>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="tap-target rounded-xl border border-(--border) px-4 text-sm font-medium text-(--ink-muted)"
          >
            Cancelar
          </button>
          <button
            id="btn-save-imported-song"
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink) disabled:opacity-45"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Salvar offline
          </button>
        </div>
      </div>
    </div>
  )
}
