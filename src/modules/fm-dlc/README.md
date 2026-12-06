# Forbidden Memories DLC

Modo separado do jogo principal, acessível pelo menu em **Forbidden Memories · DLC**. A ideia é ficar o mais perto possível do Forbidden Memories original sem mexer nas regras, no Free Duel nem nos decks do jogo principal: motor próprio (`src/modules/fm-dlc/`), telas próprias (`client/src/modules/fm-dlc/`) e saves próprios no `localStorage` (`ygo_fm_dlc_progress_<apelido>` e `ygo_fm_dlc_decks_<apelido>`). Do jogo principal ela usa só a arena 3D (`DuelArena3D`, sem alterações) e os sons.

## O que tem

- **16 duelistas**, na ordem do jogo: Simon Muran, Teana, Jono, Seto, Heishin, Rex Raptor, Weevil, Mai, Bandit Keith, Shadi, Yami Bakura, Pegasus, Isis, Kaiba, Mage Soldier e Ocean Mage. Cada um tem o pool de deck e os três pools de drop do jogo.
- **Regras do FM**: 8000 LP, uma jogada por turno, fusões em cadeia pela tabela do jogo (722 cartas, 25.146 pares; as regras de "fêmea", "pássaro" etc. já estão nela, carta a carta), Guardian Stars (+500 só em combate), terrenos, equipamentos (tabela de 4041 pares; +500, Megamorph +1000), as 10 armadilhas e as magias de dano, cura e remoção com os valores originais.
- **CPU** que segue o comportamento da IA original descrito em krystalgamer/Yu-Gi-Oh-Forbidden-Memories-Recompiled (`notes/ai-hard-mode-research.md`), com o perfil de cada duelista (janela de cartas, estratégias A/B/C, ataque às cegas, quem lê cartas viradas). Só fatos; nenhum código foi copiado (o repositório não tem licença).
- **Rank e Star Chips**: pontuação do FM (S a D, POW/TEC). A vitória rende Star Chips (S=5 … D=1) e **uma carta do rival**, sorteada do pool SA-POW, BCD ou SA-TEC com os pesos originais (de 2048).
- **Baú e decks**: o jogador começa só com um deck inicial aleatório de 40 cartas no estilo do FM. Cartas novas entram por vitória ou pela loja (senha de 8 dígitos ou catálogo, preços originais). Os decks têm **exatamente 40 cartas**, até 3 cópias e só cartas do baú.

## Dados

Os arquivos em `data/` vêm de [sg4e/YGOFM-gamedata](https://github.com/sg4e/YGOFM-gamedata) (MIT; licença em `data/LICENSE-YGOFM-gamedata.txt`), exportados por `scripts/import-fm-dlc-gamedata.ts`: cartas (com preço em Star Chips), fusões, equipamentos e pools de drop. Nenhuma imagem, música ou arquivo do jogo foi incluído; as imagens das cartas vêm do ygoprodeck pela senha, como no resto do projeto. O deck inicial é uma aproximação documentada em `starter-deck.ts` (os pesos exatos por carta não são públicos).

## Diferenças do jogo principal

A DLC duplica de propósito a base de dados do FM (que o Free Duel principal também usa) para que mudanças de um lado não quebrem o outro. Ela não toca em `DuelMatchSession`, `DuelBot`, no construtor de decks nem no Supabase.
