import * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';
import {
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  ZONE_SPACING_X,
  Z_OPPONENT_MONSTER,
  Z_OPPONENT_ST,
  Z_PLAYER_MONSTER,
  Z_PLAYER_ST,
} from './arena3d.constants';
import { computeHandCardTransform } from './arena3d.kinematics';
import { createPlaymatSurfaceTexture, disposeMaterialOnly } from './arena3d.textures';
import type { HandVisualItem, SharedVfxGeometries, ZoneCoord } from './arena3d.types';

export interface ArenaBoardSceneHandles {
  sharedVfxGeom: SharedVfxGeometries;
  flankGroup: THREE.Group;
  handGroup: THREE.Group;
  wabokuGroup: THREE.Group;
  interactiveZoneMeshes: THREE.Object3D[];
}

/**
 * Populates the Three.js scene with warm stone lighting, carved playmat board,
 * bronze duel divider, flank/hand/Waboku groups, and 20 ancient stone duel zones.
 */
export function buildArenaBoardScene(
  scene: THREE.Scene,
  zoneCoords: ZoneCoord[],
  zoneMeshes: Map<string, THREE.Mesh>,
  zoneBorders: Map<string, THREE.LineSegments>
): ArenaBoardSceneHandles {
  scene.background = new THREE.Color(0x0c0a09);
  scene.fog = new THREE.FogExp2(0x0c0a09, 0.015);

  const sharedVfxGeom: SharedVfxGeometries = {
    ring: new THREE.RingGeometry(0.42, 0.56, 32),
    sphere: new THREE.SphereGeometry(0.42, 16, 12),
    shard: new THREE.BoxGeometry(0.28, 0.028, 0.34),
  };

  // Classic Warm Stone & Torchlight Illumination
  const hemiLight = new THREE.HemisphereLight(0xf5f5f4, 0x1c1917, 1.35);
  scene.add(hemiLight);

  const mainDirLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
  mainDirLight.position.set(0, 18, 6);
  mainDirLight.castShadow = true;
  scene.add(mainDirLight);

  const warmTorchLight = new THREE.DirectionalLight(0xd97706, 0.9);
  warmTorchLight.position.set(0, 10, 12);
  scene.add(warmTorchLight);

  // Carved Dark Slate & Aged Bronze 3D Playmat Base (17.6 x 11.2)
  const playmatTex = createPlaymatSurfaceTexture();
  const boardGeometry = new THREE.BoxGeometry(17.6, 0.36, 11.2);
  const boardSideMat = new THREE.MeshStandardMaterial({
    color: 0x171412,
    roughness: 0.75,
    metalness: 0.15,
  });
  const boardTopMat = new THREE.MeshStandardMaterial({
    map: playmatTex,
    roughness: 0.65,
    metalness: 0.15,
  });
  const boardMesh = new THREE.Mesh(boardGeometry, [
    boardSideMat,
    boardSideMat,
    boardTopMat,
    boardSideMat,
    boardSideMat,
    boardSideMat,
  ]);
  boardMesh.position.y = -0.19;
  boardMesh.receiveShadow = true;
  scene.add(boardMesh);

  // Central Aged Bronze Duel Divider Line
  const dividerGeom = new THREE.BoxGeometry(16.2, 0.03, 0.08);
  const dividerMat = new THREE.MeshStandardMaterial({
    color: 0x926c35,
    roughness: 0.55,
    metalness: 0.35,
    emissive: 0x926c35,
    emissiveIntensity: 0.05,
  });
  const dividerMesh = new THREE.Mesh(dividerGeom, dividerMat);
  dividerMesh.position.set(0, 0.015, -0.05);
  scene.add(dividerMesh);

  const flankGroup = new THREE.Group();
  scene.add(flankGroup);

  const handGroup = new THREE.Group();
  scene.add(handGroup);

  const wabokuGroup = new THREE.Group();
  wabokuGroup.visible = false;
  const wabokuRingGeom = new THREE.RingGeometry(0.92, 1.06, 32);
  const wabokuRingMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(wabokuRingGeom, wabokuRingMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set((i - 2) * ZONE_SPACING_X, 0.08, Z_PLAYER_MONSTER);
    wabokuGroup.add(r);
  }
  scene.add(wabokuGroup);

  // 20 Ancient Stone Duel Zones with Octagonal Stone Altar Pedestals
  const zoneBoxGeometry = new THREE.BoxGeometry(CARD_WIDTH + 0.34, 0.03, CARD_HEIGHT + 0.24);
  const zoneEdgesGeometry = new THREE.EdgesGeometry(zoneBoxGeometry);
  const octagonPedestalGeom = new THREE.CylinderGeometry(0.68, 0.76, 0.025, 8);
  const octagonPedestalMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    roughness: 0.78,
    metalness: 0.2,
    emissive: 0x000000,
  });

  zoneMeshes.clear();
  zoneBorders.clear();
  const interactiveZoneMeshes: THREE.Object3D[] = [];

  zoneCoords.forEach((z) => {
    const isMonster = z.zoneType === 'MONSTER';
    const defaultColor = isMonster ? 0x57534e : 0x44403c;

    const zoneMaterial = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.14,
    });

    const zoneMesh = new THREE.Mesh(zoneBoxGeometry, zoneMaterial);
    zoneMesh.position.set(z.x, 0.02, z.z);
    zoneMesh.userData = {
      isZoneSlot: true,
      isPlayer: z.isPlayer,
      zoneType: z.zoneType,
      index: z.index,
      defaultColor,
    };

    const pedestalMesh = new THREE.Mesh(octagonPedestalGeom, octagonPedestalMat);
    pedestalMesh.position.set(z.x, 0.01, z.z);
    pedestalMesh.rotation.y = Math.PI / 8;
    scene.add(pedestalMesh);

    const borderMat = new THREE.LineBasicMaterial({
      color: isMonster ? 0xa88958 : 0x78716c,
      transparent: true,
      opacity: 0.5,
    });
    const borderLines = new THREE.LineSegments(zoneEdgesGeometry, borderMat);
    borderLines.position.set(z.x, 0.028, z.z);

    const zoneKey = `${z.isPlayer ? 'p1' : 'p2'}-${z.zoneType}-${z.index}`;
    zoneMeshes.set(zoneKey, zoneMesh);
    zoneBorders.set(zoneKey, borderLines);
    interactiveZoneMeshes.push(zoneMesh);
    scene.add(zoneMesh);
    scene.add(borderLines);
  });

  return {
    sharedVfxGeom,
    flankGroup,
    handGroup,
    wabokuGroup,
    interactiveZoneMeshes,
  };
}

/**
 * Rebuilds the 3D deck stacks and aged bronze graveyard pedestals on board flanks (x = +/-7.25).
 */
export function syncDeckAndGraveyardFlanks(
  flankGroup: THREE.Group,
  backTexture: THREE.Texture,
  playerDeckCount: number,
  playerGraveyardCount: number,
  opponentDeckCount: number,
  opponentGraveyardCount: number
): void {
  while (flankGroup.children.length > 0) {
    const child = flankGroup.children[0] as THREE.Mesh;
    flankGroup.remove(child);
    if (child.geometry) child.geometry.dispose();
    disposeMaterialOnly(child.material);
  }

  const deckSideMat = new THREE.MeshBasicMaterial({ color: 0x3b352e });
  const deckTopMat = new THREE.MeshBasicMaterial({ map: backTexture });
  const deckMats = [deckSideMat, deckSideMat, deckTopMat, deckSideMat, deckSideMat, deckSideMat];

  if (playerDeckCount > 0) {
    const h = Math.max(0.08, (playerDeckCount / 40) * 0.52);
    const deckGeom = new THREE.BoxGeometry(CARD_WIDTH * 0.92, h, CARD_HEIGHT * 0.92);
    const deckMesh = new THREE.Mesh(deckGeom, deckMats);
    deckMesh.position.set(7.25, h / 2, Z_PLAYER_ST);
    flankGroup.add(deckMesh);
  }

  if (opponentDeckCount > 0) {
    const h = Math.max(0.08, (opponentDeckCount / 40) * 0.52);
    const deckGeom = new THREE.BoxGeometry(CARD_WIDTH * 0.92, h, CARD_HEIGHT * 0.92);
    const deckMesh = new THREE.Mesh(deckGeom, deckMats);
    deckMesh.position.set(-7.25, h / 2, Z_OPPONENT_ST);
    flankGroup.add(deckMesh);
  }

  const gyPedestalGeom = new THREE.CylinderGeometry(0.74, 0.84, 0.08, 8);
  const gyPedestalMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    emissive: playerGraveyardCount > 0 ? 0x785c32 : 0x1c1917,
    emissiveIntensity: playerGraveyardCount > 0 ? 0.35 : 0.1,
    roughness: 0.65,
    metalness: 0.3,
  });
  const playerGyMesh = new THREE.Mesh(gyPedestalGeom, gyPedestalMat);
  playerGyMesh.position.set(7.25, 0.04, Z_PLAYER_MONSTER);
  flankGroup.add(playerGyMesh);

  const oppGyGeom = new THREE.CylinderGeometry(0.74, 0.84, 0.08, 8);
  const oppGyMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    emissive: opponentGraveyardCount > 0 ? 0x785c32 : 0x1c1917,
    emissiveIntensity: opponentGraveyardCount > 0 ? 0.35 : 0.1,
    roughness: 0.65,
    metalness: 0.3,
  });
  const oppGyMesh = new THREE.Mesh(oppGyGeom, oppGyMat);
  oppGyMesh.position.set(-7.25, 0.04, Z_OPPONENT_MONSTER);
  flankGroup.add(oppGyMesh);
}

/**
 * Rebuilds the 3D straight horizontal hands for both player (with stationary invisible hitboxes)
 * and opponent (card backs only).
 */
export function syncArenaHandMeshes(
  handGroup: THREE.Group,
  playerHand: CardInstance[],
  opponentHandCount: number,
  backTexture: THREE.Texture,
  getCardFaceTexture: (card: CardInstance) => THREE.Texture
): { hitboxes: THREE.Mesh[]; visuals: HandVisualItem[] } {
  while (handGroup.children.length > 0) {
    const child = handGroup.children[0] as THREE.Mesh;
    handGroup.remove(child);
    if (child.geometry) child.geometry.dispose();
    disposeMaterialOnly(child.material);
  }

  const hitboxes: THREE.Mesh[] = [];
  const visuals: HandVisualItem[] = [];

  const sideMaterial = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
  const hitboxMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  playerHand.forEach((card, idx) => {
    const baseTransform = computeHandCardTransform(idx, playerHand.length, true, false, false);
    const baseRotX = -baseTransform.rotX * 0.55;

    // Stationary Invisible Hitbox (generous for touch tapping, never moves on hover)
    const hitboxGeom = new THREE.BoxGeometry(CARD_WIDTH * 1.18, 0.38, CARD_HEIGHT * 1.48);
    const hitboxMesh = new THREE.Mesh(hitboxGeom, hitboxMaterial);
    hitboxMesh.position.set(baseTransform.x, baseTransform.y, baseTransform.z);
    hitboxMesh.rotation.set(baseRotX, baseTransform.rotY, baseTransform.rotZ);
    hitboxMesh.userData = {
      isHandCard: true,
      isPlayer: true,
      cardInstance: card,
      index: idx,
    };
    handGroup.add(hitboxMesh);
    hitboxes.push(hitboxMesh);

    const cardGeom = new THREE.BoxGeometry(CARD_WIDTH, CARD_THICKNESS, CARD_HEIGHT);
    const frontTex = getCardFaceTexture(card);
    const frontMat = new THREE.MeshBasicMaterial({ map: frontTex });
    const backMat = new THREE.MeshBasicMaterial({ map: backTexture });

    const visualMesh = new THREE.Mesh(cardGeom, [
      sideMaterial,
      sideMaterial,
      frontMat,
      backMat,
      sideMaterial,
      sideMaterial,
    ]);
    visualMesh.position.set(baseTransform.x, baseTransform.y, baseTransform.z);
    visualMesh.rotation.set(baseRotX, baseTransform.rotY, baseTransform.rotZ);
    visualMesh.scale.setScalar(baseTransform.scale);
    visualMesh.castShadow = true;

    handGroup.add(visualMesh);
    visuals.push({
      uid: card.uid,
      mesh: visualMesh,
      frontMat,
      index: idx,
      total: playerHand.length,
    });
  });

  const oppBackMat = new THREE.MeshBasicMaterial({ map: backTexture });
  const oppMaterials = [
    sideMaterial,
    sideMaterial,
    oppBackMat,
    oppBackMat,
    sideMaterial,
    sideMaterial,
  ];

  for (let i = 0; i < opponentHandCount; i++) {
    const transform = computeHandCardTransform(i, opponentHandCount, false);
    const cardGeom = new THREE.BoxGeometry(CARD_WIDTH, CARD_THICKNESS, CARD_HEIGHT);
    const mesh = new THREE.Mesh(cardGeom, oppMaterials);
    mesh.position.set(transform.x, transform.y, transform.z);
    mesh.rotation.set(transform.rotX, transform.rotY, transform.rotZ);
    mesh.scale.setScalar(transform.scale);
    handGroup.add(mesh);
  }

  return { hitboxes, visuals };
}
