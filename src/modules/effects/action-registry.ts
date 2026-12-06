import {
  handleBoostAtk,
  handleBoostAtkTrap,
  handleBoostDefTrap,
} from './handlers/stat-boost.handlers.js';
import {
  handleDrawCards,
  handleGainLp,
  handleInflictDamage,
} from './handlers/lp-and-draw.handlers.js';
import {
  handlePreventBattleDamage,
  handlePreventDamage,
  handleWabokuShield,
} from './handlers/protection.handlers.js';
import {
  handleCoinTossClear,
  handleDestroyAllMonsters,
  handleDestroyAllOpponentSpellTraps,
  handleDestroyLowestAtkMonster,
  handleDestroyMonster,
  handleDestroyMonstersByRace,
  handleDestroyOpponentMonsters,
  handleDestroyOpponentMonstersAtkMin,
  handleDestroySpellTrap,
  handleDestroySummonedMonster,
  handleReturnToHand,
  handleTriggerMirrorForce,
} from './handlers/removal.handlers.js';

/**
 * Action Handlers registry implementing modular decoupled card effects.
 */
export const ACTION_HANDLERS = {
  BOOST_ATK: handleBoostAtk,
  DESTROY_MONSTER: handleDestroyMonster,
  RETURN_TO_HAND: handleReturnToHand,
  PREVENT_DAMAGE: handlePreventDamage,
  COIN_TOSS_CLEAR: handleCoinTossClear,
  DRAW_CARDS: handleDrawCards,
  DESTROY_ALL_MONSTERS: handleDestroyAllMonsters,
  DESTROY_OPPONENT_MONSTERS: handleDestroyOpponentMonsters,
  DESTROY_ALL_OPPONENT_MONSTERS: handleDestroyOpponentMonsters,
  DESTROY_LOWEST_ATK_MONSTER: handleDestroyLowestAtkMonster,
  DESTROY_SUMMONED_MONSTER: handleDestroySummonedMonster,
  TRAP_TRIGGER_ON_SUMMON: handleDestroySummonedMonster,
  GAIN_LP: handleGainLp,
  INFLICT_DAMAGE: handleInflictDamage,
  DESTROY_SPELL_TRAP: handleDestroySpellTrap,
  DESTROY_ALL_OPPONENT_SPELL_TRAPS: handleDestroyAllOpponentSpellTraps,
  DESTROY_OPPONENT_MONSTERS_ATK_MIN: handleDestroyOpponentMonstersAtkMin,
  DESTROY_MONSTERS_BY_RACE: handleDestroyMonstersByRace,
  TRIGGER_MIRROR_FORCE: handleTriggerMirrorForce,
  TRIGGER_ON_ATTACK_MIRROR_FORCE: handleTriggerMirrorForce,
  DESTROY_ATTACK_POSITION_MONSTERS: handleTriggerMirrorForce,
  DESTROY_ALL_ATTACK_POSITION_MONSTERS: handleTriggerMirrorForce,
  MIRROR_FORCE: handleTriggerMirrorForce,
  WABOKU_SHIELD: handleWabokuShield,
  PREVENT_BATTLE_DAMAGE_TURN: handleWabokuShield,
  PREVENT_BATTLE_DAMAGE_AND_DESTRUCTION: handleWabokuShield,
  PREVENT_BATTLE_DAMAGE: handlePreventBattleDamage,
  WABOKU: handlePreventBattleDamage,
  BOOST_ATK_TRAP: handleBoostAtkTrap,
  BOOST_DEF_TRAP: handleBoostDefTrap,
};
