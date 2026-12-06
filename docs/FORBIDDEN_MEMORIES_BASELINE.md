# Forbidden Memories Free Duel — base implementada

## Objetivo desta entrega

Adicionar um modo Free Duel separado do motor de Yu-Gi-Oh! tradicional que já existia no repositório. A implementação reutiliza `DuelArena3D` para a arena 3D, mão, zonas, cartas e renderização; não reaproveita as regras de fases/tributos do motor anterior.

## O que está implementado

- Seleção de Teana, Jono ou Seto como oponente.
- Pools ponderados de cartas dos três duelistas, convertidos em decks de 40 cartas com PRNG determinístico por seed e limite de três cópias por carta (uma por peça de Exodia, quando aplicável).
- 8000 LP para cada lado.
- Mão inicial com cinco cartas para cada duelista.
- Compra no início do turno até completar cinco cartas.
- Cinco zonas de monstros e cinco zonas de magia/armadilha por lado.
- Uma jogada de carta por turno (uma fusão conta como a jogada do turno).
- Posicionamento em Ataque/Defesa, inclusive cartas baixadas; mudança de posição enquanto o monstro ainda não atacou.
- Magias conhecidas podem ser baixadas e ativadas depois no campo; os efeitos ainda são limitados à lista explicitada abaixo.
- Ataque direto, combate contra Ataque e Defesa, destruição, dano de LP, cemitérios e condições de vitória por LP, deck-out e Exodia.
- IA da CPU baseada no comportamento da IA original (ver "IA da CPU" abaixo).
- Efeitos básicos explícitos para Hinotama, Mooyan Curry, Red Medicine, Sparks, Final Flame, Ookazi, Soul of the Pure e Dark Hole.
- Magias de campo Forest, Wasteland, Mountain, Sogen, Umi e Yami como terreno com bônus de +500 ATK/DEF às raças correspondentes.
- Testes automatizados de pools, seed, mão inicial, ação por turno e combate.

## Limitações conhecidas desta base

- O construtor de deck original contém 220 cartas e não é um banco completo das 722 cartas do Forbidden Memories. O deck do jogador usa o deck ativo do construtor atual quando disponível; caso haja menos de 40 cartas, o restante é preenchido com monstros dos pools dos duelistas como deck provisório.
- Os pools dos oponentes contêm as entradas e probabilidades percentuais publicadas para Teana, Jono e Seto. As probabilidades publicadas são arredondadas; o gerador as normaliza e amostra cada posição de forma ponderada, rejeitando seleções que ultrapassariam três cópias. Isto respeita as restrições de deck documentadas, mas não reproduz o RNG binário nem o fluxo de chamadas do PS1.
- As tabelas de composição consultadas não incluem o nível de cada carta. Por isso, `level: 0` é usado como marcador explícito de dado ainda não importado. Não use esse valor como regra de jogo.
- Equipamentos, as dez armadilhas do FM, queimas/curas e as magias de remoção estão implementados (ver sexta etapa); rituais, efeitos especiais de monstros e algumas magias (Swords of Revealing Light, Spellbinding Circle) ainda não.
- Guardian Stars e fusões foram implementados depois desta base; ver a seção "Fusion e Guardian Stars" abaixo.
- A IA reproduz o fluxo de decisões da IA original nas partes que dependem de cartas já implementadas; ver "IA da CPU".

## Estrutura

- `src/duel/forbidden-memories/duelist-decks.ts`: três pools e metadados dos duelistas.
- `src/duel/forbidden-memories/deck-generator.ts`: conversão de cartas, PRNG e geração ponderada.
- `src/duel/forbidden-memories/session.ts`: estado puro da partida, jogadas, combate, terreno e IA inicial.
- `src/duel/forbidden-memories/session.test.ts`: testes da base.
- `client/src/components/ForbiddenMemoriesFreeDuel.tsx`: seleção de oponente e interface do modo.
- `client/src/App.tsx`: rota o antigo botão de duelo solo para o novo modo.
- `client/src/components/duel3d/DuelArena3D.tsx`: componente 3D reutilizado sem reescrever sua renderização.

## Fonte dos pools

FM CASTELL MODS — guia de duelistas; o próprio site informa que os dados do guia vêm do disco original do jogo:

- Teana: https://fmcastellmods.com/pt/guia/duelistas/teana/
- Jono: https://fmcastellmods.com/pt/guia/duelistas/jono/
- Seto: https://fmcastellmods.com/pt/guia/duelistas/seto/
- Regras de deck: limite de 40 cartas, máximo de três cópias por carta e uma cópia por peça de Exodia: https://yugipedia.com/wiki/Yu-Gi-Oh!_Forbidden_Memories
- Pesquisa de RNG e geração de decks: https://github.com/krystalgamer/Yu-Gi-Oh-Forbidden-Memories-Recompiled/blob/master/notes/rng.md

Referência de apoio para o conjunto completo de dados e simulação:

- https://github.com/sg4e/YGOFM-gamedata

## Fusion e Guardian Stars (implementado)

- `src/duel/forbidden-memories/guardian-stars.ts`: `getGuardianStarAdvantage` e `getGuardianStarBonus` (funções puras). Ciclos Sun > Moon > Venus > Mercury > Sun e Mars > Jupiter > Saturn > Uranus > Pluto > Neptune > Mars; +500 ATK/DEF só para o monstro com vantagem, só na batalha.
- `src/duel/forbidden-memories/fm-database.ts` + `data/`: 722 cartas e 25.146 pares de fusão do jogo original, importados de sg4e/YGOFM-gamedata (MIT) por `scripts/import-fm-gamedata.ts`. Busca por nome exato normalizado, sem aliases inventados.
- `src/duel/forbidden-memories/fusion.ts`: `resolveFusion` (pura). Tabela comutativa; sequência da esquerda para a direita; par sem fusão manda a primeira carta ao cemitério e a segunda continua.
- `session.ts`: `FMCardInstance.guardianStar`; `playCardFromHand` aceita `guardianStar` e, numa zona de monstro própria ocupada, delega para `playFusion`; `playFusion` e `previewFusion` são públicas; `declareAttack` e a IA aplicam o bônus. A CPU usa a primeira estrela impressa.
- UI: botão "Fusão" (fila ordenada de cartas da mão), zonas de monstro ocupadas destacadas como destino, seleção da 1ª/2ª estrela.

### Catálogo FM e HUD (segunda etapa)

- O construtor de deck continua com o catálogo atual. `getFMCatalogCards` (em `fm-database.ts`) expõe as 722 cartas de FM com nomes, ATK/DEF de FM e imagem pela senha, caso se queira um construtor só de FM no futuro.
- No Free Duel, `expandUserDeck` mantém só cartas que existem em FM (por senha, depois por nome exato) e converte para os dados de FM; o restante é completado com monstros dos pools, como antes.
- HUD (`client/src/components/forbidden-memories/`): mão 2D grande com ATK/DEF e estrelas legíveis e números da ordem de fusão; painel de detalhes; diálogo de posição, face e Guardian Star depois de escolher a zona; animação de fusão guiada pelos passos de `resolveFusion`; comparação de combate com o +500; LP animado. Visual próprio do projeto, sem reproduzir a arte do jogo original.
- Turno da CPU passo a passo (`startOpponentTurn`, `opponentNextAction`, `finishOpponentTurn`; `endPlayerTurn` é a composição deles) para animar cada ação (ataque, defesa, ativação). `previewBattle` e `getEffectiveStats` expõem os valores de combate para a HUD.
- `DuelArena3D` ganhou só a prop opcional `persistentStatLabels` (rótulos de ATK/DEF sempre visíveis e maiores); sem a prop, o comportamento é o anterior.

### Pendências (sem fonte confirmada; não implementado de forma arbitrária)

- (Resolvido na sexta etapa) Par sem fusão com carta não-monstro: agora segue a regra do FM (equipar se servir; senão o monstro fica e a outra carta vai para o cemitério).
- Resultado final não-monstro (ex.: Flame Swordsman + Umi = Legendary Sword): recusado até a regra de destino ser confirmada.
- Destino dos materiais fundidos com sucesso: hoje vão para o cemitério (só o caso de falha tem fonte explícita).
- Fusão sobre monstro que já atacou: o resultado herda `hasAttacked` para não gerar ataque extra; confirmar regra original.
- Fusões sempre colocadas face-up.
- 55 das 220 cartas do construtor de deck não existem com o mesmo nome na base de FM e não podem ser material (`UNKNOWN_CARD`).
- Yugipedia recusou acesso automatizado (HTTP 403) e a página `fmcastellmods.com/pt/guia/guardian-stars/` não existe (404); a relação de estrelas e o +500 vêm de sg4e e wallasace (este último cita Yugipedia e Fandom).

### IA da CPU (terceira etapa)

Fonte: `notes/ai-hard-mode-research.md` de krystalgamer/Yu-Gi-Oh-Forbidden-Memories-Recompiled (pesquisa sobre o executável SLUS_01411). O repositório não tem licença: só o comportamento descrito foi reproduzido, nenhum código foi copiado. Implementação pura em `src/duel/forbidden-memories/cpu-ai.ts`; `session.ts` executa as decisões.

- Parâmetros por duelista (tabela da nota): janela de cartas, limite de LP para a estratégia B, profundidade de fusão A/B, porcentagem de segurar magia, chance de ataque às cegas e distribuições A/B/C. Nenhum dos três vê cartas viradas.
- Mão (uma jogada): dano letal (Sparks, Hinotama, Final Flame, Ookazi) se o jogador não tem fileira de trás; comparação de campo pelo maior entre ATK/DEF; à frente, estratégia B com LP baixo ou sorteio A/B/C; atrás, monstro que alcança o melhor rival, depois fusão (deck com 33+ cartas), depois Dark Hole, depois A.
- Estratégias: A (melhor monstro ou cadeia de fusão; se o do campo já é o melhor, terreno que o favorece ou C), B (fundir sobre o monstro mais fraco do campo), C (armadilha, equipamento, magia ou ritual virado na fileira de trás; senão o monstro mais forte).
- Janela: a CPU enxerga as próximas cartas do deck e troca a escolhida com a primeira carta livre da mão, que volta para a posição do deck.
- Campo (uma ação por vez, reavaliada a cada ação): ativação de queimar/curar, Dark Hole e terreno pelas regras da nota; 20 monstros-muralha vão para Defesa antes dos ataques; ataques na ordem letal, alvos em Ataque do mais forte ao mais fraco com o atacante mais fraco que vence estritamente (estrelas incluídas, sem trocar no empate), alvos em Defesa, ataque às cegas, ataque direto; no fim, monstros não usados vão para Defesa, exceto 8 chefes que mantêm a posição. Atacar a partir da Defesa vira o monstro para Ataque.
- A sorte da IA usa um gerador determinístico derivado da seed da partida, do turno e do tamanho do registro, então o duelo continua reproduzível.
- Monstros virados (regra do projeto, a nota não define): a CPU baixa para cima em Ataque só quando o monstro vence algum monstro visível do jogador (estrelas incluídas) ou o campo do jogador está vazio; senão baixa virado em Defesa, sem revelar no registro. Os 8 chefes sempre entram para cima. `shouldCpuSetFaceDown` em `cpu-ai.ts`.
- Ritmo na tela: `startOpponentTurn` devolve `play` (o que a CPU jogou, sem identidade se virada) e `drawn` (estado antes da jogada); a tela mostra "escolhendo uma carta", revela a carta jogada para cima (`FMCardReveal`), anima a fusão da CPU e anuncia cada ataque. Tempos em `CPU_*_MS` no `ForbiddenMemoriesFreeDuel.tsx`.
- Legibilidade: `client/src/utils/uiScale.ts` aplica `zoom` de CSS só nas camadas de interface (HUD do duelo e escolha de rival a 120%), nunca nos canvases 3D. Dentro dessas camadas, evitar `vh`/`dvh` (crescem junto com o zoom); usar `%` ou `h-full`.
- Fora por falta de efeito no motor ou de dado: Swords of Revealing Light, Spellbinding Circle, rituais, terreno natal dos magos, limite de profundidade com deck baixo (byte 2 desconhecido por duelista) e a política de monstros virados da IA (a nota não define); a CPU usa sempre a primeira estrela.

### Star Chips, novos duelistas e seleção (quarta etapa)

- **Rank do duelo** (`src/duel/forbidden-memories/rank.ts`): mesma pontuação documentada do FM. Começa em 50; vitória por LP +2, por deck esgotado −40, por Exodia +40; dez critérios por faixa (turnos, ataques efetivos, vitórias em defesa, cartas para baixo, fusões, equipamentos, magias, armadilhas disparadas, cartas no deck, LP restantes). 90+ S-POW, 80 A, 70 B, 60 C, 50 D-POW; 40-49 D-TEC até 0-9 S-TEC. Star Chips: S=5, A=4, B=3, C=2, D=1 (POW e TEC iguais); derrota não rende.
- O contador de turnos segue o original: começa um turno atrasado (vencer no 2º turno do jogador conta 1).
- Contadores ficam em `FMMatchState.stats` (só do jogador). Desde a sexta etapa, equipamentos usados e armadilhas do jogador disparadas contam.
- **Ranking local** (`client/src/utils/fmProgress.ts`): Star Chips, vitórias/derrotas e melhor rank por oponente, no `localStorage` por apelido. Ainda não há loja; as Star Chips só pontuam.
- **Duelistas**: Simon Muran, Rex Raptor, Weevil Underwood, Mai Valentine e Pegasus, com pools "Deck" do sg4e/yugioh-fm-database (MIT) e perfis de IA da tabela de pesquisa (Pegasus enxerga cartas viradas, como no original).
- **Desvio intencional da IA**: o original faz ataque às cegas com o monstro mais forte mesmo com 0 ATK; aqui o atacante precisa de pelo menos 1000 (`CPU_BLIND_ATTACK_MIN_POWER`).
- **Seleção de oponente**: grade de retratos com painel do oponente em destaque, setas + Enter. O retrato é a arte recortada da carta-assinatura (ygoprodeck). Um arquivo próprio em `client/public/fm-portraits/<id>.png` substitui a arte, mas essa pasta não deve ir para o repositório (retratos do jogo são arte da Konami).
- **Seletor de posição**: a prévia da carta vira de costas quando "Para baixo" e deita em "Defesa".

### Loja de Star Chips, baú e deck inicial (quinta etapa)

- **Rank conferido no código decompilado** (krystalgamer, `notes/research/the-game.md` §6.1, só fatos): a tabela de dez linhas, a base 50, +2/−40/+40 e as Star Chips (tier + 1) batem com `rank.ts`. "Cartas usadas" é o cursor de compra do baralho (o equivalente a 40 − cartas restantes num deck de 40). Ajuste: "INITIATE FUSION" conta só fusões iniciadas da mão; jogar em cima de um monstro do campo é fusão de campo e não conta.
- **Preços**: `starchipCost` vem de sg4e/YGOFM-gamedata (MIT), agora exportado por `scripts/import-fm-gamedata.ts`. 600 das 722 cartas estão à venda (10 a 50000); o resto (999999 no disco) não é vendido.
- **Loja** (`shop.ts`, `FMShop.tsx`): senha de 8 dígitos como no FM, mais catálogo com busca, ordenação e filtro "posso comprar". Cada compra põe 1 cópia no baú (máx. 250 por carta). O saldo tem teto de 999999. O ranking usa as Star Chips ganhas (`earnedStarchips`), que gastar não reduz.
- **Baú e construtor**: o construtor de decks continua com o próprio catálogo e sem restrição; as cartas de FM do baú que esse catálogo ainda não tem são acrescentadas a ele (`getCatalogWithChestCards` em `client/src/utils/deckStorage.ts`), então uma carta comprada pode entrar no deck pelo construtor.
- **Deck inicial** (`starter-deck.ts`): 16+16+4+1 monstros por faixa de ATK+DEF, Dark Hole ou Raigeki, 1 terreno e 1 equipamento, sem 4ª cópia. **Aproximação**: os pesos exatos por carta não são publicados, então cada faixa usa os monstros que a loja vende (319 contra 309 no original) com pesos iguais, e os equipamentos usam os 31 que a loja vende. Os pesos dos terrenos e dos 4 equipamentos mais prováveis são os originais. É sorteado uma vez por apelido e aparece como deck pronto "Deck Inicial (Forbidden Memories)".
- **Baú inicial**: o deck inicial mais as cartas FM dos decks do Yugi e do Kaiba.

### Equipamentos, armadilhas e magias (sexta etapa)

- **Combinação** (`fusion.ts`), ordem do FM: fusão pela tabela; senão equipamento pela tabela de equipamentos do jogo (`data/fm-equips.json`, 4041 pares, sg4e/YGOFM-gamedata) dá +500 ATK/DEF (Megamorph +1000) e o equipamento é gasto; senão falha (monstro sozinho fica e a outra carta vai para o cemitério; dois monstros: o primeiro vai). Uma fusão depois de um equipamento zera o bônus (a carta é nova).
- **Equipar**: da mão, por cima de um monstro do campo (fluxo de fusão); da fileira de trás, selecionando o equipamento e clicando no monstro (ou "Ativar magia" para o primeiro que servir). O bônus é permanente.
- **Armadilhas** (ids 681-690), disparam sozinhas: House of Adhesive Tape (ATK até 500), Eatgaboon (1000), Bear Trap (1500), Invisible Wire (2000), Acid Trap Hole (3000) e Widespread Ruin (qualquer) destroem o atacante, usando a de menor limite que ainda cobre o ATK. Fake Trap é um blefe: dispara, não faz nada, e o ataque continua (como no FM). Goblin Fan devolve a queima a quem lançou; Bad Reaction to Simochi transforma a cura do rival em dano; Reverse Trap transforma o bônus de equipamento do rival em perda.
- **Magias**: valores do FM (Sparks 50, Hinotama 100, Final Flame 200, Ookazi 500, Tremendous Fire 1000; Mooyan Curry 200, Red Medicine 500, Goblin's Secret Remedy 1000, Soul of the Pure 2000, Dian Keto 5000), Raigeki, Dark Hole, Harpie's Feather Duster, Dragon Capture Jar, Crush Card (ATK impresso 1500+) e as remoções por tipo (Warrior Elimination, Eternal Rest, Stain Storm, Eradicating Aerosol, Breath of Light, Eternal Draught).
- **IA**: a busca de fusões considera equipamentos; a estratégia C equipa direto quando a fileira de trás está cheia; na fase de campo um equipamento baixado vai para o primeiro monstro em que serve; atrás no placar a ordem é remoção por tipo, Crush Card, Raigeki, armadilha (Widespread Ruin primeiro, Fake Trap por último), Dark Hole; Raigeki quando há ameaça e o jogador tem pelo menos tantos monstros; Feather Duster quando o jogador tem fileira de trás, com a porcentagem de segurar do duelista.

## Próximos passos sugeridos

- Efeitos que faltam no motor (Swords of Revealing Light, Spellbinding Circle, rituais).
- Construtor de deck dedicado às 722 cartas de FM.
- Confirmar as regras listadas em "Pendências".
