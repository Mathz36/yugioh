import type { CardInstance, DuelSessionContext, PlayerDuelState } from '../duel/duel.types.js';

function isReadyTrap(card: CardInstance | null, currentTurn: number): card is CardInstance {
  return Boolean(
    card &&
      card.isFaceDown &&
      typeof card.turnSet === 'number' &&
      card.turnSet < currentTurn
  );
}

/**
 * Triggers the first ready FM reactive trap on the opponent's field matching the action.
 */
export function consumeReadyFMReactiveTrap(
  ctx: DuelSessionContext,
  trapOwner: PlayerDuelState,
  action: 'FM_REFLECT_BURN_TRAP' | 'FM_REVERSE_HEAL_TRAP' | 'FM_REVERSE_EQUIP_TRAP'
): CardInstance | null {
  const index = trapOwner.spellTrapZones.findIndex(
    (card) => isReadyTrap(card, ctx.matchState.currentTurn) && card.data.effectDefinition?.action === action
  );
  if (index === -1) return null;

  const trap = trapOwner.spellTrapZones[index]!;
  trapOwner.spellTrapZones[index] = null;
  trap.isFaceDown = false;
  trapOwner.graveyard.push(trap);
  return trap;
}

/**
 * Checks and resolves FM attack-triggered traps (Adhesive Tape, Eatgaboon, Bear Trap,
 * Invisible Wire, Acid Trap Hole, Widespread Ruin, Fake Trap) when an attack is declared.
 */
export function resolveFMAttackTrapOnAttack(
  ctx: DuelSessionContext,
  attackingCard: CardInstance,
  attackerPlayer: PlayerDuelState,
  defenderPlayer: PlayerDuelState,
  attackerEffectiveAtk: number
): { attackerDestroyed: boolean } {
  for (let i = 0; i < defenderPlayer.spellTrapZones.length; i++) {
    const card = defenderPlayer.spellTrapZones[i];
    if (!isReadyTrap(card, ctx.matchState.currentTurn)) continue;

    const action = card.data.effectDefinition?.action;
    const trapName = card.data.namePt || card.data.name;
    const attackerName = attackingCard.data.namePt || attackingCard.data.name;

    if (action === 'FM_FAKE_TRAP') {
      defenderPlayer.spellTrapZones[i] = null;
      card.isFaceDown = false;
      defenderPlayer.graveyard.push(card);
      ctx.log(`🎭 ${trapName} disparou — era apenas um blefe! O ataque de ${attackerName} continua.`);
      ctx.recordEvent({
        actorSide: defenderPlayer.id === ctx.player1.id ? 'PLAYER' : 'BOT',
        actorName: defenderPlayer.nickname,
        actionType: 'ACTIVATE_TRAP',
        cardId: card.data.id,
        cardName: trapName,
        targetCardId: attackingCard.data.id,
        targetCardName: attackerName,
        details: { effectAction: 'FM_FAKE_TRAP', bluff: true, trapZoneIndex: i },
        message: `${defenderPlayer.nickname} disparou ${trapName} (blefe) contra ${attackerName}.`,
      });
      return { attackerDestroyed: false };
    }

    if (action === 'FM_ATTACK_TRAP') {
      const maxAtk = Number(card.data.effectDefinition?.maxAtk ?? 0);
      if (attackerEffectiveAtk <= maxAtk) {
        defenderPlayer.spellTrapZones[i] = null;
        card.isFaceDown = false;
        defenderPlayer.graveyard.push(card);

        const zoneIdx = attackerPlayer.monsterZones.findIndex((m) => m?.uid === attackingCard.uid);
        if (zoneIdx !== -1) {
          attackerPlayer.monsterZones[zoneIdx] = null;
          attackingCard.isFaceDown = false;
          attackingCard.tempAtkBoost = 0;
          attackingCard.tempDefBoost = 0;
          attackingCard.equippedCards = [];
          attackerPlayer.graveyard.push(attackingCard);
        }

        ctx.log(`🪤 ARMADILHA! ${trapName} disparou e destruiu ${attackerName} (ATK ${attackerEffectiveAtk})!`);
        ctx.recordEvent({
          actorSide: defenderPlayer.id === ctx.player1.id ? 'PLAYER' : 'BOT',
          actorName: defenderPlayer.nickname,
          actionType: 'ACTIVATE_TRAP',
          cardId: card.data.id,
          cardName: trapName,
          targetCardId: attackingCard.data.id,
          targetCardName: attackerName,
          details: {
            effectAction: 'FM_ATTACK_TRAP',
            maxAtk,
            destroyedAttackerAtk: attackerEffectiveAtk,
            trapZoneIndex: i,
          },
          message: `${defenderPlayer.nickname} ativou ${trapName} e destruiu ${attackerName} (ATK ${attackerEffectiveAtk}).`,
        });
        return { attackerDestroyed: true };
      }
    }
  }

  return { attackerDestroyed: false };
}
