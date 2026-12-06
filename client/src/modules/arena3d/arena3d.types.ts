import type * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';

export interface DestructionZoneHint {
  uid: string;
  isPlayer: boolean;
  zoneType: 'MONSTER' | 'SPELL_TRAP';
  zoneIndex: number;
}

export interface DuelArena3DProps {
  playerMonsters: (CardInstance | null)[];
  playerSpellTraps: (CardInstance | null)[];
  opponentMonsters: (CardInstance | null)[];
  opponentSpellTraps: (CardInstance | null)[];
  playerHand?: CardInstance[];
  opponentHandCount?: number;
  selectedHandCardUid?: string | null;
  onHandCardClick?: (card: CardInstance) => void;
  playerDeckCount?: number;
  playerGraveyardCount?: number;
  opponentDeckCount?: number;
  opponentGraveyardCount?: number;
  languagePt?: boolean;
  activeFieldVfx?: 'RAIGEKI' | 'DARK_HOLE' | 'MIRROR_FORCE' | 'WABOKU' | null;
  inspectedCardUid?: string | null;
  selectedAttackerZone?: number | null;
  validSummonZones?: number[];
  validSpellTrapZones?: number[];
  tacticalTargetUids?: string[];
  selectableTargetUids?: string[];
  lungingZone?: {
    isPlayer: boolean;
    zoneIndex: number;
    targetIndex?: number | null;
  } | null;
  slamZone?: { isPlayer: boolean; zoneIndex: number } | null;
  targetHitZone?: { isPlayer: boolean; zoneIndex: number | null } | null;
  destroyedCardUids?: string[];
  destructionHints?: DestructionZoneHint[];
  flippedZones?: { isPlayer: boolean; zoneIndex: number; wasFaceDown?: boolean }[];
  floatingDamage?: { amount: number; isPlayer: boolean; zoneIndex: number | null } | null;
  onZoneClick?: (isPlayer: boolean, zoneType: 'MONSTER' | 'SPELL_TRAP', index: number) => void;
  onCardHover?: (card: CardInstance | null) => void;
  onError?: (error: Error) => void;
  isCameraShaking?: boolean;
}

export interface HandCardTransform {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
}

export interface AttackLungeFrame {
  x: number;
  y: number;
  z: number;
  pitchX: number;
  yawOffset: number;
  scale: number;
  phase: 'WINDUP' | 'CHARGE' | 'IMPACT' | 'RETURN';
}

export interface FlipRevealFrame {
  yOffset: number;
  rotZ: number;
  scale: number;
  pastMidpoint: boolean;
}

export interface SlamDropFrame {
  yOffset: number;
  rotX: number;
  scale: number;
  hasLanded: boolean;
}

export interface CollisionHitFrame {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  scale: number;
}

export interface ZoneCoord {
  isPlayer: boolean;
  zoneType: 'MONSTER' | 'SPELL_TRAP';
  index: number;
  x: number;
  z: number;
}

export interface ParticleVFX {
  points: THREE.Points;
  velocities: THREE.Vector3[];
  gravity: number;
  drag: number;
  createdAt: number;
  duration: number;
  initialOpacity: number;
}

export interface ShockwaveVFX {
  mesh: THREE.Mesh;
  createdAt: number;
  duration: number;
  startScale: number;
  endScale: number;
  initialOpacity: number;
  riseSpeed: number;
  spinSpeed: number;
}

export interface FlashCoreVFX {
  mesh: THREE.Mesh;
  createdAt: number;
  duration: number;
  startScale: number;
  endScale: number;
  initialOpacity: number;
}

export interface ShardVFX {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotVelocity: THREE.Vector3;
  gravity: number;
  createdAt: number;
  duration: number;
  initialScale: number;
}

export interface LightningBoltVFX {
  line: THREE.Line;
  createdAt: number;
  duration: number;
}

export interface SharedVfxGeometries {
  ring: THREE.RingGeometry;
  sphere: THREE.SphereGeometry;
  shard: THREE.BoxGeometry;
}

export interface FieldCardVisual {
  uid: string;
  mesh: THREE.Mesh;
  sideMaterial: THREE.MeshBasicMaterial;
  frontMaterial: THREE.MeshBasicMaterial;
  backMaterial: THREE.MeshBasicMaterial;
  baseX: number;
  baseZ: number;
  isPlayer: boolean;
  zoneType: 'MONSTER' | 'SPELL_TRAP';
  index: number;
  isFaceDown: boolean;
  isDefense: boolean;
  targetRotY: number;
  currentRotY: number;
}

export interface ActiveLungeAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number;
  targetIndex: number | null;
  startedAt: number;
  duration: number;
  impactSpawned: boolean;
}

export interface ActiveFlipAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number;
  isRevealFromFaceDown: boolean;
  startedAt: number;
  duration: number;
  sparkSpawned: boolean;
}

export interface ActiveSlamAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number;
  startedAt: number;
  duration: number;
  dustSpawned: boolean;
}

export interface ActiveHitAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number | null;
  startedAt: number;
  duration: number;
}

export interface HandVisualItem {
  uid: string;
  mesh: THREE.Mesh;
  frontMat: THREE.MeshBasicMaterial;
  index: number;
  total: number;
}

export interface TacticalPillItem {
  key: string;
  left: string;
  top: string;
  label: string;
  subLabel?: string;
  isPlayer: boolean;
  isDefense: boolean;
  isFaceDown: boolean;
  isAttacker: boolean;
  isBuffed?: boolean;
  isSelectable?: boolean;
  isSelectedTarget?: boolean;
  isSpellTrapTarget?: boolean;
}

export interface FlankBadgeItem {
  key: string;
  kind: 'deck' | 'gy';
  left: string;
  top: string;
  label: string;
  title: string;
  tone: string;
}

export interface ProjectedZoneDamageItem {
  amount: number;
  left: string;
  top: string;
  isPlayer: boolean;
}
