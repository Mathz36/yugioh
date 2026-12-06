import type { BotSpellTrapActionResult } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';

/**
 * Emits 3D VFX, audio cues, floating LP indicators, and ActionBanner/toast notifications
 * for each individual Bot Spell/Trap action in the sequential 2-second queue.
 */
export function applyBotSpellTrapActionFeedback(
  ctx: Pick<
    PlaymatControllerContext,
    | 'session'
    | 'languagePt'
    | 'scheduleTimer'
    | 'triggerCardDestruction'
    | 'triggerFieldVfx'
    | 'triggerCameraShake'
    | 'emitSpellTrapNotification'
    | 'setRaigekiActive'
    | 'setFloatingDamage'
    | 'setFloatingHeal'
    | 'setTargetHitZone'
    | 'setCelebratoryBanner'
    | 'forceUpdate'
  >,
  result: BotSpellTrapActionResult
): void {
  const {
    session,
    languagePt,
    scheduleTimer,
    triggerCardDestruction,
    triggerFieldVfx,
    triggerCameraShake,
    emitSpellTrapNotification,
    setRaigekiActive,
    setFloatingDamage,
    setFloatingHeal,
    setTargetHitZone,
    setCelebratoryBanner,
    forceUpdate,
  } = ctx;
    const botName = session.player2.nickname;

    if (result.kind === 'SET_TRAP') {
      soundFX.playPlaceCard();
      const payload = buildSpellTrapNotification({
        actor: 'BOT',
        actorName: botName,
        card: result.card.data,
        kind: 'SET_TRAP',
        action: result.action,
        languagePt,
      });
      emitSpellTrapNotification(payload, 2800, true);
      return;
    }

    const formatHintName = (h: { name: string; namePt?: string }) =>
      languagePt && h.namePt ? h.namePt : h.name;

    const removedHints: DestructionZoneHint[] = [
      ...result.destroyedOpponentMonsters.map((h) => ({
        uid: h.uid,
        isPlayer: true,
        zoneType: 'MONSTER' as const,
        zoneIndex: h.zoneIndex,
      })),
      ...result.destroyedBotMonsters.map((h) => ({
        uid: h.uid,
        isPlayer: false,
        zoneType: 'MONSTER' as const,
        zoneIndex: h.zoneIndex,
      })),
      ...result.destroyedOpponentSpellTraps.map((h) => ({
        uid: h.uid,
        isPlayer: true,
        zoneType: 'SPELL_TRAP' as const,
        zoneIndex: h.zoneIndex,
      })),
    ];

    const destroyedNames = [
      ...result.destroyedOpponentMonsters.map(formatHintName),
      ...result.destroyedBotMonsters.map(formatHintName),
      ...result.destroyedOpponentSpellTraps.map(formatHintName),
    ];

    const action = result.action;
    if (action === 'DRAW_CARDS') {
      soundFX.playDrawCard();
    } else if (action === 'DESTROY_ALL_MONSTERS' || result.card.data.id === '53129443') {
      triggerFieldVfx('DARK_HOLE', 950);
      soundFX.playDestruction();
      triggerCameraShake(580);
    } else if (
      action === 'DESTROY_OPPONENT_MONSTERS' ||
      action === 'DESTROY_ALL_OPPONENT_MONSTERS' ||
      action === 'RAIGEKI' ||
      result.card.data.id === '12580477'
    ) {
      soundFX.playAttackStrike();
      triggerFieldVfx('RAIGEKI', 920);
      setRaigekiActive(true);
      scheduleTimer(() => setRaigekiActive(false), 920);
      triggerCameraShake(580);
      if (removedHints.length > 0) {
        soundFX.playDestruction();
      }
    } else if (action === 'DESTROY_LOWEST_ATK_MONSTER' || action === 'DESTROY_SPELL_TRAP') {
      if (removedHints.length > 0) {
        soundFX.playDestruction();
        triggerCameraShake(380);
      } else {
        soundFX.playPlaceCard();
      }
    } else if (action === 'GAIN_LP') {
      const gained = result.lpGained ?? Number(result.card.data.effectDefinition?.value ?? 1000);
      soundFX.playHeal();
      setFloatingHeal({ amount: gained, isPlayer: false });
      scheduleTimer(() => setFloatingHeal(null), 1400);
    } else if (action === 'INFLICT_DAMAGE') {
      const dmg = result.damageDealt ?? Number(result.card.data.effectDefinition?.value ?? 500);
      soundFX.playCollisionImpact(true);
      triggerCameraShake(360);
      setTargetHitZone({ isPlayer: true, zoneIndex: null });
      scheduleTimer(() => setTargetHitZone(null), 460);
      setFloatingDamage({ amount: dmg, isPlayer: true, zoneIndex: null });
      scheduleTimer(() => setFloatingDamage(null), 1400);
    } else {
      soundFX.playPlaceCard();
    }

    if (removedHints.length > 0) {
      triggerCardDestruction(
        removedHints.map((h) => h.uid),
        removedHints
      );
    }

    const payload = buildSpellTrapNotification({
      actor: 'BOT',
      actorName: botName,
      card: result.card.data,
      kind: 'ACTIVATE_SPELL',
      action,
      languagePt,
      destroyedNames,
      cardsDrawn: result.cardsDrawn,
      value: action === 'GAIN_LP' ? result.lpGained : result.damageDealt,
    });
    emitSpellTrapNotification(payload, 2800);
}
