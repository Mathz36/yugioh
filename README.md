# 🎴 Yu-Gi-Oh! Duelist Kingdom Engine (Retro Simulator)

[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue.svg?logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61dafb.svg?logo=react)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-r186%20(WebGPU%20%2F%20WebGL2)-black.svg?logo=three.js)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF.svg?logo=vite)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-2.1%20(259%20passed)-729B1B.svg?logo=vitest)](https://vitest.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC.svg?logo=tailwind-css)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-3ECF8E.svg?logo=supabase)](https://supabase.com/)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)

Simulador tático completo de duelos retrô inspirado no arco clássico do **Reino dos Duelistas (*Yu-Gi-Oh! Duelist Kingdom*)** e no aclamado jogo **Yu-Gi-Oh! Forbidden Memories (PS1)**. Desenvolvido com arquitetura modular de alta performance em **TypeScript**, **React 18**, renderização 3D em tempo real com **Three.js (WebGPU / WebGL2)**, **Supabase (PostgreSQL + Auth + Storage + RLS)**, áudio adaptativo com **Howler.js** e suíte contínua de testes unitários com **Vitest** (**259/259 testes aprovados** no padrão AAA).

---

## 📑 Tabela de Conteúdos
1. [Visão Geral do Sistema](#-visão-geral-do-sistema)
2. [Arquitetura Geral do Jogo](#-arquitetura-geral-do-jogo)
   - [Diagrama de Arquitetura em Camadas](#diagrama-de-arquitetura-em-camadas)
   - [O Palácio da Memória (Memory Palace Hexagonal)](#o-palácio-da-memória-memory-palace-hexagonal)
   - [Fluxo da Máquina de Estados de Duelo](#fluxo-da-máquina-de-estados-de-duelo)
   - [Janela de Prioridade e Observer de Armadilhas](#janela-de-prioridade-e-observer-de-armadilhas)
3. [Motor Gráfico 3D (Three.js + WebGPU)](#-motor-gráfico-3d-threejs--webgpu)
   - [Pipeline Híbrido WebGPU / WebGL2](#pipeline-híbrido-webgpu--webgl2)
   - [Arena 3D Imersiva & Mãos em Linha Reta](#arena-3d-imersiva--mãos-em-linha-reta)
   - [Inspetor de Cartas 3D com Gyro-Tilt](#inspetor-de-cartas-3d-com-gyro-tilt)
   - [Gerador Procedural de Texturas e Verso em Canvas](#gerador-procedural-de-texturas-e-verso-em-canvas)
4. [Design System & HUD Tático (Dark Stone & Aged Gold)](#-design-system--hud-tático-dark-stone--aged-gold)
5. [Conceitos de Engenharia de Software Implementados](#-conceitos-de-engenharia-de-software-implementados)
   - [Design Patterns (Padrões de Projeto)](#design-patterns-padrões-de-projeto)
   - [Princípios SOLID](#princípios-solid)
   - [Algoritmos e Estruturas de Dados](#algoritmos-e-estruturas-de-dados)
   - [Segurança e Resiliência (Security by Design)](#segurança-e-resiliência-security-by-design)
   - [Engenharia de Áudio com Howler.js](#engenharia-de-áudio-com-howlerjs)
6. [Estrutura de Pastas e Módulos](#-estrutura-de-pastas-e-módulos)
7. [Modelagem de Dados e Banco de Dados (Supabase)](#-modelagem-de-dados-e-banco-de-dados-supabase)
8. [Catálogo da Onda 1 e Starter Decks](#-catálogo-da-onda-1-e-starter-decks)
9. [Como Executar o Projeto](#-como-executar-o-projeto)
10. [Suíte de Testes Automatizados (259/259 Aprovados)](#-suíte-de-testes-automatizados-259259-aprovados)

---

## 🌟 Visão Geral do Sistema

O projeto recria com fidelidade a estética e as regras clássicas de Yu-Gi-Oh!, combinando tecnologia moderna de navegação web com a nostalgia dos anos 2000:
- **Arena de Duelo 3D Exclusiva (`DuelArena3D`):** Renderização tridimensional completa a 60 FPS com malhas persistentes (*diff-based*), campo 5x4, cartas com malhas volumétricas (`BoxGeometry`), física de investida (*Lunge* 3D com *wind-up* e *hit-stop*), ondas de choque de colisão, explosões multi-camadas com estilhaços 3D, revelação *Flip* em 180°, VFX dedicados para magias/armadilhas lendárias (*Raigeki*, *Dark Hole*, *Mirror Force*, *Waboku*) e *camera shake* 3D nativo.
- **Hardware Acceleration Guard (`App.tsx`) & Responsividade Mobile Horizontal:** Diagnóstico preliminar de aceleração gráfica por hardware (WebGPU / WebGL2 nativa) com bloqueio gracioso, além de layout proporcional em porcentagem (`responsiveLayout.ts`) e guarda de orientação paisagem (`OrientationGuard.tsx`) para dispositivos móveis.
- **HUD Tático Estilo Master Duel:** Placas angulares de LP nos cantos com avatar e apelidos de duelista, painel lateral recolhível de inspeção com arte 3D e lore integral, controle de turno e fases à direita, notificações temáticas unificadas (`effectNotifications.ts`) para todas as 16 Magias/Armadilhas sem vazar cartas ocultas do Bot, e pílulas de ATK/DEF sob hover tático.
- **Design System Sóbrio (*Dark Stone & Aged Gold*) & 100% Ícones SVG:** Erradicação completa de emojis e colchetes de texto cru em favor de uma biblioteca de ícones vetoriais inline (`HudIcons.tsx`) e paleta temática de ferro, pedra escura e ouro envelhecido.
- **IA de Duelo PvE (`DuelBot`):** Ritmo passo a passo com atraso de 2 segundos por ação (`BOT_ACTION_DELAY_MS = 2000`), invocação normal/tributo, leitura de campo para ativação de magias (*Pote da Ganância*, *Buraco Negro*, *Raigeki*, *Fissura*) e reação defensiva seletiva com armadilhas (*Buraco Armadilha*, *Força Espelho*, *Waboku*, *Reforços*, *Muralhas do Castelo*).
- **Perfil de Duelista, Nicknames Únicos & Ícones de Invocador:** Sistema de perfil persistido no Supabase (`ProfileModal.tsx`, `SummonerAvatar.tsx`) com nicknames únicos globais (*case-insensitive*) e 7 ícones iniciais em *pixel art* 32x32 sincronizados via Supabase Storage.
- **Autenticação Segura & Recuperação de Senha (10 min):** Autenticação via Supabase Auth (bcrypt + RLS) com fluxo de recuperação de senha (`PasswordRecoveryModal.tsx`, `passwordRecovery.ts`) protegido por expiração estrita de 10 minutos (`600s`), anti-Open Redirect e resposta neutra anti-enumeração.
- **Construtor Visual de Decks (`DeckBuilder`):** Catálogo compilado com mais de 220 cartas homologadas da Onda 1, filtros por tipo/nível, limite oficial de 3 cópias por carta, 3 decks por duelista e persistência híbrida (Supabase + `localStorage`).
- **Áudio Adaptativo Clássico & Deploy Vercel:** Trilhas sonoras originais de *Yu-Gi-Oh! Forbidden Memories* com alternância contínua, sonoplastia em camadas (`soundFX.ts`), telemetria com `@vercel/analytics/react`, proxy reverso de imagens (`/api/card-image/*`) e cron de *Keep-Alive* para manter o banco Supabase Free Tier sempre ativo.

---

## 🏛️ Arquitetura Geral do Jogo

O sistema segue os princípios da **Arquitetura Limpa / Hexagonal (Ports & Adapters)**, mantendo o domínio de regras (`src/duel/`) completamente isolado da apresentação React/Three.js e dos mecanismos de banco de dados.

### Diagrama de Arquitetura em Camadas

```mermaid
graph TD
    subgraph UI ["Camada de Apresentação (React 18 + Three.js 3D + Tailwind)"]
        A1["GameMenu<br/>Menu Principal com VideoTexture 3D"]
        A2["DeckBuilder<br/>Construtor de Decks + 3D Showcase"]
        A3["Playmat<br/>HUD Master Duel & Orquestrador"]
        A4["DuelArena3D<br/>Câmera Isométrica, Zonas & Meshes 3D"]
        A5["Card3DShowcase<br/>Inspetor 3D com Gyro-Tilt"]
        A6["WebGPUBackdrop<br/>Background 3D Acelerado"]
    end

    subgraph AudioEngine ["Motor de Áudio (Howler.js)"]
        S1["SoundtrackManager<br/>Playlist Sequencial Forbidden Memories"]
        S2["SoundFX<br/>Impactos, Magias & Destruição"]
    end

    subgraph CoreEngine ["Motor Central de Duelo (Domain / Pure TypeScript)"]
        B1["DuelMatchSession<br/>Máquina de Estados e Turnos"]
        B2["DuelRuleEngine<br/>Matemática de Combate & Tributos"]
        B3["DuelBot<br/>IA Decisória PvE"]
        B4["Action Handlers<br/>Efeitos Declarativos de Cartas"]
        B5["DeckService<br/>Regras de Construção de Decks"]
    end

    subgraph DataAccess ["Camada de Dados e Persistência"]
        C1["Supabase Client<br/>PostgREST & RLS"]
        C2["LocalStorage Fallback<br/>Armazenamento Local"]
        C3["Static JSON Catalog<br/>Onda 1 (220+ cartas)"]
    end

    UI --> CoreEngine
    UI --> AudioEngine
    CoreEngine --> DataAccess
    UI --> DataAccess
```

---

### O Palácio da Memória (Memory Palace Hexagonal)

A governança do projeto é estruturada segundo o **Memory Palace** (`docs/memory-palace/PALACE.md`), com câmaras de responsabilidade estrita para cada agente e desenvolvedor:

```mermaid
graph LR
    C0["Câmara 0: O Portão Blindado<br/>(cybersecurity)"] --> C1["Câmara 1: A Sala Tática<br/>(planner)"]
    C1 --> C2["Câmara 2: A Casa de Máquinas<br/>(engineer-backend)"]
    C1 --> C3["Câmara 3: O Ateliê Visual<br/>(engineer-frontend)"]
    C2 --> C4["Câmara 4: O Estande de Provas<br/>(tester)"]
    C3 --> C5["Câmara 5: A Arena de Simulação<br/>(gamer)"]
```

- **Câmara 0 (`cybersecurity`):** Row Level Security (RLS) no Supabase, sanitização de catálogos, auditoria OWASP Top 10 e expurgo de segredos do histórico do Git.
- **Câmara 1 (`planner`):** Arquitetura geral, decomposição de épicos, alinhamento técnico e prompts orquestradores.
- **Câmara 2 (`engineer-backend`):** Domínio de combate puro (`DuelMatchSession`, `DuelRuleEngine`, `action-handlers.ts`, `DeckService`).
- **Câmara 3 (`engineer-frontend`):** Interface gamer sóbria (*Dark Stone & Aged Gold*), HUD ergonômico e componentes React.
- **Câmara 4 (`tester`):** Cultura AAA (*Arrange, Act, Assert*) com política estrita de zero regressão em 259 testes automatizados.
- **Câmara 5 (`gamer`):** Arena 3D Three.js/WebGPU, cálculos de lunge, animações de câmera, loop de áudio Howler.js e IA de duelo.

---

### Fluxo da Máquina de Estados de Duelo

O turno segue rigorosamente o fluxograma oficial de Yu-Gi-Oh!, controlado por `DuelMatchSession`:

```mermaid
stateDiagram-v2
    [*] --> DRAW: Início do Turno
    DRAW --> STANDBY: Compra Automática
    STANDBY --> MAIN1: Liberação de Ações
    
    state MAIN1 {
        [*] --> Idle
        Idle --> SummonNormal: Invocação Normal / Baixar
        Idle --> SummonTribute: Sacrificar 1 ou 2 Monstros
        Idle --> ActivateSpell: Ativar Magia da Mão ou Campo
        Idle --> SetSpellTrap: Baixar Magia / Armadilha
        Idle --> ChangePosition: Alternar ATK ↔ DEF
    }
    
    MAIN1 --> BATTLE: Declarar Batalha
    
    state BATTLE {
        [*] --> DeclareAttack: Selecionar Atacante
        DeclareAttack --> PriorityCheck: Oponente tem Resposta?
        PriorityCheck --> MirrorForceReaction: Força Espelho?
        PriorityCheck --> BattleCalculation: Sem Reação
        BattleCalculation --> FlipEffectResolve: Alvo era Face-Down?
        FlipEffectResolve --> DamageApply: Aplicar Dano / Destruição
        DamageApply --> KuribohCheck: Kuriboh na Mão?
    }
    
    BATTLE --> MAIN2: Ajustes Finais e Invocação
    MAIN2 --> END: Encerrar Turno
    END --> DRAW: Passar para o Próximo Jogador
```

---

### Janela de Prioridade e Observer de Armadilhas

O simulador implementa **Janelas de Prioridade Reativas (*Priority Windows*)**, pausando o fluxo assíncrono para dar direito de resposta tática ao duelista:

```mermaid
sequenceDiagram
    autonumber
    actor Player as Jogador Humano
    participant Playmat as Playmat (Tactical HUD)
    participant Session as DuelMatchSession
    actor Bot as DuelBot (IA)

    Note over Bot, Playmat: Turno do Oponente (MAIN 1)
    Bot->>Session: normalSummon(Monstro ATK >= 1000)
    Session-->>Playmat: Invocação Realizada
    Playmat->>Session: canActivateTrapHole(p1.id)
    Session-->>Playmat: { canActivate: true, trapZoneIndex: 2 }
    Note over Playmat: Pausa o turno da IA e abre o prompt de reação
    Playmat->>Player: Exibe Prompt: "[ATIVAR BURACO ARMADILHA?]"
    alt Jogador Escolhe [ATIVAR]
        Player->>Playmat: Confirma Ativação
        Playmat->>Session: activateTrapHole(p1.id, 2, summonedZone)
        Session->>Session: Destrói Monstro Invocado e Envia ao Cemitério
        Playmat->>Playmat: Action Banner + Som de Destruição
    else Jogador Escolhe [GUARDAR / PASSAR]
        Player->>Playmat: Declina Reação
        Playmat-->>Bot: Retoma fluxo normal da IA
    end
```

---

## 🎮 Motor Gráfico 3D (Three.js + WebGPU)

O projeto opera exclusivamente com **renderização 3D em tempo real** através dos módulos localizados em `client/src/components/duel3d/`:

### Pipeline Híbrido WebGPU / WebGL2
- **`webgpuCore.ts`:** Provedor assíncrono do renderer. Investiga o adaptador de hardware do navegador via `navigator.gpu.requestAdapter()`. Caso a WebGPU esteja disponível, instancia `WebGPURenderer` do `three/webgpu`; caso contrário, executa *fallback* transparente e imediato para o `WebGLRenderer` (WebGL2 nativo).
- **Hardware Guard:** `App.tsx` valida previamente o suporte de hardware e exibe tela de instrução passo a passo caso a aceleração 3D esteja desativada no navegador.

### Arena 3D Imersiva, VFX 60 FPS & Mãos em Linha Reta
- **`DuelArena3D.tsx`:** Campo de batalha 3D em tela cheia (`100dvh`, `safe-area` e FOV calibrado de `4:3` até `21:9`) com câmera isométrica inclinada (`x=0, y=16.2, z=9.8`) e malhas persistentes *diff-based*.
- **Animações Puras e VFX 3D:** Avaliadores determinísticos (`computeAttackLungeState`, `computeCollisionHitState`, `computeFlipRevealState`, `computeSlamDropState`), explosões multi-camadas com estilhaços 3D, *camera shake* nativo, raios para *Raigeki*, vórtice para *Dark Hole*, onda reflexiva para *Mirror Force* e anéis protetores para *Waboku*.
- **Mão em Linha Reta (*Zero Fan*):** As cartas da mão do jogador são distribuídas horizontalmente em linha reta abaixo da mesa (`Y = 0.55, Z = 7.15, RotZ = 0`), garantindo visibilidade desobstruída do playmat.
- **Pílulas de Atributos sob Hover:** Os badges com `[Nome]` e `[ATK] / [DEF]` dos monstros no campo permanecem ocultos em repouso e surgem suavemente apenas sob a passagem do cursor ou durante seleção de alvos (`selectableTargetUids`).
- **Responsividade Mobile Horizontal:** Módulo `responsiveLayout.ts` e `OrientationGuard.tsx` garantindo enquadramento proporcional em porcentagem e aviso de orientação paisagem em telas móveis.

### Inspetor de Cartas 3D com Gyro-Tilt
- **`Card3DShowcase.tsx`:** Inspetor holográfico lateral. A carta inspecionada é renderizada como um mesh tridimensional que reage organicamente ao movimento do cursor do mouse com inclinação giroscópica (*gyro-tilt*), iluminação dourada e reflexão unlit com `MeshBasicMaterial` para cores autênticas e zero ofuscamento (*glare*).
- **Modo Verso 3D (`isBack={true}`):** Quando nenhuma carta está selecionada ou inspeciona-se uma carta oculta do oponente, o componente renderiza o verso canônico tridimensional em vez de tags 2D quebradas.

### Gerador Procedural de Texturas e Verso em Canvas
- **`cardTextureGenerator.ts`:** Motor procedural em Canvas 2D que renderiza síncronamente molduras clássicas (Monstro Normal, Efeito, Magia, Armadilha) e o verso oficial de Yu-Gi-Oh! (`drawProceduralCardBack`), incluindo bordas marrom-avermelhadas, câmara escura, vórtice cósmico âmbar e selo holográfico dourado no canto inferior, sem dependência de requisições de rede externas.

---

## 🎨 Design System & HUD Tático (Dark Stone & Aged Gold)

Toda a interface da aplicação foi rigorosamente unificada sob a estética **Dark Stone & Aged Gold** (inspirada em *Yu-Gi-Oh! Master Duel* e no Egito Antigo):

- **Paleta de Cores Soberba:**
  - Fundo & Painéis: Preto Obsidiana `#0c0a09`, Pedra Escura `#141210`, `#1c1917`.
  - Bordas e Acentos: Ouro Envelhecido `#78350f`, `#b45309`, Âmbar Místico `#f59e0b`, `#fbbf24`.
  - Textos: Pergaminho / Pedra Clara `#e7e5e4`, `#d6d3d1`.
- **Biblioteca de Ícones SVG Nativos (`HudIcons.tsx`):**
  - Substituição integral de emojis, símbolos Unicode e botões de texto em colchetes por ícones vetoriais SVG inline de alta fidelidade estilizados em ouro envelhecido e pedra escura (`MillenniumEyeIcon`, `SwordsIcon`, `DeckCardsIcon`, `SettingsIcon`, `SurrenderIcon`, `KeyIcon`, `MailIcon`, `EyeIcon`, entre outros).
- **Interface Limpa & Notificações Unificadas:**
  - Remoção de todos os badges de depuração gráfica visíveis ao usuário final e adoção do helper `effectNotifications.ts` para exibir banners temáticos consistentes em todas as 16 Magias e Armadilhas, preservando o sigilo de cartas ocultas do Bot.

---

## 🧠 Conceitos de Engenharia de Software Implementados

### Design Patterns (Padrões de Projeto)

#### 1. Strategy Pattern & Command Pattern (`action-handlers.ts`)
Efeitos de cartas são despachados dinamicamente através de manipuladores declarativos unificados sob a assinatura `ActionExecutionContext`:
```typescript
export interface ActionExecutionContext {
  cardInstance: CardInstance;
  player: PlayerDuelState;
  opponent: PlayerDuelState;
  targetUids?: string[];
  randomIntFn?: (maxExclusive: number) => number;
  logFn?: (message: string) => void;
  session?: any;
}
```
Manipuladores implementados:
- `BOOST_ATK`: Avaliação dinâmica contextual (Buster Blader ganhando +500 ATK por Dragão no campo/cemitério do oponente).
- `DESTROY_MONSTER`: Destruição direcionada (Man-Eater Bug).
- `RETURN_TO_HAND`: Devolução seletiva de até 2 monstros (Penguin Soldier).
- `WABOKU_SHIELD`: Proteção integral contra dano e destruição de batalha no turno.
- `TRIGGER_MIRROR_FORCE`: Destruição em massa de todos os monstros em posição de ataque do oponente.
- `COIN_TOSS_CLEAR`: Roleta 50/50 com autodestruição e burn damage (*Time Wizard*).
- `GAIN_LP` & `INFLICT_DAMAGE`: Magias de cura (*Dian Keto*) e dano direto (*Hinotama, Ookazi*).
- `DESTROY_SPELL_TRAP`: Destruição de cartas na zona de Magia/Armadilha (*De-Spell*).

#### 2. Observer Pattern / Priority Prompts (`Playmat.tsx`)
A mesa escuta eventos do motor de duelo e suspende a execução assíncrona para permitir reações voluntárias do jogador (Buraco Armadilha na invocação, Força Espelho no ataque, Waboku livre no turno adversário).

#### 3. State Pattern (`duel-match-session.ts`)
Transição estrita de fases (`DRAW` $\rightarrow$ `STANDBY` $\rightarrow$ `MAIN 1` $\rightarrow$ `BATTLE` $\rightarrow$ `MAIN 2` $\rightarrow$ `END`) garantindo que ataques só ocorram na fase de batalha e tributos na fase principal.

#### 4. Repository & Service Pattern (`deck-service.ts` e `deckStorage.ts`)
Desacoplamento completo entre a regra de montagem de decks e a persistência (Supabase com fallback transparente para localStorage).

---

### Princípios SOLID

| Princípio | Aplicação no Projeto |
| :--- | :--- |
| **S - Single Responsibility** | Separação estrita entre o cálculo matemático de batalha (`DuelRuleEngine`), o ciclo de vida da sessão (`DuelMatchSession`), a IA de decisão (`DuelBot`), os manipuladores de efeitos (`action-handlers.ts`), o pipeline 3D (`DuelArena3D`, `webgpuCore`) e a persistência (`DeckService`). |
| **O - Open/Closed** | Novas cartas são incorporadas via definições JSON declarativas (`effectDefinition`), sem necessidade de modificar os motores de combate existentes. |
| **L - Liskov Substitution** | Todos os `ActionHandler` respeitam contratos uniformes de entrada e saída. |
| **I - Interface Segregation** | Contratos enxutos e estritos (`CardData`, `CardInstance`, `PlayerDuelState`, `BattleResult`, `DeckModel`), evitando acoplamento excessivo. |
| **D - Dependency Inversion** | O `DeckService` aceita interfaces abstratas de persistência (`StorageLike`) e clientes injetáveis do Supabase. |

---

### Algoritmos e Estruturas de Dados

1. **Embaralhamento Criptográfico Fisher-Yates:** Utiliza `crypto.getRandomValues()` para geração de números pseudoaleatórios criptograficamente seguros em 3 passadas de lavagem/corte (*riffle shuffle*).
2. **Vetores Cartesianos de Lunge 3D:** Interpolação linear (*lerp*) e vetores direcionais $(\Delta x, \Delta z)$ para animar a investida física do monstro atacante em direção ao alvo na arena 3D.
3. **Raycasting e Hitbox Tridimensional:** Interseção precisa de ponteiro com malhas 3D para seleção de zonas e cartas, protegido contra *stale closures* e *flicker*.

---

### Segurança e Resiliência (Security by Design)

- **Higienização Completa do Git:** O histórico do repositório foi purgado e higienizado com `git filter-branch` e coleta de lixo agressiva, eliminando quaisquer dados ou chaves sensíveis antigas.
- **Blindagem do `.gitignore`:** Proteção abrangente cobrindo `.env`, `.env.*` (preservando apenas o `.env.example`), `.mcp.json*`, certificados (`*.pem`, `*.cert`) e chaves privadas (`*.key`).
- **Row Level Security (RLS) no PostgreSQL:** Tabelas `profiles`, `decks`, `deck_cards` e `user_cards` protegidas no nível de linha no Supabase (`auth.uid() = user_id` / `id`), além de leitura pública controlada em `summoner_icons`.
- **Recuperação de Senha Segura (Expiração em 10 Minutos):** Módulo `passwordRecovery.ts` com `redirectTo` estrito *same-origin* (`/reset-password`, anti-Open Redirect), resposta neutra anti-enumeração, cooldown de 60s, suporte a fluxos *implicit*, PKCE `code` e `token_hash`, validação estrita de 600s sobre `recovery_sent_at` (*fail-closed*) e revogação imediata da sessão via `signOut()` ao expirar ou concluir.
- **Perfis e Nicknames Únicos:** Validação anti-XSS e persistência via RPCs seguras (`is_nickname_available` e `upsert_my_profile`) com índice único *case-insensitive* (`uq_profiles_nickname_lower`).
- **Keep-Alive Automatizado (Supabase Free Tier):** Serviço `supabase-keep-alive.ts` com consulta leve somente leitura priorizando a chave de menor privilégio (`anon`/`publishable`), validação estrita de URL HTTPS e autenticação *timing-safe* via `CRON_SECRET` na Vercel Serverless Function e no workflow do GitHub Actions.
- **Validação de Entrada:** Tratamento defensivo de payloads e IDs em todos os serviços, além de clonagem isolada de `CardData` e `tempAtkBoost`/`tempDefBoost` temporários por turno no motor de duelo.

---

### Engenharia de Áudio com Howler.js

O [`SoundtrackManager.ts`](client/src/utils/SoundtrackManager.ts) gerencia o ecossistema sonoro do simulador:
1. **Menu Principal:** Tema clássico em loop contínuo.
2. **Fila Sequencial da Partida:** Rotação contínua e fluida entre *Egypt in Ruins* e *Password* ao disparar o evento `onend`, eliminando lacunas de silêncio ou sobreposições.
3. **Cortes de Estado Idempotentes:** Interrupção imediata da música de duelo na ocorrência de vitória (*You Win*) ou derrota (*You Lose*).

---

## 📂 Estrutura de Pastas e Módulos

```text
.
├── .github/workflows/
│   └── supabase-keep-alive.yml           # Cron redundante para manter o Supabase ativo
├── api/
│   └── supabase-keep-alive.ts            # Endpoint Vercel Serverless para Keep-Alive
├── assets/
│   └── summoner-icons/                   # Ícones de invocador em pixel art 32x32 + manifest
├── client/                               # Aplicação Frontend (React 18 + Three.js 3D + Vite)
│   ├── public/                           # Assets estáticos servidos pelo Vite
│   │   ├── audio/                        # Trilhas clássicas de Forbidden Memories (MP3)
│   │   ├── icons/summoner/               # Ícones de invocador servidos estaticamente
│   │   ├── video/                        # Background cinematográfico do menu (banner.mp4)
│   │   └── card-back.jpg                 # Verso oficial de Yu-Gi-Oh!
│   ├── src/
│   │   ├── components/                   # Componentes React de UI / Apresentação
│   │   │   ├── duel3d/                   # Módulos do Ecossistema 3D (Three.js / WebGPU)
│   │   │   │   ├── DuelArena3D.tsx       # Arena 3D isométrica Master Duel com VFX 60 FPS
│   │   │   │   ├── Card3DShowcase.tsx    # Inspetor holográfico 3D com gyro-tilt
│   │   │   │   ├── WebGPUBackdrop.tsx    # Background 3D acelerado com VideoTexture
│   │   │   │   ├── webgpuCore.ts         # Provedor híbrido WebGPU / WebGL2 e Hardware Guard
│   │   │   │   └── cardTextureGenerator.ts # Gerador procedural em canvas de molduras e verso
│   │   │   ├── icons/
│   │   │   │   └── HudIcons.tsx          # Biblioteca de ícones vetoriais SVG nativos
│   │   │   ├── Playmat.tsx               # Orquestrador do Duelo & HUD Tático Master Duel
│   │   │   ├── DeckBuilder.tsx           # Construtor Visual de Decks da Onda 1
│   │   │   ├── GameMenu.tsx              # Menu Principal Dark Stone & Aged Gold
│   │   │   ├── SettingsModal.tsx         # Configurações de som e idioma
│   │   │   ├── AuthModal.tsx             # Modal de Autenticação Supabase
│   │   │   ├── PasswordRecoveryModal.tsx # Recuperação segura de senha (expiração 10 min)
│   │   │   ├── ProfileModal.tsx          # Edição de nickname único e ícone de invocador
│   │   │   ├── SummonerAvatar.tsx        # Avatar pixel-art do duelista
│   │   │   └── OrientationGuard.tsx      # Guarda de orientação paisagem em dispositivos móveis
│   │   ├── data/
│   │   │   └── duelist-kingdom-catalog.json # Catálogo compilado da Onda 1 (220+ cartas)
│   │   ├── utils/                        # Utilitários de Frontend, Segurança e Áudio
│   │   │   ├── SoundtrackManager.ts      # Orquestrador de trilhas sonoras Howler.js
│   │   │   ├── soundFX.ts                # Efeitos sonoros táticos (ataque, magia, destruição)
│   │   │   ├── deckStorage.ts            # Gerenciamento local e sincronização de decks
│   │   │   ├── effectNotifications.ts    # Notificações temáticas de Magias e Armadilhas
│   │   │   ├── passwordRecovery.ts       # Lógica de recuperação de senha e validação de token
│   │   │   ├── profileService.ts         # Serviço de perfis, nicknames únicos e ícones
│   │   │   ├── responsiveLayout.ts       # Cálculos proporcionais de layout mobile horizontal
│   │   │   └── settings.ts               # Persistência de preferências de usuário
│   │   ├── App.tsx                       # Roteador raiz e Hardware Acceleration Guard
│   │   └── main.tsx                      # Ponto de entrada React DOM + Vercel Analytics
│   └── index.html                        # HTML raiz com estilos globais e viewport mobile
├── src/                                  # Motor Central de Regras e Serviços (TypeScript)
│   ├── duel/
│   │   ├── effects/
│   │   │   └── action-handlers.ts        # Strategy Pattern: Handlers de efeitos de cartas
│   │   ├── card-catalog-service.ts       # Serviço de consulta e enriquecimento de cartas
│   │   ├── deck-service.ts               # Regras de negócio de montagem e validação de decks
│   │   ├── duel-bot.ts                   # Inteligência Artificial PvE (ritmo de 2s + reações)
│   │   ├── duel-match-session.ts         # Orquestrador de partida e máquina de estados
│   │   ├── duel-rule-engine.ts           # Motor matemático puro de combate e tributos
│   │   ├── duel-types.ts                 # Tipagens e contratos TypeScript do domínio
│   │   └── starter-decks.ts              # Decks clássicos pré-montados de Yugi e Kaiba
│   └── services/
│       └── supabase-keep-alive.ts        # Serviço de Keep-Alive do Supabase Free Tier
├── supabase/                             # Infraestrutura de Banco de Dados
│   └── migrations/                       # Migrações SQL versionadas
│       ├── 20261017000000_initial_schema.sql                   # Schema base (cards, decks, user_cards)
│       ├── 20261017010000_add_duelist_kingdom_era.sql          # Marcação da era Reino dos Duelistas
│       ├── 20261017020000_add_card_effects.sql                 # Colunas effect_type e effect_definition JSONB
│       ├── 20261126000000_create_user_profiles.sql             # Tabela profiles com RLS e trigger de criação
│       ├── 20261205000000_profile_nickname_and_summoner_icons.sql # Nickname único, summoner_icons e RPCs
│       └── 20261205010000_fix_upsert_my_profile_ambiguous_id.sql  # Correção de ambiguidade em upsert_my_profile
├── scripts/                              # Scripts operacionais e de sincronização
│   ├── export-wave1-catalog.ts           # Compilador estático do catálogo da Onda 1
│   ├── keep-alive-supabase.ts            # CLI para execução manual do Keep-Alive Supabase
│   ├── sync-cards.ts                     # Sincronizador de cartas com YGOPRODeck
│   ├── sync-summoner-icons.ts            # Sincronizador de ícones de invocador com Storage/DB
│   └── tag_duelist_kingdom.py            # Marcação oficial dos sets clássicos no banco
├── docs/                                 # Documentação Técnica e Governança
│   └── memory-palace/
│       └── PALACE.md                     # Mapa cognitivo compartilhado (Memory Palace)
├── package.json                          # Metadados e dependências do projeto
├── tsconfig.json                         # Configuração estrita do compilador TypeScript
├── vercel.json                           # Configuração de deploy, proxy de imagens e Cron
├── vite.config.ts                        # Configuração de build, envPrefix e aliases do Vite
└── vitest.config.ts                      # Configuração da suíte de testes Vitest
```

---

## 🗄️ Modelagem de Dados e Banco de Dados (Supabase)

O esquema relacional garante integridade referencial e performance através de índices especializados:

```mermaid
erDiagram
    CARDS ||--o{ USER_CARDS : "pertence à coleção"
    CARDS ||--o{ DECK_CARDS : "compõe"
    DECKS ||--o{ DECK_CARDS : "contém"
    USERS ||--o{ USER_CARDS : "possui"
    USERS ||--o{ DECKS : "cria"
    USERS ||--|| PROFILES : "mantém perfil"
    SUMMONER_ICONS ||--o{ PROFILES : "equipa"

    PROFILES {
        uuid id PK
        text nickname UK
        text summoner_icon_id FK
        timestamptz updated_at
    }

    SUMMONER_ICONS {
        text id PK
        text name
        text image_url
        boolean is_active
    }

    CARDS {
        bigint id PK
        text name
        text type
        integer atk
        integer def
        integer level
        text race
        text attribute
        boolean is_duelist_kingdom
        text era
        text effect_type
        jsonb effect_definition
        text image_url
    }

    USER_CARDS {
        uuid id PK
        uuid user_id FK
        bigint card_id FK
        integer quantity
    }

    DECKS {
        uuid id PK
        uuid user_id FK
        text name
        text description
        boolean is_active
    }

    DECK_CARDS {
        uuid id PK
        uuid deck_id FK
        bigint card_id FK
        integer quantity
    }
```

---

## 🃏 Catálogo da Onda 1 e Starter Decks

O jogo possui catálogo homologado da **Onda 1 do Reino dos Duelistas**, compilado em `client/src/data/duelist-kingdom-catalog.json`:
- **Mais de 220 Cartas Únicas:** Monstros clássicos (Dragão Branco de Olhos Azuis, Mago Negro, Crânio Convocado, Dragão Negro de Olhos Vermelhos, Rei de Duas Cabeças Rex, Guardião Celta), Magias de Controle de Campo e Armadilhas Clássicas.
- **Traduções Oficiais em Português:** Campos `namePt` e `descriptionPt` padronizados segundo a nomenclatura oficial consagrada no Brasil.
- **Metadados Completos:** Atributo, Raça (Dragon, Spellcaster, Fiend, Warrior, etc.), Nível (1 a 8), ATK e DEF.
- **Decks Clássicos Pré-Montados:** Decks de 40 cartas de **Yugi Muto** e **Seto Kaiba** prontos para jogar.

---

## 🚀 Como Executar o Projeto

### Pré-requisitos
- **Node.js:** Versão 18.0 ou superior.
- **NPM:** Gerenciador de pacotes padrão.

### Instalação
Clone o repositório e instale as dependências:
```bash
git clone <url-do-repositorio>
cd run
npm install
```

### Executar em Modo de Desenvolvimento
Inicia a aplicação localmente com hot-reload no Vite:
```bash
npm run dev
```
Abra [http://localhost:3000](http://localhost:3000) no seu navegador com suporte a aceleração gráfica por hardware ativa.

### Compilar para Produção
Gera os arquivos otimizados em `dist/`:
```bash
npm run build
```

### Scripts Operacionais
```bash
npm run sync:cards         # Sincroniza catálogo de cartas com o Supabase
npm run sync:icons         # Sincroniza ícones de invocador com Storage/DB
npm run keep-alive:supabase # Executa ping somente leitura no Supabase
```

---

## 🧪 Suíte de Testes Automatizados (259/259 Aprovados)

O projeto mantém uma política inegociável de **Zero Regressão**, com todos os testes escritos no padrão **AAA (Arrange, Act, Assert)**.

Para executar todas as suítes de teste via **Vitest**:
```bash
npm test
```

### Cobertura das 17 Suítes de Teste:
1. `src/duel/duel-rule-engine.test.ts` (12 testes): Matemática pura de batalha, posições de combate, cálculo de dano refletido e regras de sacrifício (Nível 5-6 $\rightarrow$ 1 sacrifício, Nível 7+ $\rightarrow$ 2 sacrifícios).
2. `src/duel/duel-match-session.test.ts` (86 testes): Fases do duelo, resolução prioritária de efeitos FLIP (Man-Eater Bug, Penguin Soldier), efeitos contínuos por raça (Buster Blader), ativação de magias (Raigeki, Dark Hole, Pote da Ganância, Dian Keto, Hinotama, De-Spell) e armadilhas (Mirror Force, Waboku, Trap Hole, Reinforcements, Castle Walls).
3. `src/duel/deck-service.test.ts` (8 testes): Regras de construção de deck (limite de 3 cópias, 3 decks personalizados, alternância atômica de deck ativo, validação de 40 monstros da Onda 1).
4. `src/services/supabase-keep-alive.test.ts` (10 testes): Validação HTTPS, autenticação *timing-safe* com `CRON_SECRET` e execução somente leitura do Keep-Alive no Supabase.
5. `client/src/utils/deckStorage.test.ts` (12 testes): Sanitização de catálogo, integridade de IDs, ausência de duplicatas e persistência local.
6. `client/src/utils/SoundtrackManager.test.ts` (7 testes): Inicialização de áudio, fila contínua de reprodução e tratamento de mute/volume.
7. `client/src/utils/settings.test.ts` (6 testes): Persistência de preferências de idioma e som no `localStorage`.
8. `client/src/utils/effectNotifications.test.ts` (13 testes): Notificações unificadas para todas as 16 Magias/Armadilhas e `HAND_TRIGGER`, com proteção contra vazamento de cartas ocultas do Bot.
9. `client/src/utils/responsiveLayout.test.ts` (6 testes): Cálculos proporcionais de layout mobile horizontal e enquadramento sem corte de mão/arena.
10. `client/src/utils/passwordRecovery.test.ts` (18 testes): Fluxo completo de recuperação de senha, proteção anti-Open Redirect, cooldown de 60s, expiração estrita de 10 minutos e revogação de sessão.
11. `client/src/utils/profileService.test.ts` (14 testes): Nicknames únicos globais, validação anti-XSS, sincronização de `summoner_icon_id` no relogin e migração de caches locais.
12. `client/src/components/duel3d/DuelArena3D.test.ts` (18 testes): 20 zonas espaciais 3D, distribuição da mão em linha reta (*zero fan*), coordenadas estáveis de hitbox, animações puras 60 FPS e investidas de combate.
13. `client/src/components/duel3d/cardTextureGenerator.test.ts` (10 testes): Paletas clássicas por tipo de carta, resolução de URLs anti-CORS `/api/card-image/`, geração procedural de molduras e verso canônico em canvas 2D.
14. `client/src/components/duel3d/webgpuCore.test.ts` (10 testes): Sondagem de adaptadores WebGPU, fallback seguro para WebGL2 nativo e descarte de recursos de cena (*disposeSceneResources*).
15. `client/src/components/FrontendWebGPU.test.ts` (15 testes): Integração dos componentes React 3D (`App`, `AuthModal`, `GameMenu`, `DeckBuilder`, `Playmat`, `DuelArena3D`, `Card3DShowcase`, `WebGPUBackdrop`), suporte ao verso 3D e sincronização do fluxo mão-para-campo.
16. `client/src/components/icons/HudIcons.test.ts` (9 testes): Renderização e contratos dos ícones vetoriais SVG nativos da interface.
17. `client/src/supabase.test.ts` (5 testes): Contrato do cliente Supabase, sincronização de decks na nuvem com fallback para cache local e Optimistic UI.

---

## 📜 Licença e Créditos

Este projeto foi construído para fins educacionais, de pesquisa em arquitetura de software e tributo aos fãs de Yu-Gi-Oh!.
- **Artes e Marcas de Cartas:** © Studio Dice / SHUEISHA, TV TOKYO, KONAMI.
- **Trilhas Sonoras Clássicas:** Yu-Gi-Oh! Forbidden Memories (Konami, 1999).

## Forbidden Memories Free Duel

Modo separado, acessível pelo menu em **Free Duel · Forbidden Memories**. Fica em `src/duel/forbidden-memories/`, reaproveita a arena 3D existente e não chama o motor de regras tradicional; o Duelo Solo contra o Seto Kaiba continua igual.

- Duelos contra Teana, Jono e Seto com os pools ponderados publicados de cada um.
- Fusões pela tabela do jogo original (722 cartas e 25.146 pares, de sg4e/YGOFM-gamedata, MIT) e Guardian Stars com +500 em combate.
- CPU que segue o fluxo de decisões da IA original (fusões, espiar o deck, defesa quando está fraca, ataques na ordem do jogo).

Arquitetura, fontes, licenças e pendências: `docs/FORBIDDEN_MEMORIES_BASELINE.md` e `docs/LICENSING_AND_ASSETS.md`.
