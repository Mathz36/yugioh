import type { CardInstance } from '@duel/duel-types';
import {
  getCardBackDataUrl,
  resolveCardImageUrl,
} from '../../components/duel3d/cardTextureGenerator';
import type { FormattedLogEntry, TacticalActionMeta } from './playmat.types';

/**
 * Safe image helper preventing broken 404/CORS thumbnails in banners and modals.
 */
export function safeCardThumb(rawUrl?: string): string {
  return rawUrl ? resolveCardImageUrl(rawUrl) : getCardBackDataUrl();
}

/**
 * Strips raw emoji/symbol prefixes from backend match log entries and maps them to an SVG tone.
 */
export function classifyLogEntry(cleaned: string): FormattedLogEntry {
  const lower = cleaned.toLowerCase();
  if (lower.includes('batalha') || lower.includes('ataque')) {
    return { kind: 'battle', text: cleaned };
  }
  if (lower.includes('destru') || lower.includes('sacrif')) {
    return { kind: 'destroy', text: cleaned };
  }
  if (
    lower.includes('armadilha') ||
    lower.includes('trap') ||
    lower.includes('mirror') ||
    lower.includes('waboku')
  ) {
    return { kind: 'trap', text: cleaned };
  }
  if (lower.includes('revelado') || lower.includes('flip') || lower.includes('virou')) {
    return { kind: 'flip', text: cleaned };
  }
  if (lower.includes('mágic') || lower.includes('spell') || lower.includes('raigeki')) {
    return { kind: 'spell', text: cleaned };
  }
  return { kind: 'info', text: cleaned };
}

/**
 * Dynamic visual metadata and prompt messages for generic targeted card actions.
 */
export function getTacticalActionMeta(action: string, isPt: boolean): TacticalActionMeta {
  switch (action) {
    case 'DESTROY_MONSTER':
      return {
        icon: '[DESTRUIR]',
        badgeSelected: isPt ? 'DESTRUIR' : 'DESTROY',
        confirmVerb: isPt ? 'Destruição' : 'Destruction',
        promptMessage: (maxTargets: number) =>
          isPt
            ? maxTargets > 1
              ? `Escolha até ${maxTargets} monstros do adversário para destruir!`
              : 'Escolha 1 monstro do adversário para destruir!'
            : maxTargets > 1
            ? `Choose up to ${maxTargets} opponent monsters to destroy!`
            : 'Choose 1 opponent monster to destroy!',
      };
    case 'RETURN_TO_HAND':
      return {
        icon: '[RETORNAR]',
        badgeSelected: isPt ? 'RETORNAR' : 'RETURN',
        confirmVerb: isPt ? 'Retorno' : 'Return',
        promptMessage: (maxTargets: number) =>
          isPt
            ? maxTargets > 1
              ? `Escolha até ${maxTargets} monstros do adversário para retornar à mão!`
              : 'Escolha 1 monstro do adversário para retornar à mão!'
            : maxTargets > 1
            ? `Choose up to ${maxTargets} opponent monsters to return to hand!`
            : 'Choose 1 opponent monster to return to hand!',
      };
    case 'DESTROY_LOWEST_ATK_MONSTER':
      return {
        icon: '[FISSURA]',
        badgeSelected: isPt ? 'DESTRUIR' : 'DESTROY',
        confirmVerb: isPt ? 'Destruição (Fissura)' : 'Destruction (Fissure)',
        promptMessage: () =>
          isPt
            ? 'Empate de menor ATK! Escolha qual monstro com a face para cima do adversário destruir.'
            : 'Lowest ATK tie! Choose which face-up opponent monster to destroy.',
      };
    case 'BOOST_ATK_TRAP':
      return {
        icon: '[+ATK]',
        badgeSelected: '+ATK',
        confirmVerb: isPt ? 'Bônus de ATK' : 'ATK Boost',
        promptMessage: () =>
          isPt
            ? 'Escolha 1 monstro seu com a face para cima para receber +500 de ATK até o fim do turno!'
            : 'Choose 1 face-up monster you control to gain +500 ATK until the end of this turn!',
      };
    case 'BOOST_DEF_TRAP':
      return {
        icon: '[+DEF]',
        badgeSelected: '+DEF',
        confirmVerb: isPt ? 'Bônus de DEF' : 'DEF Boost',
        promptMessage: () =>
          isPt
            ? 'Escolha 1 monstro seu com a face para cima para receber +500 de DEF até o fim do turno!'
            : 'Choose 1 face-up monster you control to gain +500 DEF until the end of this turn!',
      };
    case 'DESTROY_SPELL_TRAP':
      return {
        icon: '[DESTRUIR M/A]',
        badgeSelected: isPt ? 'DESTRUIR M/A' : 'DESTROY S/T',
        confirmVerb: isPt ? 'Destruição de Magia/Armadilha' : 'Spell/Trap Destruction',
        promptMessage: (maxTargets: number) =>
          isPt
            ? maxTargets > 1
              ? `Escolha até ${maxTargets} cartas de Magia/Armadilha do adversário para destruir!`
              : 'Escolha 1 carta de Magia/Armadilha do adversário para destruir!'
            : maxTargets > 1
            ? `Choose up to ${maxTargets} opponent Spell/Trap cards to destroy!`
            : 'Choose 1 opponent Spell/Trap card to destroy!',
      };
    default:
      return {
        icon: '[ALVO]',
        badgeSelected: isPt ? 'SELECIONADO' : 'SELECTED',
        confirmVerb: isPt ? 'Alvo' : 'Target',
        promptMessage: (maxTargets: number) =>
          isPt
            ? maxTargets > 1
              ? `Escolha até ${maxTargets} alvos do adversário!`
              : 'Escolha 1 alvo do adversário!'
            : maxTargets > 1
            ? `Choose up to ${maxTargets} opponent targets!`
            : 'Choose 1 opponent target!',
      };
  }
}

export function formatPhaseName(phase: string, languagePt: boolean): string {
  if (!languagePt) return phase;
  switch (phase) {
    case 'DRAW':
      return 'COMPRA';
    case 'STANDBY':
      return 'ESPERA';
    case 'MAIN1':
      return 'PRINCIPAL 1';
    case 'BATTLE':
      return 'BATALHA';
    case 'MAIN2':
      return 'PRINCIPAL 2';
    case 'END':
      return 'FIM DE TURNO';
    default:
      return phase;
  }
}

export function formatCardType(type: string, languagePt: boolean): string {
  if (!languagePt) return type;
  const lower = type.toLowerCase();
  if (lower.includes('flip')) return 'Monstro de Efeito de Virar';
  if (lower.includes('effect')) return 'Monstro de Efeito';
  if (lower.includes('normal')) return 'Monstro Normal';
  if (lower.includes('spell')) return 'Carta Mágica';
  if (lower.includes('trap')) return 'Carta Armadilha';
  if (lower.includes('fusion')) return 'Monstro de Fusão';
  if (lower.includes('ritual')) return 'Monstro de Ritual';
  return type;
}

export function isSpellCard(card: CardInstance | null | undefined): boolean {
  if (!card) return false;
  const typeLower = (card.data.type || '').toLowerCase();
  return (
    typeLower.includes('spell') ||
    typeLower.includes('mágica') ||
    typeLower.includes('magic')
  );
}

export function isTrapCard(card: CardInstance | null | undefined): boolean {
  if (!card) return false;
  const typeLower = (card.data.type || '').toLowerCase();
  return typeLower.includes('trap') || typeLower.includes('armadilha');
}

export function isSpellOrTrapCard(card: CardInstance | null | undefined): boolean {
  return isSpellCard(card) || isTrapCard(card);
}

export function isMonsterCard(card: CardInstance | null | undefined): boolean {
  if (!card) return false;
  if (isSpellOrTrapCard(card)) return false;
  const typeLower = (card.data.type || '').toLowerCase();
  return (
    typeLower.includes('monster') ||
    typeLower.includes('monstro') ||
    card.data.level >= 1
  );
}

export function getCardFlameClass(card: CardInstance | null): string {
  if (!card) return '';
  if (card.hasAttackedDirectly) return 'flame-blue';
  const kills = card.monstersDestroyedCount || 0;
  if (kills >= 5) return 'flame-heavy';
  if (kills >= 3) return 'flame-light';
  return '';
}
