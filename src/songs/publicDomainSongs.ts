import type { StoredSong } from '../db/tocarDb.ts'

const PD_DATE = '2026-01-01T00:00:00.000Z'

export const PUBLIC_DOMAIN_SONGS: readonly StoredSong[] = [
  {
    id: 'pd-oh-susanna-harmonica',
    title: 'Oh! Susanna',
    artist: 'Stephen Foster (1848 · Domínio público)',
    instrument: 'harmonica',
    source: 'public-domain',
    format: 'harmonica-tab',
    bpm: 96,
    updatedAt: PD_DATE,
    content: `# Verso 1
+4 -4 +5 +6 +6 -6 +6 +5 +4 -4 +5 +5 -4 +4 -4
# Verso 2
+4 -4 +5 +6 +6 -6 +6 +5 +4 -4 +5 +5 -4 -4 +4
# Refrão
-5 -5 -6 -6 -6 +6 +6 +5 +4 -4
+4 -4 +5 +6 +6 -6 +6 +5 +4 -4 +5 +5 -4 -4 +4`,
  },
  {
    id: 'pd-ode-to-joy-harmonica',
    title: 'Ode to Joy (Hino à Alegria)',
    artist: 'Ludwig van Beethoven (1824 · Domínio público)',
    instrument: 'harmonica',
    source: 'public-domain',
    format: 'harmonica-tab',
    bpm: 92,
    updatedAt: PD_DATE,
    content: `# Tema A
+5 +5 -5 +6 +6 -5 +5 -4 +4 +4 -4 +5 +5 -4 -4
# Tema B
+5 +5 -5 +6 +6 -5 +5 -4 +4 +4 -4 +5 -4 +4 +4`,
  },
  {
    id: 'pd-amazing-grace-harmonica',
    title: 'Amazing Grace',
    artist: 'Tradicional / John Newton (1779 · Domínio público)',
    instrument: 'harmonica',
    source: 'public-domain',
    format: 'harmonica-tab',
    bpm: 74,
    updatedAt: PD_DATE,
    content: `# Frase 1
+4 +5 +6 +5 +6 -6 +5 +4
# Frase 2
+3 +4 +5 +6 +5 +6 -7
# Frase 3
+6 +7 +6 +5 +4 +3 +4 +5 +4`,
  },
  {
    id: 'pd-atirei-pau-gato-guitar',
    title: 'Atirei o Pau no Gato',
    artist: 'Folclore brasileiro (Domínio público)',
    instrument: 'guitar',
    source: 'public-domain',
    format: 'chordpro',
    bpm: 98,
    updatedAt: PD_DATE,
    content: `C                         G7
Atirei o pau no gato-to, mas o gato-to
                       C
Não morreu-reu-reu, Dona Chica-ca
         F               C
Admirou-se-se, do berro, do berro
G7                 C
Que o gato deu: Miau!`,
  },
  {
    id: 'pd-oh-susanna-guitar',
    title: 'Oh! Susanna (Cifra)',
    artist: 'Stephen Foster (1848 · Domínio público)',
    instrument: 'guitar',
    source: 'public-domain',
    format: 'chordpro',
    bpm: 100,
    updatedAt: PD_DATE,
    content: `C                           G
Oh! Susanna, oh don't you cry for me
C                 G           C
For I come from Alabama with my banjo on my knee
F                 C
Oh! Susanna, oh don't you cry for me
C                 G           C
For I come from Alabama with my banjo on my knee`,
  },
  {
    id: 'pd-greensleeves-tab',
    title: 'Greensleeves (Tema)',
    artist: 'Tradicional inglesa (séc. XVI · Domínio público)',
    instrument: 'guitar',
    source: 'public-domain',
    format: 'guitar-tab',
    bpm: 80,
    updatedAt: PD_DATE,
    content: `e|-----0--3--5--3--1--0--------0--1--0--------|
B|--1--------------------3--1-----------1--0--|
G|--------------------------------------------|
D|--------------------------------------------|
A|--------------------------------------------|
E|--------------------------------------------|`,
  },
  {
    id: 'pd-ode-to-joy-tab',
    title: 'Ode to Joy (Tablatura)',
    artist: 'Ludwig van Beethoven (1824 · Domínio público)',
    instrument: 'guitar',
    source: 'public-domain',
    format: 'guitar-tab',
    bpm: 90,
    updatedAt: PD_DATE,
    content: `e|--0--0--1--3--3--1--0-----0--0-----0--0-----|
B|-----------------------3--------3--------3--|
G|--------------------------------------------|
D|--------------------------------------------|
A|--------------------------------------------|
E|--------------------------------------------|`,
  },
]
