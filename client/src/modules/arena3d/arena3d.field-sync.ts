import * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';
import {
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  FLIP_DURATION_MS,
  ZONE_SPACING_X,
  Z_OPPONENT_MONSTER,
  Z_OPPONENT_ST,
  Z_PLAYER_MONSTER,
  Z_PLAYER_ST,
} from './arena3d.constants';
import { disposeMaterialOnly } from './arena3d.textures';
import type { ActiveFlipAnim, FieldCardVisual, TacticalPillItem } from './arena3d.types';

/**
 * Updates 3D zone mesh and border line colors for valid summon/set targets and the active attacker.
 */
export function updateZoneHighlights(
  zoneMeshes: Map<string, THREE.Mesh>,
  zoneBorders: Map<string, THREE.LineSegments>,
  validSummonZones: number[],
  validSpellTrapZones: number[],
  selectedAttackerZone: number | null | undefined
): void {
  zoneMeshes.forEach((mesh, key) => {
    const mat = mesh.material as THREE.MeshBasicMaterial;
    const border = zoneBorders.get(key);
    const borderMat = border?.material as THREE.LineBasicMaterial | undefined;
    const { isPlayer, zoneType, index, defaultColor } = mesh.userData;

    mesh.userData.isHighlight = false;

    if (isPlayer && zoneType === 'MONSTER' && validSummonZones.includes(index)) {
      mat.color.setHex(0xd97706);
      if (borderMat) borderMat.color.setHex(0xf59e0b);
      mesh.userData.isHighlight = true;
      return;
    }

    if (isPlayer && zoneType === 'SPELL_TRAP' && validSpellTrapZones.includes(index)) {
      mat.color.setHex(0xd97706);
      if (borderMat) borderMat.color.setHex(0xf59e0b);
      mesh.userData.isHighlight = true;
      return;
    }

    if (isPlayer && zoneType === 'MONSTER' && selectedAttackerZone === index) {
      mat.color.setHex(0xb91c1c);
      if (borderMat) borderMat.color.setHex(0xef4444);
      mesh.userData.isHighlight = true;
      return;
    }

    mat.color.setHex(defaultColor);
    if (borderMat) {
      borderMat.color.setHex(zoneType === 'MONSTER' ? 0xa88958 : 0x78716c);
    }
  });
}

export interface SyncFieldCardMeshesParams {
  scene: THREE.Scene;
  playerMonsters: (CardInstance | null)[];
  playerSpellTraps: (CardInstance | null)[];
  opponentMonsters: (CardInstance | null)[];
  opponentSpellTraps: (CardInstance | null)[];
  destroyedCardUids: string[];
  tacticalTargetUids: string[];
  selectableTargetUids: string[];
  selectedAttackerZone: number | null | undefined;
  cardVisuals: Map<string, FieldCardVisual>;
  lastKnownCoords: Map<string, { x: number; y: number; z: number }>;
  explodedUids: Set<string>;
  activeFlips: Map<string, ActiveFlipAnim>;
  backTexture: THREE.Texture;
  getCardFaceTexture: (card: CardInstance) => THREE.Texture;
  spawnExplosionVFX: (x: number, y: number, z: number) => void;
}

/**
 * Diff-based persistent synchronization of 3D field card meshes so running animations never reset.
 */
export function syncFieldCardMeshes(params: SyncFieldCardMeshesParams): void {
  const {
    scene,
    playerMonsters,
    playerSpellTraps,
    opponentMonsters,
    opponentSpellTraps,
    destroyedCardUids,
    tacticalTargetUids,
    selectableTargetUids,
    selectedAttackerZone,
    cardVisuals,
    lastKnownCoords,
    explodedUids,
    activeFlips,
    backTexture,
    getCardFaceTexture,
    spawnExplosionVFX,
  } = params;

  const destroyedSet = new Set(destroyedCardUids);
  const desired = new Map<
    string,
    {
      card: CardInstance;
      x: number;
      z: number;
      isPlayer: boolean;
      zoneType: 'MONSTER' | 'SPELL_TRAP';
      index: number;
    }
  >();

  const registerRow = (
    list: (CardInstance | null)[],
    isPlayer: boolean,
    zoneType: 'MONSTER' | 'SPELL_TRAP',
    z: number
  ) => {
    list.forEach((card, idx) => {
      if (!card) return;
      const x = (idx - 2) * ZONE_SPACING_X;
      lastKnownCoords.set(card.uid, { x, y: 0.055, z });
      if (destroyedSet.has(card.uid)) return;
      desired.set(card.uid, { card, x, z, isPlayer, zoneType, index: idx });
    });
  };

  registerRow(playerMonsters, true, 'MONSTER', Z_PLAYER_MONSTER);
  registerRow(playerSpellTraps, true, 'SPELL_TRAP', Z_PLAYER_ST);
  registerRow(opponentMonsters, false, 'MONSTER', Z_OPPONENT_MONSTER);
  registerRow(opponentSpellTraps, false, 'SPELL_TRAP', Z_OPPONENT_ST);

  // Remove meshes that left the field (and trigger explosion if destroyed)
  cardVisuals.forEach((visual, uid) => {
    if (!desired.has(uid)) {
      if (destroyedSet.has(uid) && !explodedUids.has(uid)) {
        explodedUids.add(uid);
        spawnExplosionVFX(visual.mesh.position.x, visual.mesh.position.y, visual.mesh.position.z);
      }
      scene.remove(visual.mesh);
      if (visual.mesh.geometry) visual.mesh.geometry.dispose();
      disposeMaterialOnly(visual.mesh.material);
      cardVisuals.delete(uid);
    }
  });

  // Update existing meshes in-place OR create new ones
  desired.forEach(({ card, x, z, isPlayer, zoneType, index }, uid) => {
    const isFaceDown = Boolean(card.isFaceDown);
    const isDefense = card.position === 'DEFENSE';
    const isTacticalTarget = tacticalTargetUids.includes(uid);
    const isSelectableTarget = selectableTargetUids.includes(uid);
    const isAttacker = isPlayer && zoneType === 'MONSTER' && selectedAttackerZone === index;
    const sideHex = isAttacker
      ? 0xb91c1c
      : isTacticalTarget
      ? 0x10b981
      : isSelectableTarget
      ? 0xd97706
      : 0x1c1917;
    const targetRotY = isDefense ? Math.PI / 2 : !isPlayer ? Math.PI : 0;
    const frontTex = getCardFaceTexture(card);

    const existing = cardVisuals.get(uid);
    if (existing) {
      // Detect face-down -> face-up transition automatically to guarantee smooth 180-degree flip
      if (existing.isFaceDown && !isFaceDown && zoneType === 'MONSTER') {
        const flipKey = `${isPlayer ? 'p1' : 'p2'}-${index}`;
        if (!activeFlips.has(flipKey)) {
          activeFlips.set(flipKey, {
            key: flipKey,
            isPlayer,
            zoneIndex: index,
            isRevealFromFaceDown: true,
            startedAt: performance.now(),
            duration: FLIP_DURATION_MS,
            sparkSpawned: false,
          });
        }
      }

      existing.baseX = x;
      existing.baseZ = z;
      existing.index = index;
      existing.isFaceDown = isFaceDown;
      existing.isDefense = isDefense;
      existing.targetRotY = targetRotY;
      existing.sideMaterial.color.setHex(sideHex);

      const nextTopMap = isFaceDown ? backTexture : frontTex;
      if (existing.frontMaterial.map !== nextTopMap) {
        existing.frontMaterial.map = nextTopMap;
        existing.frontMaterial.needsUpdate = true;
      }
      existing.mesh.userData.cardInstance = card;
      existing.mesh.userData.index = index;
      return;
    }

    // Create new persistent 3D card mesh (Y+ is front/top, Y- is card back for natural 180-degree Z flip)
    const cardGeometry = new THREE.BoxGeometry(CARD_WIDTH, CARD_THICKNESS, CARD_HEIGHT);
    const sideMaterial = new THREE.MeshBasicMaterial({ color: sideHex });
    const frontMaterial = new THREE.MeshBasicMaterial({
      map: isFaceDown ? backTexture : frontTex,
    });
    const backMaterial = new THREE.MeshBasicMaterial({ map: backTexture });

    const mesh = new THREE.Mesh(cardGeometry, [
      sideMaterial,
      sideMaterial,
      frontMaterial,
      backMaterial,
      sideMaterial,
      sideMaterial,
    ]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, 0.055, z);
    mesh.rotation.set(0, targetRotY, 0);
    mesh.userData = {
      isCardMesh: true,
      cardInstance: card,
      isPlayer,
      zoneType,
      index,
    };

    scene.add(mesh);
    cardVisuals.set(uid, {
      uid,
      mesh,
      sideMaterial,
      frontMaterial,
      backMaterial,
      baseX: x,
      baseZ: z,
      isPlayer,
      zoneType,
      index,
      isFaceDown,
      isDefense,
      targetRotY,
      currentRotY: targetRotY,
    });
  });
}

export interface BuildTacticalPillsParams {
  playerMonsters: (CardInstance | null)[];
  opponentMonsters: (CardInstance | null)[];
  opponentSpellTraps: (CardInstance | null)[];
  destroyedCardUids: string[];
  tacticalTargetUids: string[];
  selectableTargetUids: string[];
  selectedAttackerZone: number | null | undefined;
  languagePt: boolean;
  projectToScreenPercent: (x: number, y: number, z: number) => { left: string; top: string };
}

/**
 * Projects 2D-over-3D tactical stats and targeting pills onto percentage viewport coordinates.
 */
export function buildTacticalPills(params: BuildTacticalPillsParams): TacticalPillItem[] {
  const {
    playerMonsters,
    opponentMonsters,
    opponentSpellTraps,
    destroyedCardUids,
    tacticalTargetUids,
    selectableTargetUids,
    selectedAttackerZone,
    languagePt,
    projectToScreenPercent,
  } = params;

  const pills: TacticalPillItem[] = [];

  const addMonsterPill = (card: CardInstance | null, idx: number, isPlayer: boolean) => {
    if (!card || destroyedCardUids.includes(card.uid)) return;
    const x = (idx - 2) * ZONE_SPACING_X;
    const z = isPlayer ? Z_PLAYER_MONSTER + 0.88 : Z_OPPONENT_MONSTER + 0.88;
    const pos = projectToScreenPercent(x, 0.08, z);
    const isFaceDown = Boolean(card.isFaceDown);
    const isDefense = card.position === 'DEFENSE';
    const isAttacker = isPlayer && selectedAttackerZone === idx;
    const isSelectedTarget = tacticalTargetUids.includes(card.uid);
    const isSelectable = selectableTargetUids.includes(card.uid);

    if (isFaceDown && !isPlayer) {
      pills.push({
        key: card.uid,
        left: pos.left,
        top: pos.top,
        label: isSelectedTarget
          ? languagePt
            ? 'SELECIONADO'
            : 'SELECTED'
          : isSelectable
          ? languagePt
            ? 'ALVO'
            : 'TARGET'
          : languagePt
          ? 'OCULTO'
          : 'HIDDEN',
        isPlayer,
        isDefense,
        isFaceDown,
        isAttacker,
        isSelectable,
        isSelectedTarget,
      });
    } else {
      const displayName = languagePt && card.data.namePt ? card.data.namePt : card.data.name;
      const atkBoost = card.tempAtkBoost ?? 0;
      const defBoost = card.tempDefBoost ?? 0;
      const shownAtk = (card.data.attack ?? 0) + atkBoost;
      const shownDef = (card.data.defense ?? 0) + defBoost;
      pills.push({
        key: card.uid,
        left: pos.left,
        top: pos.top,
        label: `${shownAtk} / ${shownDef}`,
        subLabel: isSelectedTarget
          ? languagePt
            ? 'SELECIONADO'
            : 'SELECTED'
          : isSelectable
          ? languagePt
            ? 'CLIQUE (ALVO)'
            : 'CLICK (TARGET)'
          : displayName.length > 14
          ? displayName.slice(0, 12) + '…'
          : displayName,
        isPlayer,
        isDefense,
        isFaceDown,
        isAttacker,
        isBuffed: atkBoost > 0 || defBoost > 0,
        isSelectable,
        isSelectedTarget,
      });
    }
  };

  const addOpponentSpellTrapTargetPill = (card: CardInstance | null, idx: number) => {
    if (!card || destroyedCardUids.includes(card.uid)) return;
    const isSelectedTarget = tacticalTargetUids.includes(card.uid);
    const isSelectable = selectableTargetUids.includes(card.uid);
    if (!isSelectedTarget && !isSelectable) return;
    const x = (idx - 2) * ZONE_SPACING_X;
    const z = Z_OPPONENT_ST + 0.82;
    const pos = projectToScreenPercent(x, 0.12, z);
    pills.push({
      key: card.uid,
      left: pos.left,
      top: pos.top,
      label: isSelectedTarget
        ? languagePt
          ? 'DESTRUIR M/A'
          : 'DESTROY S/T'
        : languagePt
        ? 'ALVO M/A'
        : 'TARGET S/T',
      isPlayer: false,
      isDefense: false,
      isFaceDown: Boolean(card.isFaceDown),
      isAttacker: false,
      isSelectable,
      isSelectedTarget,
      isSpellTrapTarget: true,
    });
  };

  playerMonsters.forEach((c, idx) => addMonsterPill(c, idx, true));
  opponentMonsters.forEach((c, idx) => addMonsterPill(c, idx, false));
  opponentSpellTraps.forEach((c, idx) => addOpponentSpellTrapTargetPill(c, idx));

  return pills;
}
