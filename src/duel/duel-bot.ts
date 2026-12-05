import { DuelMatchSession } from './duel-match-session.js';
import { CardInstance } from './duel-types.js';

/** Default pacing delay (ms) between consecutive AI bot actions for human readability. */
export const BOT_ACTION_DELAY_MS = 2000;

export interface BotDestroyedCardHint {
  uid: string;
  zoneIndex: number;
  name: string;
  namePt?: string;
}

export interface BotSpellTrapActionResult {
  kind: 'ACTIVATE_SPELL' | 'SET_TRAP';
  card: CardInstance;
  action: string;
  zoneIndex?: number;
  destroyedOpponentMonsters: BotDestroyedCardHint[];
  destroyedBotMonsters: BotDestroyedCardHint[];
  destroyedOpponentSpellTraps: BotDestroyedCardHint[];
  cardsDrawn?: number;
  lpGained?: number;
  damageDealt?: number;
}

export class DuelBot {
  /**
   * Executes a full AI bot turn automatically:
   * 1. Evaluates hand, activates tactical Spells, sets Traps, and summons the strongest possible monster (Main Phase 1)
   * 2. Transitions to Battle Phase and attacks optimal targets or direct attacks
   * 3. Transitions to Main Phase 2 / End Phase
   */
  public static executeTurn(session: DuelMatchSession): void {
    if (session.matchState.isGameOver) return;

    const bot = session.getActivePlayer();

    // Ensure we are in MAIN1
    if (session.matchState.phase !== 'MAIN1') {
      session.matchState.phase = 'MAIN1';
    }

    // 1a. Main Phase 1: Evaluate and play Spells/Traps before summoning
    this.evaluateAndPlaySpellsAndTraps(session);
    if (session.matchState.isGameOver) return;

    // 1b. Main Phase 1: Try to Summon
    if (!bot.hasNormalSummonedThisTurn) {
      this.evaluateAndSummon(session);
    }

    // 1c. Re-evaluate Spells/Traps after Pot of Greed draws or post-summon state
    this.evaluateAndPlaySpellsAndTraps(session);
    if (session.matchState.isGameOver) return;

    // 2. Battle Phase
    const currentPhase = session.nextPhase();

    if (currentPhase === 'BATTLE') {
      this.executeAttacks(session);
    }

    // 3. End Turn
    session.nextPhase(); // Move to MAIN2
    session.nextPhase(); // End turn, passing back to user
  }

  /**
   * Executes a SINGLE tactical Spell activation or Trap set action for the active Bot player,
   * returning rich metadata so the UI can animate, notify, and wait BOT_ACTION_DELAY_MS (2s)
   * between every individual action. Returns null when no further Spell/Trap actions apply.
   */
  public static evaluateNextSpellOrTrapAction(
    session: DuelMatchSession
  ): BotSpellTrapActionResult | null {
    if (session.matchState.isGameOver) return null;
    if (session.matchState.phase !== 'MAIN1' && session.matchState.phase !== 'MAIN2') return null;

    const bot = session.getActivePlayer();
    const opponent = session.getOpponentPlayer();

    const executeTrackedSpell = (
      card: CardInstance,
      fallbackAction: string,
      targetUids?: string[]
    ): BotSpellTrapActionResult | null => {
      const prevBotMonsters: (BotDestroyedCardHint | null)[] = bot.monsterZones.map((m, idx) =>
        m ? { uid: m.uid, zoneIndex: idx, name: m.data.name, namePt: m.data.namePt } : null
      );
      const prevOppMonsters: (BotDestroyedCardHint | null)[] = opponent.monsterZones.map((m, idx) =>
        m ? { uid: m.uid, zoneIndex: idx, name: m.data.name, namePt: m.data.namePt } : null
      );
      const prevOppSpellTraps: (BotDestroyedCardHint | null)[] = opponent.spellTrapZones.map(
        (st, idx) =>
          st ? { uid: st.uid, zoneIndex: idx, name: st.data.name, namePt: st.data.namePt } : null
      );
      const prevBotLp = bot.lifePoints;
      const prevOppLp = opponent.lifePoints;
      const prevBotDeckLen = bot.deck.length;

      const activated = session.activateSpell(card.uid, undefined, targetUids);
      if (!activated) return null;

      const destroyedBotMonsters = prevBotMonsters.filter(
        (item): item is BotDestroyedCardHint =>
          item !== null && !bot.monsterZones.some((m) => m?.uid === item.uid)
      );
      const destroyedOpponentMonsters = prevOppMonsters.filter(
        (item): item is BotDestroyedCardHint =>
          item !== null && !opponent.monsterZones.some((m) => m?.uid === item.uid)
      );
      const destroyedOpponentSpellTraps = prevOppSpellTraps.filter(
        (item): item is BotDestroyedCardHint =>
          item !== null && !opponent.spellTrapZones.some((st) => st?.uid === item.uid)
      );

      const cardsDrawn = Math.max(0, prevBotDeckLen - bot.deck.length);
      const lpGained = Math.max(0, bot.lifePoints - prevBotLp);
      const damageDealt = Math.max(0, prevOppLp - opponent.lifePoints);

      return {
        kind: 'ACTIVATE_SPELL',
        card,
        action: card.data.effectDefinition?.action || fallbackAction,
        destroyedOpponentMonsters,
        destroyedBotMonsters,
        destroyedOpponentSpellTraps,
        cardsDrawn: cardsDrawn > 0 ? cardsDrawn : undefined,
        lpGained: lpGained > 0 ? lpGained : undefined,
        damageDealt: damageDealt > 0 ? damageDealt : undefined,
      };
    };

    // 1. Activate Pot of Greed (DRAW_CARDS) first to maximize options
    const potCard = bot.hand.find(
      (c) =>
        c.data.effectDefinition?.action === 'DRAW_CARDS' ||
        c.data.id === '55144522'
    );
    const drawCount = Number(potCard?.data.effectDefinition?.value ?? 2);
    if (potCard && bot.deck.length >= drawCount) {
      return executeTrackedSpell(potCard, 'DRAW_CARDS');
    }

    // 2. Check Dark Hole (DESTROY_ALL_MONSTERS): use if opponent has more monsters OR a stronger monster than bot
    const darkHoleCard = bot.hand.find(
      (c) =>
        c.data.effectDefinition?.action === 'DESTROY_ALL_MONSTERS' ||
        c.data.id === '53129443'
    );
    if (darkHoleCard) {
      const botMonsters = bot.monsterZones.filter((m): m is CardInstance => m !== null);
      const oppMonsters = opponent.monsterZones.filter((m): m is CardInstance => m !== null);
      const maxBotAtk = botMonsters.reduce(
        (max, m) => Math.max(max, session.getEffectiveAttack(m, bot, opponent)),
        0
      );
      const maxOppAtk = oppMonsters.reduce(
        (max, m) => Math.max(max, m.isFaceDown ? 0 : session.getEffectiveAttack(m, opponent, bot)),
        0
      );

      if (oppMonsters.length > 0 && (oppMonsters.length > botMonsters.length || maxOppAtk > maxBotAtk)) {
        return executeTrackedSpell(darkHoleCard, 'DESTROY_ALL_MONSTERS');
      }
    }

    // 3. Check Fissure (DESTROY_LOWEST_ATK_MONSTER): use if opponent has at least 1 face-up monster
    const fissureCard = bot.hand.find(
      (c) =>
        c.data.effectDefinition?.action === 'DESTROY_LOWEST_ATK_MONSTER' ||
        c.data.id === '66788016'
    );
    if (fissureCard) {
      const oppFaceUpMonsters = opponent.monsterZones.filter(
        (m): m is CardInstance => m !== null && !m.isFaceDown
      );
      if (oppFaceUpMonsters.length > 0) {
        return executeTrackedSpell(fissureCard, 'DESTROY_LOWEST_ATK_MONSTER');
      }
    }

    // 4. Check Raigeki (DESTROY_OPPONENT_MONSTERS): use whenever opponent controls any monster
    const raigekiCard = bot.hand.find(
      (c) =>
        c.data.effectDefinition?.action === 'DESTROY_ALL_OPPONENT_MONSTERS' ||
        c.data.effectDefinition?.action === 'DESTROY_OPPONENT_MONSTERS' ||
        c.data.id === '12580477'
    );
    if (raigekiCard) {
      const oppMonsters = opponent.monsterZones.filter((m) => m !== null);
      if (oppMonsters.length > 0) {
        return executeTrackedSpell(raigekiCard, 'DESTROY_OPPONENT_MONSTERS');
      }
    }

    // 5. Check LP-Gain Spells (e.g., Dian Keto)
    const healCard = bot.hand.find(
      (c) => c.data.effectDefinition?.action === 'GAIN_LP'
    );
    if (healCard) {
      return executeTrackedSpell(healCard, 'GAIN_LP');
    }

    // 6. Check Direct Burn Spells (e.g., Sparks, Hinotama, Raimei, Final Flame, Ookazi)
    const burnCard = bot.hand.find(
      (c) => c.data.effectDefinition?.action === 'INFLICT_DAMAGE'
    );
    if (burnCard) {
      return executeTrackedSpell(burnCard, 'INFLICT_DAMAGE');
    }

    // 7. Check Spell/Trap Removal Spells (e.g., De-Spell)
    const removalCard = bot.hand.find(
      (c) => c.data.effectDefinition?.action === 'DESTROY_SPELL_TRAP'
    );
    if (removalCard) {
      const targetSt = opponent.spellTrapZones.find((st): st is CardInstance => st !== null);
      if (targetSt) {
        return executeTrackedSpell(removalCard, 'DESTROY_SPELL_TRAP', [targetSt.uid]);
      }
    }

    // 8. Set ONE Trap card (e.g., Trap Hole, Mirror Force, Waboku, Reinforcements, Castle Walls)
    const emptyStZone = bot.spellTrapZones.findIndex((z) => z === null);
    if (emptyStZone !== -1) {
      const trapCard = bot.hand.find((c) => {
        const typeLower = (c.data.type || '').toLowerCase();
        return (
          c.data.effectDefinition?.action === 'TRAP_TRIGGER_ON_SUMMON' ||
          c.data.effectDefinition?.action === 'TRIGGER_MIRROR_FORCE' ||
          c.data.effectDefinition?.action === 'TRIGGER_ON_ATTACK_MIRROR_FORCE' ||
          c.data.effectDefinition?.action === 'MIRROR_FORCE' ||
          c.data.effectDefinition?.action === 'WABOKU_SHIELD' ||
          c.data.effectDefinition?.action === 'PREVENT_BATTLE_DAMAGE_TURN' ||
          c.data.effectDefinition?.action === 'WABOKU' ||
          c.data.effectDefinition?.action === 'BOOST_ATK_TRAP' ||
          c.data.effectDefinition?.action === 'BOOST_DEF_TRAP' ||
          typeLower.includes('trap') ||
          typeLower.includes('armadilha')
        );
      });

      if (trapCard && session.setSpellTrap(trapCard.uid, emptyStZone)) {
        return {
          kind: 'SET_TRAP',
          card: trapCard,
          action: trapCard.data.effectDefinition?.action || 'SET_TRAP',
          zoneIndex: emptyStZone,
          destroyedOpponentMonsters: [],
          destroyedBotMonsters: [],
          destroyedOpponentSpellTraps: [],
        };
      }
    }

    return null;
  }

  /**
   * Evaluates and plays all available tactical Spells and sets Traps during Main Phase
   * synchronously (delegating to evaluateNextSpellOrTrapAction).
   */
  public static evaluateAndPlaySpellsAndTraps(session: DuelMatchSession): BotSpellTrapActionResult[] {
    const executed: BotSpellTrapActionResult[] = [];
    const maxActions = 20;

    for (let i = 0; i < maxActions; i++) {
      const next = this.evaluateNextSpellOrTrapAction(session);
      if (!next) break;
      executed.push(next);
      if (session.matchState.isGameOver) break;
    }

    return executed;
  }

  /**
   * Checks if the defending player has a ready Trap Hole when a monster is Normal Summoned face-up,
   * and activates it automatically ONLY if the defender is the AI Bot (player2).
   * For the human player, DuelBot must NEVER auto-activate actions.
   */
  public static tryActivateTrapHoleOnSummon(
    session: DuelMatchSession,
    defenderPlayerId: string,
    summonedZoneIndex: number
  ): boolean {
    // Only auto-execute for the AI Bot. Never auto-execute for human players.
    if (defenderPlayerId !== session.player2.id) {
      return false;
    }

    const attackerPlayer = session.player1;
    const summonedMonster = attackerPlayer.monsterZones[summonedZoneIndex];
    if (!summonedMonster || summonedMonster.isFaceDown) return false;

    const check = session.canActivateTrapHole(summonedMonster, defenderPlayerId);
    if (check.canActivate && check.trapZoneIndex !== -1) {
      return session.activateTrapHole(defenderPlayerId, check.trapZoneIndex, summonedZoneIndex);
    }
    return false;
  }

  /**
   * Clean query method to check if a player has any valid Trap reaction (e.g. Trap Hole)
   * in response to an opponent's face-up Normal Summon.
   * Purely returns query status; does NOT execute the trap automatically.
   */
  public static checkPlayerReactionOnSummon(
    session: DuelMatchSession,
    playerId: string,
    summonedMonsterZoneIndex: number
  ): { canActivate: boolean; trapZoneIndex: number; card?: CardInstance | null } {
    const reactingPlayer = session.player1.id === playerId ? session.player1 : session.player2;
    const opponentPlayer = session.player1.id === playerId ? session.player2 : session.player1;

    if (summonedMonsterZoneIndex < 0 || summonedMonsterZoneIndex >= opponentPlayer.monsterZones.length) {
      return { canActivate: false, trapZoneIndex: -1 };
    }

    const summonedMonster = opponentPlayer.monsterZones[summonedMonsterZoneIndex];
    if (!summonedMonster || summonedMonster.isFaceDown) {
      return { canActivate: false, trapZoneIndex: -1 };
    }

    const check = session.canActivateTrapHole(summonedMonster, playerId);
    if (check.canActivate && check.trapZoneIndex !== -1) {
      return {
        canActivate: true,
        trapZoneIndex: check.trapZoneIndex,
        card: reactingPlayer.spellTrapZones[check.trapZoneIndex] ?? null,
      };
    }

    return { canActivate: false, trapZoneIndex: -1 };
  }

  /**
   * Checks if the defending player has a ready Mirror Force when an attack is declared,
   * and activates it automatically ONLY if the defender is the AI Bot (player2).
   */
  public static tryActivateMirrorForceOnAttack(
    session: DuelMatchSession,
    defenderPlayerId: string
  ): { activated: boolean; destroyedUids: string[] } {
    // Only auto-execute for the AI Bot. Never auto-execute for human players.
    if (defenderPlayerId !== session.player2.id) {
      return { activated: false, destroyedUids: [] };
    }

    const check = session.canActivateMirrorForce(defenderPlayerId);
    if (check.canActivate && check.trapZoneIndex !== -1) {
      const attacker = session.player1;
      const attackMonsters = attacker.monsterZones.filter(
        (m): m is CardInstance => m !== null && m.position === 'ATTACK'
      );
      const destroyedUids = attackMonsters.map((m) => m.uid);

      const success = session.activateMirrorForce(defenderPlayerId, check.trapZoneIndex);
      return { activated: success, destroyedUids };
    }
    return { activated: false, destroyedUids: [] };
  }

  /**
   * Evaluates whether the AI Bot (player2) should activate a ready Waboku in response to an incoming attack.
   */
  public static shouldBotActivateWaboku(
    session: DuelMatchSession,
    attackerZoneIndex: number,
    targetZoneIndex: number | null
  ): { shouldActivate: boolean; trapZoneIndex: number; trapCard?: CardInstance } {
    const bot = session.player2;
    const player = session.player1;
    if (session.isWabokuActiveForPlayerId === bot.id) {
      return { shouldActivate: false, trapZoneIndex: -1 };
    }
    const check = session.canActivateWaboku(bot.id);
    if (!check.canActivate || check.trapZoneIndex === -1) {
      return { shouldActivate: false, trapZoneIndex: -1 };
    }
    const attacker = player.monsterZones[attackerZoneIndex];
    if (!attacker) return { shouldActivate: false, trapZoneIndex: -1 };
    const atkEff = session.getEffectiveAttack(attacker, player, bot);

    if (targetZoneIndex === null) {
      const worthBlocking = atkEff >= 1000 || atkEff >= bot.lifePoints;
      return worthBlocking
        ? {
            shouldActivate: true,
            trapZoneIndex: check.trapZoneIndex,
            trapCard: bot.spellTrapZones[check.trapZoneIndex] ?? undefined,
          }
        : { shouldActivate: false, trapZoneIndex: -1 };
    }

    const defender = bot.monsterZones[targetZoneIndex];
    if (!defender) return { shouldActivate: false, trapZoneIndex: -1 };
    const wouldDestroy =
      defender.position === 'ATTACK'
        ? atkEff >= session.getEffectiveAttack(defender, bot, player)
        : atkEff > session.getEffectiveDefense(defender);
    return wouldDestroy
      ? {
          shouldActivate: true,
          trapZoneIndex: check.trapZoneIndex,
          trapCard: bot.spellTrapZones[check.trapZoneIndex] ?? undefined,
        }
      : { shouldActivate: false, trapZoneIndex: -1 };
  }

  /**
   * Evaluates whether the AI Bot (player2) should activate Reinforcements or Castle Walls on its attacked face-up monster.
   */
  public static findBotBoostTrapReaction(
    session: DuelMatchSession,
    attackerZoneIndex: number,
    targetZoneIndex: number | null
  ): {
    shouldActivate: boolean;
    action?: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP';
    trapCard?: CardInstance;
    targetMonster?: CardInstance;
    boost?: number;
  } {
    if (targetZoneIndex === null) return { shouldActivate: false };
    const bot = session.player2;
    const player = session.player1;
    const attacker = player.monsterZones[attackerZoneIndex];
    const defender = bot.monsterZones[targetZoneIndex];
    if (!attacker || !defender || defender.isFaceDown) return { shouldActivate: false };

    const atkEff = session.getEffectiveAttack(attacker, player, bot);

    if (defender.position === 'ATTACK') {
      const check = session.canActivateBoostTrap(bot.id, 'BOOST_ATK_TRAP');
      if (check.canActivate && check.card) {
        const boost = Number(check.card.data.effectDefinition?.value ?? 500);
        const defAtk = session.getEffectiveAttack(defender, bot, player);
        if (atkEff >= defAtk && defAtk + boost >= atkEff) {
          return {
            shouldActivate: true,
            action: 'BOOST_ATK_TRAP',
            trapCard: check.card,
            targetMonster: defender,
            boost,
          };
        }
      }
    } else if (defender.position === 'DEFENSE') {
      const check = session.canActivateBoostTrap(bot.id, 'BOOST_DEF_TRAP');
      if (check.canActivate && check.card) {
        const boost = Number(check.card.data.effectDefinition?.value ?? 500);
        const defVal = session.getEffectiveDefense(defender);
        if (atkEff > defVal && defVal + boost >= atkEff) {
          return {
            shouldActivate: true,
            action: 'BOOST_DEF_TRAP',
            trapCard: check.card,
            targetMonster: defender,
            boost,
          };
        }
      }
    }

    return { shouldActivate: false };
  }

  public static evaluateAndSummon(session: DuelMatchSession): { summonedCard: CardInstance; zoneIndex: number } | null {
    const bot = session.getActivePlayer();

    // Find empty monster zone
    const emptyZoneIndex = bot.monsterZones.findIndex((z) => z === null);

    // Count available monsters on bot's field for tribute
    const currentMonstersOnField = bot.monsterZones
      .map((m, idx) => ({ card: m, index: idx }))
      .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

    // Filter only monster cards and sort hand by attack descending
    const summonableCards = bot.hand
      .filter((c) => {
        const typeLower = (c.data.type || '').toLowerCase();
        const isSpellOrTrap =
          typeLower.includes('spell') ||
          typeLower.includes('mágica') ||
          typeLower.includes('trap') ||
          typeLower.includes('armadilha');
        return !isSpellOrTrap && c.data.level >= 1;
      })
      .sort((a, b) => b.data.attack - a.data.attack);

    // Prioritize highest level/attack we can legally afford
    for (const card of summonableCards) {
      if (card.data.level >= 1 && card.data.level <= 4 && emptyZoneIndex !== -1) {
        // Direct summon, 0 tributes needed
        const isFlipMonster = card.data.effectType === 'FLIP';
        const position = isFlipMonster ? 'DEFENSE' : 'ATTACK';
        const isFaceDown = isFlipMonster;

        const success = session.normalSummon(card.uid, emptyZoneIndex, position, [], isFaceDown);
        if (success) {
          return { summonedCard: card, zoneIndex: emptyZoneIndex };
        }
      } else if (card.data.level >= 5 && card.data.level <= 6 && currentMonstersOnField.length >= 1) {
        // 1 tribute needed: pick weakest monster on field to sacrifice
        const sortedTributes = [...currentMonstersOnField].sort(
          (a, b) => a.card.data.attack - b.card.data.attack
        );
        const sacrifice = sortedTributes[0];
        const targetZone = emptyZoneIndex !== -1 ? emptyZoneIndex : sacrifice.index;
        const success = session.normalSummon(card.uid, targetZone, 'ATTACK', [sacrifice.index]);
        if (success) {
          return { summonedCard: card, zoneIndex: targetZone };
        }
      } else if (card.data.level >= 7 && currentMonstersOnField.length >= 2) {
        // 2 tributes needed: pick 2 weakest monsters on field
        const sortedTributes = [...currentMonstersOnField].sort(
          (a, b) => a.card.data.attack - b.card.data.attack
        );
        const sacrifices = [sortedTributes[0].index, sortedTributes[1].index];
        const targetZone = emptyZoneIndex !== -1 ? emptyZoneIndex : sacrifices[0];
        const success = session.normalSummon(card.uid, targetZone, 'ATTACK', sacrifices);
        if (success) {
          return { summonedCard: card, zoneIndex: targetZone };
        }
      }
    }

    return null;
  }

  public static executeAttacks(session: DuelMatchSession): void {
    const bot = session.getActivePlayer();
    const opponent = session.getOpponentPlayer();

    // Collect bot monsters that can declare an attack (only if not summoned on the current turn)
    const botAttackers = bot.monsterZones
      .map((m, idx) => ({ card: m, index: idx }))
      .filter(
        (item): item is { card: CardInstance; index: number } =>
          item.card !== null &&
          item.card.position === 'ATTACK' &&
          !item.card.hasAttacked &&
          item.card.turnSummoned !== session.matchState.currentTurn
      )
      .sort(
        (a, b) =>
          session.getEffectiveAttack(b.card, bot, opponent) -
          session.getEffectiveAttack(a.card, bot, opponent)
      );

    for (const attacker of botAttackers) {
      if (session.matchState.isGameOver) break;

      const attackerAtk = session.getEffectiveAttack(attacker.card, bot, opponent);
      const opponentMonsters = opponent.monsterZones
        .map((m, idx) => ({ card: m, index: idx }))
        .filter((item): item is { card: CardInstance; index: number } => item.card !== null);

      if (opponentMonsters.length === 0) {
        // Field is empty: Direct Attack!
        session.declareAttack(attacker.index, null);
      } else {
        // Find best target to destroy with favorable exchange
        const vulnerableTarget = opponentMonsters.find(
          (target) =>
            (target.card.position === 'ATTACK' && attackerAtk > session.getEffectiveAttack(target.card, opponent, bot)) ||
            (target.card.position === 'DEFENSE' && attackerAtk > session.getEffectiveDefense(target.card))
        );

        if (vulnerableTarget) {
          session.declareAttack(attacker.index, vulnerableTarget.index);
        }
      }
    }
  }
}


