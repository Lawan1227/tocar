# Tocar

PWA **100% offline-first** em **React, TypeScript, Vite e Tailwind CSS** para estudar **gaita diatônica de 10 furos em Dó (afinação Richter)** e **violão de nylon para destro (afinação padrão E-A-D-G-B-e)**, do zero ao avançado — **sem chat e sem IA**.

> **Status atual:** **Fase 1 concluída** (Motor de detecção de áudio + PWA base + workflow HTTPS para GitHub Pages).  
> As próximas fases (Afinador/Metrônomo, Trilha de Lições, Músicas e Progresso/Backup JSON/Obsidian) só começam após a validação real desta fase.

---

## Arquitetura da Fase 1

- **Captura de áudio bruta (`Web Audio API`):** `echoCancellation: false`, `noiseSuppression: false` e `autoGainControl: false` em `src/audio/microphone.ts`.
- **Detecção de pitch monofônico (`src/audio/pitchDetector.ts`):** `pitchy` (McLeod Pitch Method) ajustado de `E2 (~82 Hz)` até `C7 (~2093 Hz)`, com filtro passa-alta, verificação sub-harmônica para evitar que o 2º harmônico do bordão `E2` seja lido uma oitava acima, guarda temporal contra saltos de oitava e suavização mediana + EMA que preserva bends progressivos.
- **Mapa completo da gaita em Dó (`src/music/harmonica.ts`):** 32 posições (sopradas, aspiradas, draw bends nos furos `1, 2, 3, 4, 6` e blow bends nos furos `8, 9, 10`) e tratamento contextual da equivalência `2↓ / 3↑` (`G4`).
- **Violão de nylon para destro (`src/music/guitar.ts`, `src/music/chords.ts`):** diagramas orientados para destro (`6ª E` à esquerda → `1ª e` à direita), conferência confiável **corda por corda** (`src/audio/arpeggioChecker.ts`) e reconhecimento de acorde inteiro apenas como **modo experimental** via chromagrama FFT (`src/audio/chordDetector.ts`), com nível de confiança e aviso claro quando houver incerteza.
- **Rigor manual:** **Fácil** (`±35 cents · ±160 ms`, padrão para iniciantes), **Normal** (`±20 cents · ±100 ms`) e **Preciso** (`±10 cents · ±60 ms`).
- **Detecção rítmica (onsets):** fluxo espectral retificado + incremento log-RMS com limiar adaptativo (`src/audio/onsetDetector.ts`).
- **Calibração de ruído ambiente:** medição rápida de 2,5s (mediana/p90 RMS) que ajusta o noise gate automaticamente (`src/audio/noiseCalibration.ts`).
- **Persistência local (`src/db/tocarDb.ts`):** IndexedDB via **Dexie.js** já estruturado para as Fases 2–5.
- **100% offline:** fontes (`DM Sans Variable` e `JetBrains Mono Variable`) empacotadas localmente via `@fontsource-variable/*`, ícones locais, Service Worker e manifesto via `vite-plugin-pwa`.

---

## Comandos locais

```bash
npm install          # instala dependências
npm run dev          # servidor local de desenvolvimento
npm test             # executa testes sintéticos (pitch, bends, harmônicos, ruído, onsets, acordes)
npm run typecheck    # verificação estática TypeScript
npm run build        # gera build de produção em dist/
npm run preview      # testa o build de produção localmente
```

Para simular o subpath do GitHub Pages localmente:

```bash
VITE_BASE_PATH=/tocar/ npm run build
```

---

## Deploy HTTPS no GitHub Pages

O workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) roda automaticamente em todo push para `main`:

1. Executa `npm ci`, `npm test` e `npm run typecheck`.
2. Gera o build com `VITE_BASE_PATH=/<nome-do-repositorio>/`.
3. Publica `dist/` no GitHub Pages (HTTPS obrigatório para o microfone no Android).

Para ativar após criar o repositório no GitHub:
1. Vá em **Settings → Pages**.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.
3. Acesse a URL HTTPS publicada pelo workflow no computador e no Chrome do Android.

---

## Checklist Objetivo de Validação Real — Fase 1 (Celular Android + Computador)

### 1. Instalação PWA e funcionamento offline
- [ ] Abrir a URL **HTTPS** no Chrome do Android e confirmar que o botão **Instalar** (ou *Adicionar à tela inicial*) aparece.
- [ ] Instalar o **Tocar**, abrir pelo ícone da tela inicial e confirmar tela cheia (`standalone`) sem barra de endereço.
- [ ] Ativar o **Modo Avião** no celular, fechar e reabrir o app: interface, fontes e diagramas carregam normalmente e o cabeçalho indica *Modo offline ativo*.
- [ ] Alternar tema **Escuro ↔ Claro**, mudar o rigor (**Fácil / Normal / Preciso**) e recarregar o app: preferências permanecem salvas (IndexedDB).

### 2. Microfone e calibração de ruído ambiente
- [ ] Tocar em **Ativar Microfone** e conceder permissão no Android e no computador.
- [ ] Manter silêncio por 2,5s e tocar em **Calibrar Ruído (2,5s)**: barra chega a `100%`, mostra classificação (*Silencioso / Moderado / Ruidoso*) e posiciona a marca âmbar do gate acima do ruído de fundo.
- [ ] Confirmar que, em silêncio após calibrar, nenhuma nota fantasma fica disparando na tela.
- [ ] Validar visibilidade a distância (celular apoiado a ~1 m): nota (`C4 / Dó`), furo, seta e agulha de cents são fáceis de ler.

### 3. Gaita diatônica de 10 furos em Dó (Richter)
- [ ] Soprar notas limpas de `+1` (`C4`) até `+10` (`C7`): confirmar que `C7 (~2093 Hz)` aparece sem travar nem cair uma oitava abaixo.
- [ ] Puxar notas limpas de `-1` (`D4`) até `-10` (`A6`) e conferir que a **barra visual dos 10 furos**, a **seta (`↑ / ↓`)**, a **tablatura (`+4` / `-4`)** e o **nome da nota (`C5 / Dó`)** batem com o que você tocou.
- [ ] Testar a equivalência de **`G4 / Sol`**:
  - Sem alvo fixo: app exibe indicação de equivalência **`2↓ / 3↑`**.
  - Selecionando alvo **`-2`**: reconhece como **`-2`**.
  - Selecionando alvo **`+3`**: reconhece como **`+3`**.
- [ ] Testar draw bends reais nos furos **1, 2, 3, 4 e 6** (`-1'`, `-2'`, `-2''`, `-3'`, `-3''`, `-3'''`, `-4'`, `-6'`): confirmar leitura suave sem saltos bruscos de oitava.
- [ ] Testar blow bends reais nos furos **8, 9 e 10** (`+8'`, `+9'`, `+10'`, `+10''`).
- [ ] Testar erro proposital: selecionar alvo **`+4`** e puxar **`-4`** — feedback determinístico deve indicar **Errado** e orientar a **SOPRAR (↑)**.

### 4. Violão de nylon para destro (E-A-D-G-B-e)
- [ ] Tocar suavemente a **6ª corda solta (`E2 ~ 82,4 Hz`)** e segurar: confirmar que **não** salta para `E3 (~164,8 Hz)`.
- [ ] Tocar as 6 cordas soltas em sequência (`6ª E2`, `5ª A2`, `4ª D3`, `3ª G3`, `2ª B3`, `1ª e4`) e conferir precisão em cents nos três modos (**Fácil / Normal / Preciso**).
- [ ] Abrir **Acorde Corda por Corda**: conferir que o diagrama SVG está orientado para **destro** (`6ª E` à esquerda → `1ª e` à direita).
- [ ] Testar acordes **`C`** (deve pular a 6ª corda abafada `×`), **`Em`**, **`G`**, **`Am`** e **`D`** corda por corda até confirmar *Acorde confirmado!*.
- [ ] Abrir **Acorde Inteiro (Experimental)**: confirmar que o aviso âmbar de modo experimental aparece, testar acordes cheios e ruído/nota isolada para verificar que a confiança cai e o aviso de incerteza aparece.
- [ ] Dar 4 a 6 batidas ou dedilhados regulares no violão: conferir se o contador **Ataques** incrementa uma vez por batida (sem disparo duplo) e estima o **BPM** aproximado.
