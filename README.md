# Tocar

PWA **100% offline-first** em **React, TypeScript, Vite e Tailwind CSS** para ensinar **gaita diatônica de 10 furos em Dó (afinação Richter)** e **violão de nylon para destro (afinação padrão E-A-D-G-B-e)**, do zero ao avançado — **sem chat e sem IA**.

> **Status:** **Fases 1, 2, 3, 4 e 5 concluídas** e publicadas via HTTPS no GitHub Pages:  
> **`https://lawan1227.github.io/tocar/`**

---

## O que está incluído

### Fase 1 — Motor de Detecção de Áudio + PWA Base + Deploy HTTPS
- Captura bruta via Web Audio API (`echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`).
- Detecção monofônica com `pitchy` (MPM) de `E2 (~82 Hz)` até `C7 (~2093 Hz)`, filtro passa-alta, verificação sub-harmônica para bordões de violão de nylon, guarda temporal contra saltos de oitava e suavização mediana + EMA preservando bends.
- Mapa Richter completo da **gaita em Dó** (32 posições, 12 bends) com equivalência contextual `2↓ / 3↑` (`G4`), tablatura internacional (`+4`, `-4`, `-4'`), barra visual dos 10 furos e nome da nota (`C5 / Dó`).
- **Violão de nylon para destro:** diagramas SVG orientados para destro (`6ª E` → `1ª e`), conferência confiável **corda por corda** e modo **experimental** de acorde inteiro via chromagrama FFT com confiança e aviso claro de incerteza.
- Rigor manual **Fácil / Normal / Preciso** (iniciando em **Fácil**), calibração de ruído ambiente (2,5s RMS) e detecção rítmica de ataques (`onsets`).
- Fontes (`DM Sans Variable` e `JetBrains Mono Variable`), ícones e Service Worker 100% locais.

### Fase 2 — Afinador e Metrônomo
- **Afinador** com modos Cromático, Violão (corda por corda, áudio de referência sintetizado e marcação de cordas afinadas) e Gaita em Dó (afinação e bends).
- **Metrônomo** de baixa latência via Web Audio lookahead scheduler (`30–240 BPM`, compassos `2/4`, `3/4`, `4/4`, `6/8`, acentuação do 1º tempo, colcheias e **Tap Tempo**).

### Fase 3 — Teste de Nível e Trilha de Lições (0 → Avançado)
- **Teste de nível independente** por instrumento com opção direta **"Estou começando do zero"** ou avaliação prática no microfone.
- **8 lições de Gaita em Dó:** postura/respiração, notas limpas, escala de Dó maior, ritmo e equivalência `2↓ vs 3↑`, pentatônica/blues em Sol (2ª posição), bends de meio tom, bends de 1/1,5 tom + blow bend e improviso guiado sobre base **Blues 12 compassos em Sol** sintetizada offline.
- **8 lições de Violão Nylon (destro):** postura e cordas soltas, primeiros acordes (`Em`, `Am`, `E`), acordes fundamentais (`C`, `G`, `D`, `A`), trocas com pulso, **batida de MPB** e **batida de Sertanejo** (setas `↓ ↑` sincronizadas ao metrônomo + detecção rítmica no microfone), dedilhado `p-i-m-a` e pestana (`F`, `Bm`) + escala de Dó maior.
- Demonstração em áudio 100% offline em toda lição (palheta de gaita e corda de nylon) e **prova final exigindo ≥ 80%** para avançar.

### Fase 4 — Músicas e Prática
- Importação em texto simples suportando **cifras estilo Cifra Club** (acima da letra e inline), **tablaturas de gaita** (`+4 -4 +5` / `4 -4 5` / bends) e **tablaturas de violão em 6 linhas** (`e|---0---|`).
- **Modo Espera** (só avança ao acertar a nota/acorde esperado), modo contínuo por BPM, **velocidade ajustável** (`50%–115%`) e **Loop A–B**.
- Biblioteca inicial exclusivamente de **domínio público**: *Oh! Susanna*, *Ode to Joy*, *Amazing Grace*, *Greensleeves* e *Atirei o Pau no Gato*.

### Fase 5 — Progresso, Revisão Automática, Backup e Obsidian
- **Meta diária** configurável (`10–45 min/dia`), sequência (`streak`), lições concluídas e histórico completo em **IndexedDB (Dexie.js)**.
- **Fila determinística de revisão automática** priorizando os erros mais frequentes e recentes, com sessão prática no microfone que reduz o contador ao acertar.
- **Backup e restauração completa em JSON** (versionado e transacional) e exportação opcional do histórico em **Markdown com frontmatter YAML** (pronto para Obsidian).

---

## Comandos locais

```bash
npm install          # instala dependências
npm run dev          # servidor local de desenvolvimento
npm test             # executa testes automatizados (DSP, metrônomo, lições, parsers, backup/Obsidian)
npm run typecheck    # verificação estática TypeScript
npm run lint         # verificação Oxlint
npm run build        # gera build de produção em dist/
npm run preview      # testa o build de produção localmente
```

Para simular o subpath do GitHub Pages localmente:

```bash
VITE_BASE_PATH=/tocar/ npm run build
```

---

## Checklist Objetivo de Validação Real (Android + Computador)

### Fase 1 — Detector, Microfone e PWA Offline
- [ ] Abrir `https://lawan1227.github.io/tocar/` no Chrome do Android, tocar em **Instalar** e reabrir pelo ícone na tela inicial (`standalone`).
- [ ] Ativar o **Modo Avião**, fechar e reabrir o app: todas as abas, fontes e diagramas abrem normalmente.
- [ ] Em **Detector**, ativar o microfone, fazer silêncio e tocar em **Calibrar Ruído (2,5s)**. Confirmar ausência de notas fantasmas em silêncio.
- [ ] Gaita em Dó real: tocar `+1 (C4)` até `+10 (C7)`, testar equivalência `2↓ / 3↑` (`G4`), draw bends (`1, 2, 3, 4, 6`) e blow bends (`8, 9, 10`).
- [ ] Violão de nylon destro real: tocar a 6ª corda solta (`E2 ~ 82,4 Hz`) suavemente e confirmar que não salta para `E3`. Testar acordes `C`, `Em`, `G`, `Am` e `D` no modo **Acorde Corda por Corda** e observar o aviso de confiança/incerteza no modo **Experimental**.

### Fase 2 — Afinador e Metrônomo
- [ ] No **Afinador**, testar **Ouvir referência** no violão e na gaita (áudio sintetizado offline) e afinar as 6 cordas soltas até marcar o check verde.
- [ ] No **Metrônomo**, testar `2/4`, `3/4`, `4/4` e `6/8`, acentuação do 1º tempo, colcheias e **Tap Tempo** no pulso real.

### Fase 3 — Teste de Nível e Lições
- [ ] Testar **"Estou começando do zero"** e a **Avaliação prática** (independente em Gaita e Violão).
- [ ] Abrir a **Lição 1** de cada instrumento, tocar **Ouvir demonstração**, fazer a **Prática Guiada** e testar a regra de **≥ 80%** na Prova Final (verificar que `< 80%` não desbloqueia a próxima).
- [ ] No violão, abrir as lições **Batida de MPB** e **Batida de Sertanejo**, iniciar o guia visual `↓ ↑` e bater no ritmo para validar feedback *No tempo / Adiantado / Atrasado*.
- [ ] Na gaita, abrir a lição **8 (Improviso Blues em Sol)**, soltar a base offline e tocar notas da escala blues.

### Fase 4 — Músicas e Importador
- [ ] Praticar *Oh! Susanna* (gaita), *Atirei o Pau no Gato* (cifra) e *Greensleeves* (tab 6 linhas) em **Modo Espera**.
- [ ] Reduzir velocidade para `75%`, marcar **Loop A–B** e confirmar retorno automático ao ponto A.
- [ ] Importar uma cifra própria estilo Cifra Club e uma tablatura de gaita sem sinal `+` (`4 -4 5`) e confirmar salvamento após recarregar o app.

### Fase 5 — Progresso, Revisão, Backup e Obsidian
- [ ] Verificar atualização da **Meta Diária** e do **Histórico** após concluir lições/músicas.
- [ ] Abrir **Iniciar revisão** com erros registrados e validar redução da contagem ao acertar.
- [ ] Baixar o **Backup JSON**, testar **Restaurar JSON** e baixar/copiar o **Markdown Obsidian** verificando o frontmatter YAML e as tabelas.
