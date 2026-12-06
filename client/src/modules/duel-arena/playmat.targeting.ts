import type { CardInstance } from '@duel/duel-types';
import { soundFX } from '../../shared/audio';
import type { DestructionZoneHint } from '../arena3d/arena3d.types';
import { buildSpellTrapNotification } from './effectNotifications';
import type { PlaymatControllerContext } from './playmat.context';
import { getTacticalActionMeta } from './playmat.helpers';

/**
 * Checks whether a FLIP monster or Spell card requires manual target selection on the 3D field,
 * opening `tacticalTargetSelection` with allowed target UIDs when applicable.
 */
export function checkCardRequiresTargeting(
  ctx: Pick<
    PlaymatControllerContext,
    'p2' | 'languagePt' | 'setTacticalTargetSelection' | 'showNotification'
  >,
  card: CardInstance,
  zoneIndex: number = 0,
  options?: { isSpell?: boolean; cardUid?: string }
): boolean {
  const effectDef = card.data.effectDefinition;
  const target = effectDef?.target;
  if (!effectDef || !target || typeof target !== 'object') {
    return false;
  }

  if (target.scope === 'OPPONENT_MONSTERS') {
    const oppMonsters = ctx.p2.monsterZones.filter((m): m is CardInstance => m !== null);
    if (oppMonsters.length < 1) {
      return false;
    }

    const maxTargets = target.maxTargets || 1;
    const actionMeta = getTacticalActionMeta(effectDef.action, ctx.languagePt);

    ctx.setTacticalTargetSelection({
      zoneIndex,
      cardName: card.data.namePt || card.data.name,
      action: effectDef.action,
      maxTargets,
      selectedUids: [],
      allowedTargetUids: oppMonsters.map((m) => m.uid),
      cardUid: options?.cardUid ?? card.uid,
      isSpell: options?.isSpell ?? false,
    });

    ctx.showNotification(actionMeta.promptMessage(Math.min(maxTargets, oppMonsters.length)));
    return true;
  }

  if (
    effectDef.action === 'DESTROY_SPELL_TRAP' ||
    target?.scope === 'OPPONENT_SPELL_TRAP' ||
    target?.scope === 'OPPONENT_SPELL_TRAPS'
  ) {
    const oppSpellTraps = ctx.p2.spellTrapZones.filter((st): st is CardInstance => st !== null);
    if (oppSpellTraps.length < 1) {
      ctx.showNotification(
        ctx.languagePt
          ? '[AVISO] O adversário não possui Cartas Mágicas ou Armadilhas no campo!'
          : '[WARNING] Opponent has no Spell or Trap cards on the field!'
      );
      return false;
    }

    const maxTargets = target?.maxTargets || 1;
    const actionMeta = getTacticalActionMeta('DESTROY_SPELL_TRAP', ctx.languagePt);

    ctx.setTacticalTargetSelection({
      zoneIndex,
      cardName: card.data.namePt || card.data.name,
      action: 'DESTROY_SPELL_TRAP',
      maxTargets,
      selectedUids: [],
      allowedTargetUids: oppSpellTraps.map((st) => st.uid),
      cardUid: options?.cardUid ?? card.uid,
      isSpell: options?.isSpell ?? false,
    });

    ctx.showNotification(actionMeta.promptMessage(Math.min(maxTargets, oppSpellTraps.length)));
    return true;
  }

  return false;
}

/**
 * Executes confirmation of the currently selected tactical target(s) for boost traps,
 * targeted spells (Fissure tie-break, De-Spell, monster destruction/bounce), or FLIP monsters.
 */
export function confirmTacticalTargetSelection(
  ctx: Pick<
    PlaymatControllerContext,
    | 'session'
    | 'p1'
    | 'p2'
    | 'languagePt'
    | 'tacticalTargetSelection'
    | 'setTacticalTargetSelection'
    | 'triggerCardDestruction'
    | 'triggerCameraShake'
    | 'emitSpellTrapNotification'
    | 'showNotification'
    | 'forceUpdate'
  >,
  onActivateBoostTrap: (
    zoneIndex: number,
    action: 'BOOST_ATK_TRAP' | 'BOOST_DEF_TRAP',
    targetUid?: string
  ) => void,
  onExecuteFlipPositionChange: (zoneIndex: number, selectedTargetUids?: string[]) => void,
  destructionActions: readonly string[] = [
    'DESTROY_MONSTER',
    'DESTROY_LOWEST_ATK_MONSTER',
    'DESTROY_SPELL_TRAP',
  ]
): void {
  const selection = ctx.tacticalTargetSelection;
  if (!selection) return;

  if (selection.selectedUids.length === 0) {
    ctx.showNotification(
      ctx.languagePt
        ? 'Clique em um alvo no campo 3D para selecionar!'
        : 'Click a target on the 3D field to select!'
    );
    return;
  }

  if (
    selection.isTrap &&
    (selection.action === 'BOOST_ATK_TRAP' || selection.action === 'BOOST_DEF_TRAP')
  ) {
    const targetUid = selection.selectedUids[0];
    const trapZone = selection.zoneIndex;
    const trapAction = selection.action;
    ctx.setTacticalTargetSelection(null);
    onActivateBoostTrap(trapZone, trapAction, targetUid);
    return;
  }

  if (selection.isSpell && selection.cardUid) {
    const spellCard =
      ctx.p1.hand.find((c) => c.uid === selection.cardUid) ||
      ctx.p1.spellTrapZones.find((c) => c?.uid === selection.cardUid) ||
      null;
    const selectedTargetNames: string[] = [];
    ctx.p2.monsterZones.forEach((m) => {
      if (m && selection.selectedUids.includes(m.uid)) {
        selectedTargetNames.push(ctx.languagePt && m.data.namePt ? m.data.namePt : m.data.name);
      }
    });
    ctx.p2.spellTrapZones.forEach((st) => {
      if (st && selection.selectedUids.includes(st.uid)) {
        selectedTargetNames.push(ctx.languagePt && st.data.namePt ? st.data.namePt : st.data.name);
      }
    });

    const isDestructionAction = destructionActions.includes(selection.action);

    const targetHints: DestructionZoneHint[] = [];
    if (isDestructionAction) {
      ctx.p2.monsterZones.forEach((m, idx) => {
        if (m && selection.selectedUids.includes(m.uid)) {
          targetHints.push({ uid: m.uid, isPlayer: false, zoneType: 'MONSTER', zoneIndex: idx });
        }
      });
      ctx.p2.spellTrapZones.forEach((st, idx) => {
        if (st && selection.selectedUids.includes(st.uid)) {
          targetHints.push({
            uid: st.uid,
            isPlayer: false,
            zoneType: 'SPELL_TRAP',
            zoneIndex: idx,
          });
        }
      });
    }

    const targetAction = selection.action;
    const targetUids = [...selection.selectedUids];
    const success = ctx.session.activateSpell(selection.cardUid, selection.zoneIndex, targetUids);
    ctx.setTacticalTargetSelection(null);

    if (success) {
      if (isDestructionAction) {
        ctx.triggerCardDestruction(targetUids, targetHints);
        soundFX.playDestruction();
        ctx.triggerCameraShake(340);
      } else if (targetAction === 'RETURN_TO_HAND') {
        soundFX.playReturnToHand();
      } else {
        soundFX.playPlaceCard();
      }

      if (spellCard) {
        ctx.emitSpellTrapNotification(
          buildSpellTrapNotification({
            actor: 'PLAYER',
            actorName: ctx.p1.nickname,
            card: spellCard.data,
            kind: 'ACTIVATE_SPELL',
            action: targetAction,
            languagePt: ctx.languagePt,
            destroyedNames: targetAction === 'RETURN_TO_HAND' ? [] : selectedTargetNames,
            returnedNames: targetAction === 'RETURN_TO_HAND' ? selectedTargetNames : [],
          })
        );
      }
      ctx.forceUpdate();
    } else {
      ctx.showNotification(
        ctx.languagePt
          ? '[FALHA] Não foi possível ativar a Carta Mágica.'
          : '[FAILED] Failed to activate Spell card.'
      );
    }
    return;
  }

  onExecuteFlipPositionChange(selection.zoneIndex, selection.selectedUids);
}
