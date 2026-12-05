import { CardData } from '@duel/duel-types';

export type SpellTrapActor = 'PLAYER' | 'BOT';
export type SpellTrapNotificationKind =
  | 'ACTIVATE_SPELL'
  | 'ACTIVATE_TRAP'
  | 'SET_SPELL'
  | 'SET_TRAP'
  | 'HAND_TRIGGER';

export interface SpellTrapNotificationInput {
  actor: SpellTrapActor;
  actorName: string;
  card: CardData;
  kind: SpellTrapNotificationKind;
  action?: string;
  languagePt: boolean;
  destroyedNames?: string[];
  returnedNames?: string[];
  targetMonsterName?: string;
  value?: number;
  cardsDrawn?: number;
}

export interface SpellTrapNotificationPayload {
  cardName: string;
  cardImage?: string;
  badge: string;
  ownerLabel: string;
  isOpponent: boolean;
  description: string;
  toastText: string;
}

/**
 * Formats a consistent, human-readable ActionBanner + toast payload for EVERY Spell,
 * Trap, and hand-trigger effect activation or set action (for both Player and Bot).
 * Guarantees that opponent face-down set cards never leak their secret identity.
 */
export function buildSpellTrapNotification(
  input: SpellTrapNotificationInput
): SpellTrapNotificationPayload {
  const {
    actor,
    actorName,
    card,
    kind,
    languagePt,
    destroyedNames = [],
    returnedNames = [],
    targetMonsterName,
    value,
    cardsDrawn,
  } = input;

  const isOpponent = actor === 'BOT';
  const ownerLabel = isOpponent ? 'BOT' : languagePt ? 'VOCÊ' : 'YOU';
  const resolvedName = languagePt && card.namePt ? card.namePt : card.name;
  const action = input.action ?? card.effectDefinition?.action ?? '';

  // Face-down Set actions (never expose Bot card name or face image!)
  if (kind === 'SET_SPELL' || kind === 'SET_TRAP') {
    const isTrap = kind === 'SET_TRAP';
    const badge = isOpponent
      ? languagePt
        ? 'OCULTA'
        : 'SET'
      : isTrap
      ? languagePt
        ? 'ARMADILHA'
        : 'TRAP'
      : languagePt
      ? 'MAGIA'
      : 'SPELL';

    if (isOpponent) {
      const hiddenTitle = languagePt ? 'Carta Oculta' : 'Face-Down Card';
      const description = languagePt
        ? `${actorName} baixou uma carta oculta na Zona de Magia/Armadilha.`
        : `${actorName} set a face-down card in the Spell/Trap Zone.`;
      return {
        cardName: hiddenTitle,
        cardImage: undefined,
        badge,
        ownerLabel,
        isOpponent: true,
        description,
        toastText: description,
      };
    }

    const typeLabel = isTrap
      ? languagePt
        ? 'Armadilha'
        : 'Trap'
      : languagePt
      ? 'Mágica'
      : 'Spell';
    const description = languagePt
      ? `Carta ${typeLabel} baixada virada para baixo na zona.`
      : `${typeLabel} card set face-down in the zone.`;
    return {
      cardName: resolvedName,
      cardImage: card.imageUrl,
      badge,
      ownerLabel,
      isOpponent: false,
      description,
      toastText: languagePt
        ? `${resolvedName} baixada virada para baixo!`
        : `${resolvedName} set face-down!`,
    };
  }

  const badge =
    kind === 'HAND_TRIGGER'
      ? languagePt
        ? 'EFEITO'
        : 'EFFECT'
      : kind === 'ACTIVATE_TRAP'
      ? languagePt
        ? 'ARMADILHA'
        : 'TRAP'
      : languagePt
      ? 'MAGIA'
      : 'SPELL';

  const subjectPt = isOpponent ? actorName : 'Você';
  const subjectEn = isOpponent ? actorName : 'You';
  const joinedDestroyed = destroyedNames.join(', ');
  const joinedReturned = returnedNames.join(', ');

  let description: string;

  switch (action) {
    case 'DRAW_CARDS': {
      const count = cardsDrawn ?? Number(card.effectDefinition?.value ?? 2);
      description = languagePt
        ? `${subjectPt} comprou ${count} carta(s) do Deck!`
        : `${subjectEn} drew ${count} card(s) from the Deck!`;
      break;
    }

    case 'DESTROY_ALL_MONSTERS': {
      description =
        destroyedNames.length > 0
          ? languagePt
            ? `O vórtice dimensional destruiu todos os monstros no campo (${joinedDestroyed})!`
            : `The dimensional vortex destroyed all monsters on the field (${joinedDestroyed})!`
          : languagePt
          ? 'O vórtice dimensional destruiu todos os monstros no campo!'
          : 'The dimensional vortex destroyed all monsters on the field!';
      break;
    }

    case 'DESTROY_OPPONENT_MONSTERS':
    case 'DESTROY_ALL_OPPONENT_MONSTERS':
    case 'RAIGEKI': {
      description =
        destroyedNames.length > 0
          ? languagePt
            ? isOpponent
              ? `Relâmpagos celestiais destruíram seus monstros (${joinedDestroyed})!`
              : `Relâmpagos celestiais destruíram os monstros do oponente (${joinedDestroyed})!`
            : isOpponent
            ? `Heavenly lightning destroyed your monsters (${joinedDestroyed})!`
            : `Heavenly lightning destroyed opponent's monsters (${joinedDestroyed})!`
          : languagePt
          ? 'Relâmpagos celestiais atingiram o campo, mas nenhum monstro foi destruído.'
          : 'Heavenly lightning struck the field, but no monsters were destroyed.';
      break;
    }

    case 'DESTROY_LOWEST_ATK_MONSTER': {
      description =
        destroyedNames.length > 0
          ? languagePt
            ? `Abriu uma fenda no solo e destruiu ${joinedDestroyed} (menor ATK)!`
            : `Opened a fissure and destroyed ${joinedDestroyed} (lowest ATK)!`
          : languagePt
          ? 'Não havia monstros com a face para cima para destruir.'
          : 'There were no face-up monsters to destroy.';
      break;
    }

    case 'DESTROY_MONSTER': {
      description =
        destroyedNames.length > 0
          ? languagePt
            ? `Destruiu ${joinedDestroyed} no campo!`
            : `Destroyed ${joinedDestroyed} on the field!`
          : languagePt
          ? 'Nenhum monstro alvo foi destruído.'
          : 'No target monster was destroyed.';
      break;
    }

    case 'RETURN_TO_HAND': {
      description =
        returnedNames.length > 0
          ? languagePt
            ? `Devolveu ${joinedReturned} para a mão!`
            : `Returned ${joinedReturned} to the hand!`
          : languagePt
          ? 'Nenhum monstro foi devolvido à mão.'
          : 'No monster was returned to the hand.';
      break;
    }

    case 'DESTROY_SPELL_TRAP': {
      description =
        destroyedNames.length > 0
          ? languagePt
            ? `Destruiu a carta de Magia/Armadilha: ${joinedDestroyed}!`
            : `Destroyed Spell/Trap card: ${joinedDestroyed}!`
          : languagePt
          ? 'Nenhuma Magia ou Armadilha foi destruída.'
          : 'No Spell or Trap card was destroyed.';
      break;
    }

    case 'GAIN_LP': {
      const amount = value ?? Number(card.effectDefinition?.value ?? 1000);
      description = languagePt
        ? `${subjectPt} recuperou +${amount} Pontos de Vida!`
        : `${subjectEn} gained +${amount} Life Points!`;
      break;
    }

    case 'INFLICT_DAMAGE': {
      const amount = value ?? Number(card.effectDefinition?.value ?? 500);
      description = languagePt
        ? isOpponent
          ? `Causou ${amount} de dano direto aos seus Pontos de Vida!`
          : `Causou ${amount} de dano direto aos LPs do oponente!`
        : isOpponent
        ? `Inflicted ${amount} direct damage to your Life Points!`
        : `Inflicted ${amount} direct damage to opponent's LP!`;
      break;
    }

    case 'TRAP_TRIGGER_ON_SUMMON':
    case 'DESTROY_SUMMONED_MONSTER': {
      const victim = targetMonsterName || joinedDestroyed;
      description = victim
        ? languagePt
          ? `${victim} caiu no ${resolvedName} e foi destruído!`
          : `${victim} fell into ${resolvedName} and was destroyed!`
        : languagePt
        ? 'O monstro recém-invocado foi destruído!'
        : 'The newly summoned monster was destroyed!';
      break;
    }

    case 'TRIGGER_MIRROR_FORCE':
    case 'TRIGGER_ON_ATTACK_MIRROR_FORCE':
    case 'DESTROY_ATTACK_POSITION_MONSTERS':
    case 'DESTROY_ALL_ATTACK_POSITION_MONSTERS':
    case 'MIRROR_FORCE': {
      description =
        destroyedNames.length > 0
          ? languagePt
            ? `O ataque foi refletido! Monstros em ataque destruídos: ${joinedDestroyed}.`
            : `Attack reflected! Attack-position monsters destroyed: ${joinedDestroyed}.`
          : languagePt
          ? 'O ataque foi refletido e todos os monstros em Posição de Ataque foram destruídos!'
          : 'The attack was reflected and all Attack Position monsters were destroyed!';
      break;
    }

    case 'WABOKU_SHIELD':
    case 'PREVENT_BATTLE_DAMAGE_TURN':
    case 'PREVENT_BATTLE_DAMAGE_AND_DESTRUCTION':
    case 'WABOKU': {
      description = languagePt
        ? isOpponent
          ? `Aura sagrada ativa: monstros e LPs de ${actorName} estão protegidos neste turno!`
          : 'Aura sagrada ativa: seus monstros não serão destruídos e o dano de batalha será 0 neste turno!'
        : isOpponent
        ? `Sacred aura active: ${actorName}'s monsters and LP are protected this turn!`
        : 'Sacred aura active: your monsters cannot be destroyed and battle damage is 0 this turn!';
      break;
    }

    case 'PREVENT_DAMAGE':
    case 'PREVENT_BATTLE_DAMAGE':
    case 'KURIBOH_DISCARD': {
      if (kind === 'HAND_TRIGGER') {
        description = languagePt
          ? `${resolvedName} foi descartado da mão e absorveu todo o dano de batalha!`
          : `${resolvedName} was discarded from hand and absorbed all battle damage!`;
      } else {
        description = languagePt
          ? 'Todo o dano de batalha foi anulado neste turno!'
          : 'All battle damage is prevented this turn!';
      }
      break;
    }

    case 'BOOST_ATK_TRAP': {
      const boost = value ?? Number(card.effectDefinition?.value ?? 500);
      description = targetMonsterName
        ? languagePt
          ? `${targetMonsterName} recebeu +${boost} de ATK até o fim do turno!`
          : `${targetMonsterName} gained +${boost} ATK until end of turn!`
        : languagePt
        ? `Bônus de +${boost} de ATK aplicado até o fim do turno!`
        : `+${boost} ATK boost applied until end of turn!`;
      break;
    }

    case 'BOOST_DEF_TRAP': {
      const boost = value ?? Number(card.effectDefinition?.value ?? 500);
      description = targetMonsterName
        ? languagePt
          ? `${targetMonsterName} recebeu +${boost} de DEF até o fim do turno!`
          : `${targetMonsterName} gained +${boost} DEF until end of turn!`
        : languagePt
        ? `Bônus de +${boost} de DEF aplicado até o fim do turno!`
        : `+${boost} DEF boost applied until end of turn!`;
      break;
    }

    default: {
      description =
        kind === 'ACTIVATE_TRAP'
          ? languagePt
            ? `${subjectPt} ativou a Armadilha ${resolvedName}!`
            : `${subjectEn} activated Trap ${resolvedName}!`
          : languagePt
          ? `${subjectPt} ativou a Magia ${resolvedName}!`
          : `${subjectEn} activated Spell ${resolvedName}!`;
      break;
    }
  }

  const toastText = languagePt
    ? isOpponent
      ? `${actorName} ativou ${resolvedName}: ${description}`
      : `${resolvedName} ativado! ${description}`
    : isOpponent
    ? `${actorName} activated ${resolvedName}: ${description}`
    : `${resolvedName} activated! ${description}`;

  return {
    cardName: resolvedName,
    cardImage: card.imageUrl,
    badge,
    ownerLabel,
    isOpponent,
    description,
    toastText,
  };
}
