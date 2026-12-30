import { describe, expect, it } from 'vitest'
import {
  applySpeedToBpm,
  nextLoopIndex,
  parseCifraClub,
  parseGuitarTab6Lines,
  parseHarmonicaTab,
} from '../parsers.ts'
import { PUBLIC_DOMAIN_SONGS } from '../publicDomainSongs.ts'

describe('Parsers de músicas — Cifra Club, Tab Gaita e Tab Violão 6 linhas', () => {
  it('faz parse de tablatura de gaita com e sem sinal + e bends', () => {
    const res = parseHarmonicaTab(`# Estudo\n+4 -4 +5\n4 -4 5 -4' -2''`)
    expect(res.format).toBe('harmonica-tab')
    expect(res.events.map((e) => e.harmonicaTab)).toEqual([
      '+4',
      '-4',
      '+5',
      '+4',
      '-4',
      '+5',
      "-4'",
      "-2''",
    ])
    expect(res.events[0].lyric).toBe('Estudo')
  })

  it('faz parse de cifra estilo Cifra Club com acordes acima da letra', () => {
    const res = parseCifraClub(`C          G7\nAtirei o pau no gato\n           C\nNão morreu-reu-reu`)
    expect(res.format).toBe('chordpro')
    expect(res.events.map((e) => e.chordId)).toEqual(['C', 'G7', 'C'])
    expect(res.events[0].lyric).toBe('Atirei o pau no gato')
  })

  it('faz parse de tablatura de violão 6 linhas incluindo casas de 2 dígitos', () => {
    const tab = `e|--0--3--10--12--|
B|--1--------------|
G|-----------------|
D|-----------------|
A|-----------------|
E|-----------------|`
    const res = parseGuitarTab6Lines(tab)
    expect(res.format).toBe('guitar-tab')
    expect(res.events.length).toBe(4)
    expect(res.events[0].guitarNotes?.length).toBe(2)
    expect(res.events[2].guitarNotes?.[0].fret).toBe(10)
    expect(res.events[3].guitarNotes?.[0].fret).toBe(12)
  })

  it('valida biblioteca inicial exclusivamente de domínio público', () => {
    expect(PUBLIC_DOMAIN_SONGS.length).toBeGreaterThanOrEqual(5)
    expect(PUBLIC_DOMAIN_SONGS.every((s) => s.source === 'public-domain')).toBe(true)
    PUBLIC_DOMAIN_SONGS.forEach((song) => {
      const parsed =
        song.format === 'harmonica-tab'
          ? parseHarmonicaTab(song.content)
          : song.format === 'guitar-tab'
            ? parseGuitarTab6Lines(song.content)
            : parseCifraClub(song.content)
      expect(parsed.events.length).toBeGreaterThan(3)
    })
  })

  it('calcula velocidade (%) e Loop A-B corretamente', () => {
    expect(applySpeedToBpm(100, 50)).toBe(50)
    expect(applySpeedToBpm(100, 75)).toBe(75)
    expect(applySpeedToBpm(100, 120)).toBe(120)

    expect(nextLoopIndex(2, 8, 2, 4)).toBe(3)
    expect(nextLoopIndex(4, 8, 2, 4)).toBe(2)
    expect(nextLoopIndex(0, 8, 2, 4)).toBe(2)
    expect(nextLoopIndex(7, 8, null, null)).toBe(0)
  })
})
