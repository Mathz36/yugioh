# 🎴 Yu-Gi-Oh! Duelist Kingdom Engine (Retro Simulator)

[![Version](https://img.shields.io/badge/Version-0.0.4--beta-amber.svg)](https://github.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue.svg?logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61dafb.svg?logo=react)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-r186%20(WebGPU%20%2F%20WebGL2)-black.svg?logo=three.js)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF.svg?logo=vite)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-2.1%20(298%20passed)-729B1B.svg?logo=vitest)](https://vitest.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC.svg?logo=tailwind-css)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-3ECF8E.svg?logo=supabase)](https://supabase.com/)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-yellow.svg)](https://conventionalcommits.org)

Simulador tático completo de duelos retrô inspirado no arco clássico do **Reino dos Duelistas (*Yu-Gi-Oh! Duelist Kingdom*)** e no aclamado jogo **Yu-Gi-Oh! Forbidden Memories (PS1)**. Desenvolvido com **Vertical Slice Architecture (VSA)** em **TypeScript** estrito, **React 18**, renderização 3D em tempo real com **Three.js (WebGPU / WebGL2)**, suporte a **PWA Mobile**, **Supabase (PostgreSQL + Auth + Storage + RLS)**, áudio adaptativo com **Howler.js** e suíte contínua de testes unitários com **Vitest** (**298/298 testes aprovados** no padrão AAA).

---

## 📑 Tabela de Conteúdos
1. [Visão Geral do Sistema](#-visão-geral-do-sistema)
2. [Arquitetura Geral do Jogo](#-arquitetura-geral-do-jogo)
   - [Diagrama de Arquitetura (Vertical Slice Architecture)](#diagrama-de-arquitetura-vertical-slice-architecture)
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
10. [Suíte de Testes Automatizados (298/298 Aprovados)](#-suíte-de-testes-automatizados-298298-aprovados)
11. [Licença, Créditos e Contribuidores](#-licença-e-créditos)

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
- **Arquitetura em Fatias Verticais (VSA) & TypeScript Estrito:** Backend (`src/modules/*`, `src/shared/*`) e frontend (`client/src/modules/*`, `client/src/shared/*`) migrados via *Strangler Fig* para **Vertical Slice Architecture**, com decomposição modular de `DuelArena3D` e `Playmat`, estilos CSS extraídos (`base.css`, `auth.css`, `duel-animations.css`) e conformidade estrita com `tsc --noEmit`.
- **PWA Mobile Instalável (`manifest.webmanifest` & `sw.js`):** Suporte completo a instalação como Progressive Web App em dispositivos móveis com ícones dedicados (`192x192`, `512x512`, *maskable* e `apple-touch-icon`), Service Worker e guarda de orientação paisagem (`OrientationGuard.tsx`).
- **Áudio Adaptativo Clássico & Deploy Vercel:** Trilhas sonoras originais de *Yu-Gi-Oh! Forbidden Memories* com alternância contínua, sonoplastia em camadas (`soundFX.ts`), telemetria com `@vercel/analytics/react`, proxy reverso de imagens (`/api/card-image/*`) e cron de *Keep-Alive* para manter o banco Supabase Free Tier sempre ativo.

---

## 🏛️ Arquitetura Geral do Jogo

O sistema combina **Vertical Slice Architecture (VSA)** com os princípios da **Arquitetura Limpa / Hexagonal (Ports & Adapters)**, organizando o backend (`src/modules/`) e o frontend (`client/src/modules/`) em fatias de domínio e funcionalidade altamente coesas, enquanto módulos compartilhados residem em `src/shared/` e `client/src/shared/`.

### Diagrama de Arquitetura (Vertical Slice Architecture)

```mermaid
graph TD
    subgraph FrontendVSA ["Frontend VSA (client/src/modules & client/src/shared)"]
        F1["menu/<br/>GameMenu, ErrorBoundary, HardwareAccelGuardModal"]
        F2["deck-builder/<br/>DeckBuilder, Painéis & deck-storage.service"]
        F3["duel-arena/<br/>Playmat, Handlers (bot/combat/spell/trap) & HUD"]
        F4["arena3d/<br/>scene, field-sync, field-vfx, kinematics, loop, pointer"]
        F5["auth/ & profile/<br/>AuthModal, PasswordRecovery, ProfileModal & Avatar"]
        F6["shared/<br/>webgpu/, card-3d/, audio/, icons/, layout/, settings/, styles/"]
    end

    subgraph BackendVSA ["Backend / Domínio VSA (src/modules & src/shared)"]
        B1["duel/<br/>DuelMatchSession, RulesEngine & Services (combat, summon, spell, trap)"]
        B2["bot/<br/>DuelBotService & Strategies (combat, reaction, spell-trap, summon)"]
        B3["effects/<br/>ActionRegistry & Handlers (lp-and-draw, protection, removal, stat-boost)"]
        B4["decks/ & catalog/<br/>DecksService, Repositories, Validator, Mapper & Starter Decks"]
        B5["health/<br/>HealthService & Keep-Alive Validator"]
        B6["shared/<br/>card.types, crypto-random & memory-storage"]
    end

    subgraph DataAccess ["Camada de Dados, PWA & Infraestrutura"]
        C1["Supabase Client<br/>PostgREST, Auth, Storage & RLS (Chaves Públicas)"]
        C2["LocalStorage Fallback & PWA<br/>manifest.webmanifest + sw.js"]
        C3["Static JSON Catalog<br/>Onda 1 (220+ cartas)"]
    end

    FrontendVSA --> BackendVSA
    BackendVSA --> DataAccess
    FrontendVSA --> DataAccess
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
- **Câmara 2 (`engineer-backend`):** Fatias de domínio puro (`src/modules/duel/`, `bot/`, `effects/`, `decks/`, `catalog/`, `health/`) e utilitários compartilhados (`src/shared/`).
- **Câmara 3 (`engineer-frontend`):** Interface gamer sóbria (*Dark Stone & Aged Gold*), HUD ergonômico e componentes React.
- **Câmara 4 (`tester`):** Cultura AAA (*Arrange, Act, Assert*) com política estrita de zero regressão em 298 testes automatizados distribuídos em 31 suítes co-locadas.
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

O projeto opera exclusivamente com **renderização 3D em tempo real** através das fatias modulares em `client/src/modules/arena3d/`, `client/src/shared/webgpu/` e `client/src/shared/card-3d/` (mantendo *barrels* de compatibilidade em `client/src/components/duel3d/`):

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
- **Biblioteca de Ícones SVG Nativos (`client/src/shared/icons/`):**
  - Substituição integral de emojis, símbolos Unicode e botões de texto em colchetes por ícones vetoriais SVG inline de alta fidelidade divididos por domínio (`action.icons.tsx`, `combat.icons.tsx`, `media-and-auth.icons.tsx`, `navigation.icons.tsx`) e estilizados em ouro envelhecido e pedra escura (`MillenniumEyeIcon`, `SwordsIcon`, `DeckCardsIcon`, `SettingsIcon`, `SurrenderIcon`, `KeyIcon`, `MailIcon`, `EyeIcon`, entre outros).
- **Interface Limpa & Notificações Unificadas:**
  - Remoção de todos os badges de depuração gráfica visíveis ao usuário final e adoção do helper `effectNotifications.ts` para exibir banners temáticos consistentes em todas as 16 Magias e Armadilhas, preservando o sigilo de cartas ocultas do Bot.

---

## 🧠 Conceitos de Engenharia de Software Implementados

### Design Patterns (Padrões de Projeto)

#### 1. Strategy Pattern & Command Pattern (`src/modules/effects/action-registry.ts` & `handlers/*`)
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

#### 2. Observer Pattern / Priority Prompts (`client/src/modules/duel-arena/`)
A mesa (`Playmat.tsx` + `handlers/*`) escuta eventos do motor de duelo e suspende a execução assíncrona para permitir reações voluntárias do jogador (Buraco Armadilha na invocação, Força Espelho no ataque, Waboku livre no turno adversário).

#### 3. State Pattern (`src/modules/duel/duel-match.session.ts`)
Transição estrita de fases (`DRAW` $\rightarrow$ `STANDBY` $\rightarrow$ `MAIN 1` $\rightarrow$ `BATTLE` $\rightarrow$ `MAIN 2` $\rightarrow$ `END`) garantindo que ataques só ocorram na fase de batalha e tributos na fase principal.

#### 4. Repository & Service Pattern (`src/modules/decks/` & `deck-storage.service.ts`)
Desacoplamento completo entre a regra de montagem de decks (`decks.service.ts`, `decks.validator.ts`) e os repositórios de persistência (`decks.supabase.repository.ts` e `decks.local.repository.ts`).

---

### Princípios SOLID

| Princípio | Aplicação no Projeto |
| :--- | :--- |
| **S - Single Responsibility** | Separação em fatias verticais (VSA): `RulesEngine` e serviços de duelo (`combat`, `summon`, `spell`, `trap`, `position`, `stats`, `monster-effect`), `DuelMatchSession`, `DuelBotService` + `strategies/*`, `ActionRegistry` + `handlers/*`, `arena3d/*` + `shared/webgpu` e `DecksService` + repositórios. |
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
- **Restrição de Chaves Públicas no Client (`supabase.ts`):** A resolução de variáveis de ambiente do Supabase no frontend é estritamente limitada a chaves públicas (`VITE_SUPABASE_ANON_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY`), impedindo exposição acidental de chaves privilegiadas no bundle.
- **Keep-Alive Automatizado (Supabase Free Tier):** Serviço `health.service.ts` / `supabase-keep-alive.ts` com consulta leve somente leitura priorizando a chave de menor privilégio (`anon`/`publishable`), validação estrita de URL HTTPS e autenticação *timing-safe* via `CRON_SECRET` na Vercel Serverless Function e no workflow do GitHub Actions.
- **Validação de Entrada:** Tratamento defensivo de payloads e IDs em todos os serviços, além de clonagem isolada de `CardData` e `tempAtkBoost`/`tempDefBoost` temporários por turno no motor de duelo.

---

### Engenharia de Áudio com Howler.js

O [`SoundtrackManager.ts`](client/src/shared/audio/SoundtrackManager.ts) gerencia o ecossistema sonoro do simulador:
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
├── client/                               # Aplicação Frontend (React 18 + Three.js 3D + Vite + VSA)
│   ├── public/                           # Assets estáticos servidos pelo Vite & PWA
│   │   ├── audio/                        # Trilhas clássicas de Forbidden Memories (MP3)
│   │   ├── icons/
│   │   │   ├── app/                      # Ícones PWA (192, 512, maskable, apple-touch-icon, SVG)
│   │   │   └── summoner/                 # Ícones de invocador servidos estaticamente
│   │   ├── video/                        # Background cinematográfico do menu (banner.mp4)
│   │   ├── card-back.jpg                 # Verso oficial de Yu-Gi-Oh!
│   │   ├── favicon.ico                   # Favicon clássico multi-resolução
│   │   ├── manifest.webmanifest          # Manifesto PWA Mobile instalável
│   │   └── sw.js                         # Service Worker para suporte PWA
│   ├── src/
│   │   ├── modules/                      # Fatias Verticais (VSA) do Frontend
│   │   │   ├── arena3d/                  # Cena, sincronia de campo, VFX, cinemática, loop e pointer
│   │   │   ├── auth/                     # AuthModal, PasswordRecoveryModal, useAuthSession e auth.css
│   │   │   ├── deck-builder/             # DeckBuilder, painéis modulares e deck-storage.service
│   │   │   ├── duel-arena/               # Playmat, handlers de turno/combate/bot e duel-animations.css
│   │   │   ├── menu/                     # GameMenu, ErrorBoundary e HardwareAccelGuardModal
│   │   │   └── profile/                  # ProfileModal, SummonerAvatar e profile.service
│   │   ├── shared/                       # Recursos compartilhados entre fatias no Frontend
│   │   │   ├── audio/                    # SoundtrackManager e soundFX (Howler.js)
│   │   │   ├── card-3d/                  # Card3DShowcase e cardTextureGenerator
│   │   │   ├── icons/                    # Ícones vetoriais SVG categorizados (action, combat, nav, media)
│   │   │   ├── layout/                   # OrientationGuard e responsiveLayout
│   │   │   ├── settings/                 # SettingsModal e settings.service
│   │   │   ├── styles/                   # base.css (estilos globais extraídos do index.html)
│   │   │   └── webgpu/                   # WebGPUBackdrop e webgpuCore (WebGPU / WebGL2)
│   │   ├── components/                   # Re-exports de compatibilidade & suítes de teste de UI/3D
│   │   ├── data/
│   │   │   └── duelist-kingdom-catalog.json # Catálogo compilado da Onda 1 (220+ cartas)
│   │   ├── utils/                        # Re-exports de utilitários e suítes de teste
│   │   ├── App.tsx                       # Roteador raiz e Hardware Acceleration Guard
│   │   ├── main.tsx                      # Ponto de entrada React DOM, registro SW e Vercel Analytics
│   │   └── supabase.ts                   # Cliente Supabase (restrito a chaves públicas)
│   └── index.html                        # HTML raiz enxuto com meta tags PWA e viewport mobile
├── src/                                  # Motor Central de Regras e Serviços (TypeScript + VSA)
│   ├── modules/                          # Fatias Verticais (VSA) do Backend/Domínio
│   │   ├── bot/                          # DuelBotService e estratégias (combat, reaction, spell-trap, summon)
│   │   ├── catalog/                      # Catálogo Onda 1 e starter-decks.data.ts
│   │   ├── decks/                        # Repositórios (local/Supabase), mapper, validator e service
│   │   ├── duel/                         # DuelMatchSession, RulesEngine e serviços especializados
│   │   ├── effects/                      # ActionRegistry e handlers declarativos por categoria
│   │   └── health/                       # HealthService e validator de Keep-Alive Supabase
│   ├── shared/                           # Tipos e utilitários compartilhados (crypto-random, memory-storage)
│   ├── duel/                             # Barrels de compatibilidade (Strangler Fig) e testes legados
│   └── services/                         # Re-export e testes de supabase-keep-alive
├── supabase/                             # Infraestrutura de Banco de Dados
│   └── migrations/                       # Migrações SQL versionadas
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

## 🧪 Suíte de Testes Automatizados (298/298 Aprovados)

O projeto mantém uma política inegociável de **Zero Regressão**, com todos os testes escritos no padrão **AAA (Arrange, Act, Assert)**.

Para executar todas as suítes de teste via **Vitest**:
```bash
npm test
```

### Cobertura das 31 Suítes de Teste (Backend & Frontend):

#### Backend / Domínio (`src/`) — 134 testes
1. `src/duel/duel-rule-engine.test.ts` (12 testes): Matemática pura de batalha, posições de combate, cálculo de dano refletido e regras de sacrifício (Nível 5-6 $\rightarrow$ 1 sacrifício, Nível 7+ $\rightarrow$ 2 sacrifícios).
2. `src/duel/deck-service.test.ts` (9 testes): Regras de construção de deck (limite de 3 cópias, 3 decks personalizados, alternância atômica de deck ativo, validação de 40 monstros da Onda 1 e remoção de chaves privilegiadas).
3. `src/modules/duel/duel-core.test.ts` (15 testes): Fluxo central de turno, fases, compra, invocações e condições de vitória/derrota.
4. `src/modules/duel/duel-flip-effects.test.ts` (16 testes): Resolução prioritária de efeitos FLIP (*Man-Eater Bug*, *Penguin Soldier*, *Time Wizard*) em combate e virada.
5. `src/modules/duel/duel-spell-trap.test.ts` (16 testes): Ativação e resolução de magias e armadilhas clássicas no campo.
6. `src/modules/duel/duel-spells-legendary.test.ts` (10 testes): Magias lendárias (*Raigeki*, *Dark Hole*, *Pote da Ganância*, *Dian Keto*, *Hinotama*, *De-Spell*).
7. `src/modules/duel/duel-targeting.test.ts` (11 testes): Seleção de alvos, validações de zona e expiração de modificadores temporários.
8. `src/modules/duel/duel-traps-reactive.test.ts` (8 testes): Janelas de reação de armadilhas (*Mirror Force*, *Waboku*, *Trap Hole*, *Reinforcements*, *Castle Walls*).
9. `src/modules/effects/effects-declarative.test.ts` (10 testes): Execução declarativa de efeitos, `BOOST_ATK` contextual (*Buster Blader*) e registro de handlers.
10. `src/modules/effects/effects.utils.test.ts` (2 testes): Utilitários auxiliares de resolução e clonagem de efeitos.
11. `src/modules/catalog/catalog.service.test.ts` (5 testes): Consulta, filtragem e enriquecimento do catálogo da Onda 1.
12. `src/modules/decks/decks.validator.test.ts` (4 testes): Validação estrutural de decks, limites e integridade de cartas.
13. `src/shared/utils/crypto-random.test.ts` (4 testes): Geração criptográfica de inteiros aleatórios e embaralhamento seguro.
14. `src/shared/utils/memory-storage.test.ts` (2 testes): Implementação de armazenamento em memória para fallback e testes.
15. `src/services/supabase-keep-alive.test.ts` (10 testes): Validação HTTPS, autenticação *timing-safe* com `CRON_SECRET` e execução somente leitura do Keep-Alive no Supabase.

#### Frontend / UI & 3D (`client/`) — 147 testes
16. `client/src/supabase.test.ts` (6 testes): Contrato do cliente Supabase, restrição a chaves públicas, sincronização de decks na nuvem com fallback local e Optimistic UI.
17. `client/src/utils/deckStorage.test.ts` (12 testes): Sanitização de catálogo, integridade de IDs, ausência de duplicatas e persistência local.
18. `client/src/utils/SoundtrackManager.test.ts` (7 testes): Inicialização de áudio, fila contínua de reprodução e tratamento de mute/volume.
19. `client/src/utils/settings.test.ts` (6 testes): Persistência de preferências de idioma e som no `localStorage`.
20. `client/src/utils/effectNotifications.test.ts` (13 testes): Notificações unificadas para todas as 16 Magias/Armadilhas e `HAND_TRIGGER`, com proteção contra vazamento de cartas ocultas do Bot.
21. `client/src/utils/responsiveLayout.test.ts` (6 testes): Cálculos proporcionais de layout mobile horizontal e enquadramento sem corte de mão/arena.
22. `client/src/utils/passwordRecovery.test.ts` (18 testes): Fluxo completo de recuperação de senha, proteção anti-Open Redirect, cooldown de 60s, expiração estrita de 10 minutos e revogação de sessão.
23. `client/src/utils/profileService.test.ts` (14 testes): Nicknames únicos globais, validação anti-XSS, sincronização de `summoner_icon_id` no relogin e migração de caches locais.
24. `client/src/utils/pwaManifest.test.ts` (3 testes): Validação do `manifest.webmanifest`, ícones PWA e configuração mobile.
25. `client/src/components/duel3d/DuelArena3D.test.ts` (18 testes): 20 zonas espaciais 3D, distribuição da mão em linha reta (*zero fan*), coordenadas estáveis de hitbox, animações puras 60 FPS e investidas de combate.
26. `client/src/components/duel3d/cardTextureGenerator.test.ts` (10 testes): Paletas clássicas por tipo de carta, resolução de URLs anti-CORS `/api/card-image/`, geração procedural de molduras e verso canônico em canvas 2D.
27. `client/src/components/duel3d/webgpuCore.test.ts` (10 testes): Sondagem de adaptadores WebGPU, fallback seguro para WebGL2 nativo e descarte de recursos de cena (*disposeSceneResources*).
28. `client/src/components/FrontendWebGPU.test.ts` (15 testes): Integração dos componentes React 3D (`App`, `AuthModal`, `GameMenu`, `DeckBuilder`, `Playmat`, `DuelArena3D`, `Card3DShowcase`, `WebGPUBackdrop`), suporte ao verso 3D e sincronização do fluxo mão-para-campo.
29. `client/src/components/icons/HudIcons.test.ts` (9 testes): Renderização e contratos dos ícones vetoriais SVG nativos da interface.
30. `src/modules/free-duel/free-duel.test.ts` (10 testes): Fusões em cadeia, equipamentos, 10 armadilhas FM, magias de remoção, ranking S–D POW/TEC e decks dos 8 duelistas.
31. `client/src/utils/fmProgress.test.ts` (7 testes): Progressão de Star Chips, bloqueio de modo convidado, codificação sem perdas no Supabase (`BIGINT[]`), filtros da Loja/Baú e preservação de 100% das 220 cartas Duelist Kingdom.

---

## 📜 Licença e Créditos

Este projeto é distribuído sob a licença **MIT** (veja [LICENSE](LICENSE)) e foi construído para fins educacionais, de pesquisa em arquitetura de software e tributo aos fãs de Yu-Gi-Oh!.
- **Artes e Marcas de Cartas:** © Studio Dice / SHUEISHA, TV TOKYO, KONAMI.
- **Trilhas Sonoras Clássicas:** Yu-Gi-Oh! Forbidden Memories (Konami, 1999).
- **Metadados de Fusões e Equipamentos (FM):** [sg4e/YGOFM-gamedata](https://github.com/sg4e/YGOFM-gamedata) (licença MIT, veja `src/modules/free-duel/data/LICENSE-YGOFM-gamedata.txt`).

---

## 🤝 Contribuidores

Agradecimentos a todos que contribuíram para a evolução deste projeto:

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/Mathz36">
        <img src="https://github.com/Mathz36.png?size=100" width="90px;" alt="Foto de perfil de Mathz36" style="border-radius:50%;" /><br />
        <sub><b>Matheus (@Mathz36)</b></sub>
      </a><br />
      <sub>Criador &amp; Mantenedor</sub>
    </td>
    <td align="center">
      <a href="https://github.com/leodascripto">
        <img src="https://github.com/leodascripto.png?size=100" width="90px;" alt="Foto de perfil de leodascripto" style="border-radius:50%;" /><br />
        <sub><b>@leodascripto</b></sub>
      </a><br />
      <sub>Contribuidor (Free Duel, Fusões, Star Chips &amp; Loja)</sub>
    </td>
  </tr>
</table>
