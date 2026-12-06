import { CLASSIC_CARDS } from '@duel/starter-decks';
import type { CardInstance, PlayerDuelState } from '@duel/duel-types';
import { BOT_ACTION_DELAY_MS } from '@duel/duel-bot';
import { soundFX } from '../../../shared/audio';
import type { DestructionZoneHint } from '../../arena3d/arena3d.types';
import { buildSpellTrapNotification } from '../effectNotifications';
import type { PlaymatControllerContext } from '../playmat.context';
import type { BotTurnCallbacks } from './bot-turn.handler';

export interface BotAttackReactionParams {
  ctx: PlaymatControllerContext;
  bot: PlayerDuelState;
  opponent: PlayerDuelState;
  attacker: { card: CardInstance; index: number };
  selectedTarget: { card: CardInstance; index: number } | null;
  callbacks: BotTurnCallbacks;
  onProceedAttack: () => void;
  onEndBotTurn: () => void;
}

/**
 * Evaluates the player's attack reaction priority chain in order:
 * Mirror Force -> Waboku -> Reinforcements (+ATK) -> Castle Walls (+DEF).
 */
export function promptPlayerAttackReactions(params: BotAttackReactionParams): void {
  const {
    ctx,
    bot,
    opponent,
    attacker,
    selectedTarget,
    callbacks,
    onProceedAttack,
    onEndBotTurn,
  } = params;
  const {
    session,
    p1,
    p2,
    languagePt,
    setPriorityPrompt,
    setLungingZone,
    scheduleTimer,
    triggerCardDestruction,
    triggerFieldVfx,
    triggerCameraShake,
    emitSpellTrapNotification,
    forceUpdate,
  } = ctx;
  const { handleActivateBoostTrap, handleActivateWaboku } = callbacks;

        // Cadeia de reações de ataque do Jogador: Mirror Force -> Waboku -> Reinforcements -> Castle Walls
        const attackerNameForPrompt =
          languagePt && attacker.card.data.namePt
            ? attacker.card.data.namePt
            : attacker.card.data.name;
        const attackerAtkForPrompt = session.getEffectiveAttack(attacker.card, bot, opponent);
        const attackedFaceUpMonster =
          selectedTarget && !selectedTarget.card.isFaceDown ? selectedTarget.card : null;
        const attackedMonsterName = attackedFaceUpMonster
          ? languagePt && attackedFaceUpMonster.data.namePt
            ? attackedFaceUpMonster.data.namePt
            : attackedFaceUpMonster.data.name
          : '';

        const promptCastleWalls = () => {
          if (attackedFaceUpMonster) {
            const cwCheck = session.canActivateBoostTrap(p1.id, 'BOOST_DEF_TRAP');
            if (cwCheck.canActivate && cwCheck.card) {
              const trapCard = cwCheck.card;
              const trapName =
                languagePt && trapCard.data.namePt ? trapCard.data.namePt : trapCard.data.name;
              const boost = Number(trapCard.data.effectDefinition?.value ?? 500);
              const currentDef = session.getEffectiveDefense(attackedFaceUpMonster);

              setPriorityPrompt({
                type: 'BOOST_DEF_TRAP',
                badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
                badgeIcon: '[ARMADILHA]',
                title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                cardName: trapName,
                cardImage: trapCard.data.imageUrl,
                cardType: 'TRAP',
                accentColor: 'sky',
                message: languagePt
                  ? `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) está atacando ${attackedMonsterName} (DEF ${currentDef}). Deseja ativar ${trapName} (+${boost} DEF até o fim do turno)?`
                  : `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) is attacking ${attackedMonsterName} (DEF ${currentDef}). Activate ${trapName} (+${boost} DEF until end of turn)?`,
                confirmText: languagePt ? `Ativar ${trapName}` : `Activate ${trapName}`,
                declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                onConfirm: () => {
                  setPriorityPrompt(null);
                  handleActivateBoostTrap(
                    cwCheck.trapZoneIndex,
                    'BOOST_DEF_TRAP',
                    attackedFaceUpMonster.uid
                  );
                  onProceedAttack();
                },
                onDecline: () => {
                  setPriorityPrompt(null);
                  onProceedAttack();
                },
              });
              return;
            }
          }
          onProceedAttack();
        };

        const promptReinforcements = () => {
          if (attackedFaceUpMonster) {
            const reinfCheck = session.canActivateBoostTrap(p1.id, 'BOOST_ATK_TRAP');
            if (reinfCheck.canActivate && reinfCheck.card) {
              const trapCard = reinfCheck.card;
              const trapName =
                languagePt && trapCard.data.namePt ? trapCard.data.namePt : trapCard.data.name;
              const boost = Number(trapCard.data.effectDefinition?.value ?? 500);
              const currentAtk = session.getEffectiveAttack(attackedFaceUpMonster, p1, p2);

              setPriorityPrompt({
                type: 'BOOST_ATK_TRAP',
                badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
                badgeIcon: '[ARMADILHA]',
                title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                cardName: trapName,
                cardImage: trapCard.data.imageUrl,
                cardType: 'TRAP',
                accentColor: 'amber',
                message: languagePt
                  ? `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) está atacando ${attackedMonsterName} (ATK ${currentAtk}). Deseja ativar ${trapName} (+${boost} ATK até o fim do turno)?`
                  : `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) is attacking ${attackedMonsterName} (ATK ${currentAtk}). Activate ${trapName} (+${boost} ATK until end of turn)?`,
                confirmText: languagePt ? `Ativar ${trapName}` : `Activate ${trapName}`,
                declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                onConfirm: () => {
                  setPriorityPrompt(null);
                  handleActivateBoostTrap(
                    reinfCheck.trapZoneIndex,
                    'BOOST_ATK_TRAP',
                    attackedFaceUpMonster.uid
                  );
                  promptCastleWalls();
                },
                onDecline: () => {
                  setPriorityPrompt(null);
                  promptCastleWalls();
                },
              });
              return;
            }
          }
          promptCastleWalls();
        };

        const promptWaboku = () => {
          if (session.isWabokuActiveForPlayerId !== p1.id) {
            const wabokuCheck = session.canActivateWaboku(p1.id);
            if (wabokuCheck.canActivate) {
              const trapCard = p1.spellTrapZones[wabokuCheck.trapZoneIndex];
              const trapName =
                languagePt && trapCard?.data.namePt
                  ? trapCard.data.namePt
                  : trapCard?.data.name || 'Waboku';

              setPriorityPrompt({
                type: 'WABOKU',
                badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
                badgeIcon: '[ARMADILHA]',
                title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
                cardName: trapName,
                cardImage: trapCard?.data.imageUrl,
                cardType: 'TRAP',
                accentColor: 'sky',
                message: languagePt
                  ? `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) declarou um ataque! Deseja ativar ${trapName} para proteger seus monstros e zerar o dano de batalha neste turno?`
                  : `${attackerNameForPrompt} (ATK ${attackerAtkForPrompt}) declared an attack! Activate ${trapName} to protect your monsters and reduce battle damage to 0 this turn?`,
                confirmText: languagePt ? `Ativar ${trapName}` : `Activate ${trapName}`,
                declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
                onConfirm: () => {
                  setPriorityPrompt(null);
                  handleActivateWaboku(wabokuCheck.trapZoneIndex);
                  onProceedAttack();
                },
                onDecline: () => {
                  setPriorityPrompt(null);
                  promptReinforcements();
                },
              });
              return;
            }
          }
          promptReinforcements();
        };

        const playerMirrorCheck = session.canActivateMirrorForce(p1.id);
        if (playerMirrorCheck.canActivate) {
          const trapCard = p1.spellTrapZones[playerMirrorCheck.trapZoneIndex];
          const trapName =
            languagePt && trapCard?.data.namePt
              ? trapCard.data.namePt
              : trapCard?.data.name || 'Força do Espelho';

          setPriorityPrompt({
            type: 'MIRROR_FORCE',
            badge: languagePt ? 'RESPOSTA DE ATAQUE' : 'ATTACK REACTION',
            badgeIcon: '[ARMADILHA]',
            title: languagePt ? 'JANELA DE PRIORIDADE' : 'PRIORITY WINDOW',
            cardName: trapName,
            cardImage: trapCard?.data.imageUrl,
            cardType: 'TRAP',
            accentColor: 'cyan',
            message: languagePt
              ? `Deseja ativar ${trapName} (Mirror Force) em resposta ao ataque de ${attackerNameForPrompt}?`
              : `Do you wish to activate Mirror Force in response to ${attackerNameForPrompt}'s attack?`,
            confirmText: languagePt ? `Ativar ${trapName}` : 'Activate Mirror Force',
            declineText: languagePt ? 'Guardar / Passar' : 'Keep / Pass',
            onConfirm: () => {
              setPriorityPrompt(null);
              const botAttackHints: DestructionZoneHint[] = [];
              const destroyedNames: string[] = [];
              bot.monsterZones.forEach((m, idx) => {
                if (m && m.position === 'ATTACK') {
                  botAttackHints.push({
                    uid: m.uid,
                    isPlayer: false,
                    zoneType: 'MONSTER',
                    zoneIndex: idx,
                  });
                  destroyedNames.push(languagePt && m.data.namePt ? m.data.namePt : m.data.name);
                }
              });

              session.activateMirrorForce(p1.id, playerMirrorCheck.trapZoneIndex);
              triggerFieldVfx('MIRROR_FORCE', 900);
              soundFX.playDestruction();
              triggerCameraShake(500);

              if (botAttackHints.length > 0) {
                triggerCardDestruction(
                  botAttackHints.map((h) => h.uid),
                  botAttackHints
                );
              }

              emitSpellTrapNotification(
                buildSpellTrapNotification({
                  actor: 'PLAYER',
                  actorName: p1.nickname,
                  card: trapCard?.data ?? CLASSIC_CARDS.MIRROR_FORCE,
                  kind: 'ACTIVATE_TRAP',
                  action: 'TRIGGER_ON_ATTACK_MIRROR_FORCE',
                  languagePt,
                  destroyedNames,
                })
              );

              setLungingZone(null);
              forceUpdate();

              scheduleTimer(() => {
                onEndBotTurn();
              }, BOT_ACTION_DELAY_MS);
            },
            onDecline: () => {
              setPriorityPrompt(null);
              promptWaboku();
            },
          });
        } else {
          promptWaboku();
        }
}
