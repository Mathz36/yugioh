import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { CardInstance } from '@duel/duel-types';
import {
  createHybridRenderer,
  disposeSceneResources,
  RendererBackendType,
} from './webgpuCore';
import {
  createCardBackTexture,
  createCardFaceTexture,
} from './cardTextureGenerator';
import { computeResponsiveCameraFov } from '../../utils/responsiveLayout';
import {
  SwordsIcon,
  ShieldIcon,
  EyeOffIcon,
  DeckCardsIcon,
  SkullIcon,
  CrosshairIcon,
} from '../icons/HudIcons';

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
  /** Optional: always-visible, larger stat labels per monster uid (used by the Forbidden Memories mode). */
  persistentStatLabels?: Record<string, { label: string; subLabel?: string }>;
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

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeInQuart = (t: number): number => t * t * t * t;

/**
 * Pure 60 FPS keyframe evaluator for 3D Attack Lunge:
 * Wind-up -> High-speed directional charge -> Collision hit-stop -> Smooth recoil return.
 */
export function computeAttackLungeState(
  rawProgress: number,
  originX: number,
  originZ: number,
  targetX: number,
  targetZ: number,
  isPlayer: boolean
): AttackLungeFrame {
  const t = clamp01(rawProgress);
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const dist = Math.hypot(dx, dz);
  const dirX = dist > 0.001 ? dx / dist : 0;
  const dirZ = dist > 0.001 ? dz / dist : isPlayer ? -1 : 1;

  // Stop just at card-edge collision distance so meshes clash crisply instead of clipping through center
  const strikeRatio = dist > 1.2 ? Math.min(0.92, (dist - 0.55) / dist) : 0.72;
  const strikeX = originX + dx * strikeRatio;
  const strikeZ = originZ + dz * strikeRatio;
  const windupSign = isPlayer ? 1 : -1;
  const aimYaw = dist > 0.05 ? Math.atan2(dx, Math.abs(dz)) * (isPlayer ? -0.45 : 0.45) : 0;

  // Phase 1: Wind-up anticipation (0.00 -> 0.16)
  if (t < 0.16) {
    const u = easeOutCubic(t / 0.16);
    return {
      x: originX - dirX * 0.38 * u,
      y: 0.055 + 0.42 * u,
      z: originZ - dirZ * 0.38 * u,
      pitchX: 0.24 * windupSign * u,
      yawOffset: aimYaw * u,
      scale: 1 + 0.09 * u,
      phase: 'WINDUP',
    };
  }

  // Phase 2: Aggressive charge toward target (0.16 -> 0.48)
  if (t < 0.48) {
    const u = easeInQuart((t - 0.16) / 0.32);
    const startX = originX - dirX * 0.38;
    const startZ = originZ - dirZ * 0.38;
    const arcLift = Math.sin(u * Math.PI) * 0.65;
    return {
      x: THREE.MathUtils.lerp(startX, strikeX, u),
      y: 0.475 + arcLift + 0.12 * u,
      z: THREE.MathUtils.lerp(startZ, strikeZ, u),
      pitchX: THREE.MathUtils.lerp(0.24, -0.34, u) * windupSign,
      yawOffset: aimYaw,
      scale: 1.09 + 0.17 * u,
      phase: 'CHARGE',
    };
  }

  // Phase 3: Collision hit-stop vibration (0.48 -> 0.58)
  if (t < 0.58) {
    const u = (t - 0.48) / 0.1;
    const jitter = Math.sin(u * Math.PI * 6) * 0.09 * (1 - u);
    return {
      x: strikeX + jitter,
      y: 0.58 - 0.14 * Math.sin(u * Math.PI),
      z: strikeZ + jitter * 0.6,
      pitchX: -0.28 * windupSign * (1 - u * 0.3),
      yawOffset: aimYaw,
      scale: 1.26 - 0.06 * u,
      phase: 'IMPACT',
    };
  }

  // Phase 4: Recoil and smooth return to home zone (0.58 -> 1.00)
  const u = easeOutCubic((t - 0.58) / 0.42);
  return {
    x: THREE.MathUtils.lerp(strikeX, originX, u),
    y: THREE.MathUtils.lerp(0.55, 0.055, u) + Math.sin(u * Math.PI) * 0.22,
    z: THREE.MathUtils.lerp(strikeZ, originZ, u),
    pitchX: THREE.MathUtils.lerp(-0.2, 0, u) * windupSign,
    yawOffset: THREE.MathUtils.lerp(aimYaw, 0, u),
    scale: THREE.MathUtils.lerp(1.2, 1.0, u),
    phase: 'RETURN',
  };
}

/**
 * Pure 60 FPS keyframe evaluator for 3D Flip Reveal (180-degree rotation with clearance lift).
 * When revealing from face-down, local Z rotates PI -> 0 so Y- (card back) smoothly flips into Y+ (card face).
 */
export function computeFlipRevealState(
  rawProgress: number,
  isRevealFromFaceDown: boolean = true
): FlipRevealFrame {
  const t = clamp01(rawProgress);
  if (!isRevealFromFaceDown) {
    // Face-up battle position pivot (ATK <-> DEF)
    return {
      yOffset: Math.sin(t * Math.PI) * 0.45,
      rotZ: 0,
      scale: 1 + Math.sin(t * Math.PI) * 0.08,
      pastMidpoint: t >= 0.5,
    };
  }

  const eased = easeInOutCubic(t);
  // Subtle settling bounce at the very end without clipping into the board
  const bounce = t > 0.84 ? Math.sin(((t - 0.84) / 0.16) * Math.PI) * 0.08 : 0;
  return {
    yOffset: Math.sin(t * Math.PI) * 1.18 + bounce,
    rotZ: Math.PI * (1 - eased),
    scale: 1 + Math.sin(t * Math.PI) * 0.16,
    pastMidpoint: t >= 0.48,
  };
}

/**
 * Pure 60 FPS keyframe evaluator for Summon / Set Card Slam drop.
 */
export function computeSlamDropState(rawProgress: number): SlamDropFrame {
  const t = clamp01(rawProgress);
  if (t < 0.58) {
    const u = t / 0.58;
    const drop = 1 - u * u * u;
    return {
      yOffset: 2.35 * drop,
      rotX: -0.28 * drop,
      scale: 1 + 0.24 * drop,
      hasLanded: false,
    };
  }

  const v = (t - 0.58) / 0.42;
  const bounce = Math.sin(v * Math.PI) * 0.18 * (1 - v);
  return {
    yOffset: bounce,
    rotX: Math.sin(v * Math.PI) * 0.06 * (1 - v),
    scale: 1 + Math.sin(v * Math.PI) * 0.04 * (1 - v),
    hasLanded: true,
  };
}

/**
 * Pure 60 FPS keyframe evaluator for Collision Recoil & Hit-Shake on the struck card.
 */
export function computeCollisionHitState(
  rawProgress: number,
  isPlayerTarget: boolean
): CollisionHitFrame {
  const t = clamp01(rawProgress);
  const decay = 1 - t;
  const shakeX = Math.sin(t * Math.PI * 10) * 0.24 * decay;
  const shakeZ = Math.cos(t * Math.PI * 8) * 0.12 * decay;
  const knockbackDir = isPlayerTarget ? 1 : -1;
  const knockbackZ = Math.sin(t * Math.PI) * 0.36 * knockbackDir * decay;

  return {
    offsetX: shakeX,
    offsetY: Math.sin(t * Math.PI) * 0.22 * decay,
    offsetZ: shakeZ + knockbackZ,
    scale: 1 - Math.sin(t * Math.PI) * 0.08 * decay,
  };
}

/**
 * Computes the 3D spatial transform for a card in the player's or opponent's hand
 * arranged in a clean, straight horizontal line (zero fan / zero arc).
 */
export function computeHandCardTransform(
  index: number,
  totalCards: number,
  isPlayer: boolean,
  isSelected: boolean = false,
  isHovered: boolean = false
): HandCardTransform {
  const safeTotal = Math.max(1, totalCards);
  const centerIndex = (safeTotal - 1) / 2;

  if (isPlayer) {
    const maxSpan = 8.8;
    const spacing =
      safeTotal <= 1 ? 0 : Math.min(1.62, maxSpan / Math.max(1, safeTotal - 1));
    const x = (index - centerIndex) * spacing;
    const baseY = 0.55;
    const baseZ = 7.15;
    const baseRotX = -0.92;

    if (isSelected || isHovered) {
      return {
        x,
        y: baseY + (isSelected ? 0.42 : 0.32),
        z: baseZ - (isSelected ? 0.28 : 0.2),
        rotX: baseRotX,
        rotY: 0,
        rotZ: 0,
        scale: isSelected ? 1.15 : 1.12,
      };
    }

    return {
      x,
      y: baseY,
      z: baseZ,
      rotX: baseRotX,
      rotY: 0,
      rotZ: 0,
      scale: 1.0,
    };
  }

  const maxSpan = 7.8;
  const spacing =
    safeTotal <= 1 ? 0 : Math.min(1.52, maxSpan / Math.max(1, safeTotal - 1));
  const x = (index - centerIndex) * spacing;

  return {
    x,
    y: 0.55,
    z: -6.15,
    rotX: 0.55,
    rotY: Math.PI,
    rotZ: 0,
    scale: 0.88,
  };
}

// Standard TCG card dimensions in 3D world units
const CARD_WIDTH = 1.52;
const CARD_HEIGHT = 2.18;
const CARD_THICKNESS = 0.032;

// Generous Master Duel spacing between the 5 zone columns (-4.84, -2.42, 0, +2.42, +4.84)
const ZONE_SPACING_X = 2.42;

// Expanded Z coordinates for the 4 field rows
const Z_PLAYER_ST = 3.85;
const Z_PLAYER_MONSTER = 1.35;
const Z_OPPONENT_MONSTER = -1.45;
const Z_OPPONENT_ST = -3.95;

// Direct attack impact Z edges
const Z_OPPONENT_DIRECT_TARGET = -5.15;
const Z_PLAYER_DIRECT_TARGET = 5.25;

// Animation durations (ms)
const LUNGE_DURATION_MS = 540;
const FLIP_DURATION_MS = 480;
const SLAM_DURATION_MS = 420;
const HIT_DURATION_MS = 420;

// Elevated camera positioning so the table sits centered with clear room for both straight 3D hands
const CAM_POS = new THREE.Vector3(0, 16.2, 9.8);
const CAM_LOOK_AT = new THREE.Vector3(0, -0.7, 1.25);

export function getZoneWorldCoord(
  isPlayer: boolean,
  zoneType: 'MONSTER' | 'SPELL_TRAP',
  index: number
): { x: number; z: number } {
  const x = (index - 2) * ZONE_SPACING_X;
  const z =
    zoneType === 'MONSTER'
      ? isPlayer
        ? Z_PLAYER_MONSTER
        : Z_OPPONENT_MONSTER
      : isPlayer
      ? Z_PLAYER_ST
      : Z_OPPONENT_ST;
  return { x, z };
}

interface ZoneCoord {
  isPlayer: boolean;
  zoneType: 'MONSTER' | 'SPELL_TRAP';
  index: number;
  x: number;
  z: number;
}

interface ParticleVFX {
  points: THREE.Points;
  velocities: THREE.Vector3[];
  gravity: number;
  drag: number;
  createdAt: number;
  duration: number;
  initialOpacity: number;
}

interface ShockwaveVFX {
  mesh: THREE.Mesh;
  createdAt: number;
  duration: number;
  startScale: number;
  endScale: number;
  initialOpacity: number;
  riseSpeed: number;
  spinSpeed: number;
}

interface FlashCoreVFX {
  mesh: THREE.Mesh;
  createdAt: number;
  duration: number;
  startScale: number;
  endScale: number;
  initialOpacity: number;
}

interface ShardVFX {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotVelocity: THREE.Vector3;
  gravity: number;
  createdAt: number;
  duration: number;
  initialScale: number;
}

interface LightningBoltVFX {
  line: THREE.Line;
  createdAt: number;
  duration: number;
}

interface FieldCardVisual {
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

interface ActiveLungeAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number;
  targetIndex: number | null;
  startedAt: number;
  duration: number;
  impactSpawned: boolean;
}

interface ActiveFlipAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number;
  isRevealFromFaceDown: boolean;
  startedAt: number;
  duration: number;
  sparkSpawned: boolean;
}

interface ActiveSlamAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number;
  startedAt: number;
  duration: number;
  dustSpawned: boolean;
}

interface ActiveHitAnim {
  key: string;
  isPlayer: boolean;
  zoneIndex: number | null;
  startedAt: number;
  duration: number;
}

interface HandVisualItem {
  uid: string;
  mesh: THREE.Mesh;
  frontMat: THREE.MeshBasicMaterial;
  index: number;
  total: number;
}

/**
 * Safely disposes mesh materials without disposing shared/cached THREE.Texture maps.
 */
function disposeMaterialOnly(mat: THREE.Material | THREE.Material[] | undefined): void {
  if (!mat) return;
  const list = Array.isArray(mat) ? mat : [mat];
  const seen = new Set<THREE.Material>();
  for (const m of list) {
    if (m && !seen.has(m)) {
      seen.add(m);
      try {
        m.dispose();
      } catch {}
    }
  }
}

/**
 * Generates a carved ancient slate/obsidian stone & aged bronze/gold playmat surface texture.
 */
function createPlaymatSurfaceTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return new THREE.Texture();
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new THREE.Texture();
  }

  const grad = ctx.createRadialGradient(512, 384, 40, 512, 384, 640);
  grad.addColorStop(0, '#1c1917');
  grad.addColorStop(0.55, '#141210');
  grad.addColorStop(1, '#0c0a09');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 768);

  ctx.strokeStyle = '#926c35';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 992, 736);

  ctx.strokeStyle = 'rgba(146, 108, 53, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 964, 708);

  ctx.save();
  ctx.translate(512, 384);
  ctx.strokeStyle = 'rgba(146, 108, 53, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(120, 92, 50, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(146, 108, 53, 0.24)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -114);
  ctx.lineTo(108, 78);
  ctx.lineTo(-108, 78);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper predicate for tactical stat pills visibility
 * (appears strictly on hover, during attack declaration, or tactical targeting).
 */
export function isTacticalPillVisible(
  cardUid: string,
  hoveredCardUid: string | null,
  isAttacker: boolean,
  tacticalTargetUids: string[] = []
): boolean {
  return hoveredCardUid === cardUid || isAttacker || tacticalTargetUids.includes(cardUid);
}

export const DuelArena3D: React.FC<DuelArena3DProps> = ({
  playerMonsters,
  playerSpellTraps,
  opponentMonsters,
  opponentSpellTraps,
  playerHand = [],
  opponentHandCount = 0,
  selectedHandCardUid = null,
  onHandCardClick,
  playerDeckCount = 30,
  playerGraveyardCount = 0,
  opponentDeckCount = 30,
  opponentGraveyardCount = 0,
  languagePt = true,
  activeFieldVfx = null,
  inspectedCardUid,
  selectedAttackerZone,
  validSummonZones = [],
  validSpellTrapZones = [],
  tacticalTargetUids = [],
  selectableTargetUids = [],
  lungingZone,
  slamZone,
  targetHitZone,
  destroyedCardUids = [],
  destructionHints = [],
  flippedZones = [],
  floatingDamage = null,
  onZoneClick,
  onCardHover,
  persistentStatLabels,
  onError,
  isCameraShaking = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [, setRendererType] = useState<RendererBackendType>('WebGL2');
  const [viewportAspect, setViewportAspect] = useState<number>(16 / 9);
  const [hoveredCardUid, setHoveredCardUid] = useState<string | null>(null);

  // Stale-closure prevention refs read directly inside the 60 FPS renderLoop
  const monsterCardsRef = useRef<{ p1: (CardInstance | null)[]; p2: (CardInstance | null)[] }>({
    p1: playerMonsters,
    p2: opponentMonsters,
  });
  monsterCardsRef.current = { p1: playerMonsters, p2: opponentMonsters };

  const selectedHandCardUidRef = useRef<string | null>(selectedHandCardUid);
  selectedHandCardUidRef.current = selectedHandCardUid;

  const inspectedCardUidRef = useRef<string | null | undefined>(inspectedCardUid);
  inspectedCardUidRef.current = inspectedCardUid;

  const isCameraShakingRef = useRef<boolean>(isCameraShaking);
  isCameraShakingRef.current = isCameraShaking;

  const hoveredHandUidRef = useRef<string | null>(null);
  const lastReportedHoverUidRef = useRef<string | null>(null);

  const onZoneClickRef = useRef(onZoneClick);
  onZoneClickRef.current = onZoneClick;

  const onHandCardClickRef = useRef(onHandCardClick);
  onHandCardClickRef.current = onHandCardClick;

  const onCardHoverRef = useRef(onCardHover);
  onCardHoverRef.current = onCardHover;

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<any>(null);
  const isRendererReadyRef = useRef<boolean>(false);
  const animationFrameRef = useRef<number | null>(null);

  // Shared pooled VFX geometries (allocated once per scene, zero per-explosion GC)
  const sharedVfxGeomRef = useRef<{
    ring: THREE.RingGeometry;
    sphere: THREE.SphereGeometry;
    shard: THREE.BoxGeometry;
  } | null>(null);

  // 3D Meshes & Raycasting Targets
  const cardVisualsRef = useRef<Map<string, FieldCardVisual>>(new Map());
  const lastKnownCoordsRef = useRef<Map<string, { x: number; y: number; z: number }>>(new Map());
  const explodedUidsRef = useRef<Set<string>>(new Set());
  const zoneMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const zoneBorderMapRef = useRef<Map<string, THREE.LineSegments>>(new Map());
  const flankGroupRef = useRef<THREE.Group | null>(null);
  const handGroupRef = useRef<THREE.Group | null>(null);
  const playerHandMeshesRef = useRef<THREE.Mesh[]>([]);
  const playerHandVisualsRef = useRef<HandVisualItem[]>([]);
  const interactiveObjectsRef = useRef<THREE.Object3D[]>([]);

  // Active 60 FPS VFX pools
  const activeParticlesRef = useRef<ParticleVFX[]>([]);
  const activeShockwavesRef = useRef<ShockwaveVFX[]>([]);
  const activeFlashesRef = useRef<FlashCoreVFX[]>([]);
  const activeShardsRef = useRef<ShardVFX[]>([]);
  const activeBoltsRef = useRef<LightningBoltVFX[]>([]);

  // Continuous card animation state refs (driven by renderLoop without recreating meshes)
  const activeLungeRef = useRef<ActiveLungeAnim | null>(null);
  const activeSlamRef = useRef<ActiveSlamAnim | null>(null);
  const activeHitRef = useRef<ActiveHitAnim | null>(null);
  const activeFlipsRef = useRef<Map<string, ActiveFlipAnim>>(new Map());
  const lastLungeKeyRef = useRef<string | null>(null);
  const lastSlamKeyRef = useRef<string | null>(null);
  const lastHitKeyRef = useRef<string | null>(null);
  const wabokuRingGroupRef = useRef<THREE.Group | null>(null);

  const syncInteractiveObjects = () => {
    const fieldMeshes = Array.from(cardVisualsRef.current.values()).map((v) => v.mesh);
    interactiveObjectsRef.current = [
      ...playerHandMeshesRef.current,
      ...Array.from(zoneMeshesRef.current.values()),
      ...fieldMeshes,
    ];
  };

  // Cached Procedural + Proxy Textures for WebGPU
  const faceTexturesCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const backTextureRef = useRef<THREE.Texture | null>(null);

  const getBackTexture = (): THREE.Texture => {
    if (!backTextureRef.current) {
      backTextureRef.current = createCardBackTexture();
    }
    return backTextureRef.current;
  };

  const getCardFaceTexture = (card: CardInstance): THREE.Texture => {
    const cacheKey = `${card.data.id || card.data.name}-${languagePt ? 'pt' : 'en'}`;
    if (faceTexturesCacheRef.current.has(cacheKey)) {
      return faceTexturesCacheRef.current.get(cacheKey)!;
    }
    const texture = createCardFaceTexture(card.data, languagePt);
    faceTexturesCacheRef.current.set(cacheKey, texture);
    return texture;
  };

  // --- VFX Spawners (Object-Pooled Geometries) ---
  const spawnParticleBurst = (
    x: number,
    y: number,
    z: number,
    options: {
      colorHex?: number;
      count?: number;
      spread?: number;
      speedXZ?: number;
      speedYMin?: number;
      speedYMax?: number;
      size?: number;
      duration?: number;
      gravity?: number;
      drag?: number;
      opacity?: number;
    } = {}
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;

    const {
      colorHex = 0xf59e0b,
      count = 44,
      spread = 0.65,
      speedXZ = 4.2,
      speedYMin = 1.4,
      speedYMax = 5.2,
      size = 0.16,
      duration = 0.72,
      gravity = -5.4,
      drag = 0.96,
      opacity = 1,
    } = options;

    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities: THREE.Vector3[] = [];

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * spread;
      positions[i * 3 + 0] = x + Math.cos(angle) * radius;
      positions[i * 3 + 1] = y + Math.random() * 0.35;
      positions[i * 3 + 2] = z + Math.sin(angle) * radius;

      const radialSpeed = (0.35 + Math.random() * 0.65) * speedXZ;
      velocities.push(
        new THREE.Vector3(
          Math.cos(angle) * radialSpeed,
          speedYMin + Math.random() * (speedYMax - speedYMin),
          Math.sin(angle) * radialSpeed
        )
      );
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: colorHex,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    activeParticlesRef.current.push({
      points,
      velocities,
      gravity,
      drag,
      createdAt: performance.now(),
      duration,
      initialOpacity: opacity,
    });
  };

  const spawnShockwaveRing = (
    x: number,
    y: number,
    z: number,
    options: {
      colorHex?: number;
      startScale?: number;
      endScale?: number;
      duration?: number;
      opacity?: number;
      tiltX?: number;
      tiltZ?: number;
      riseSpeed?: number;
      spinSpeed?: number;
    } = {}
  ) => {
    const scene = sceneRef.current;
    const shared = sharedVfxGeomRef.current;
    if (!scene || !shared) return;

    const {
      colorHex = 0xfbbf24,
      startScale = 0.25,
      endScale = 2.8,
      duration = 0.45,
      opacity = 0.92,
      tiltX = -Math.PI / 2,
      tiltZ = 0,
      riseSpeed = 0.25,
      spinSpeed = 0,
    } = options;

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(shared.ring, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(tiltX, 0, tiltZ);
    mesh.scale.setScalar(startScale);
    scene.add(mesh);

    activeShockwavesRef.current.push({
      mesh,
      createdAt: performance.now(),
      duration,
      startScale,
      endScale,
      initialOpacity: opacity,
      riseSpeed,
      spinSpeed,
    });
  };

  const spawnFlashCore = (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    duration: number,
    opacity: number = 0.95
  ) => {
    const scene = sceneRef.current;
    const shared = sharedVfxGeomRef.current;
    if (!scene || !shared) return;

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(shared.sphere, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startScale);
    scene.add(mesh);

    activeFlashesRef.current.push({
      mesh,
      createdAt: performance.now(),
      duration,
      startScale,
      endScale,
      initialOpacity: opacity,
    });
  };

  const spawnCardShatterShards = (
    x: number,
    y: number,
    z: number,
    count: number = 16,
    palette: number[] = [0xfef3c7, 0xf59e0b, 0xef4444, 0x78350f, 0x292524]
  ) => {
    const scene = sceneRef.current;
    const shared = sharedVfxGeomRef.current;
    if (!scene || !shared) return;

    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const color = palette[i % palette.length]!;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
      });
      const mesh = new THREE.Mesh(shared.shard, mat);
      const offsetX = (Math.random() - 0.5) * CARD_WIDTH * 0.85;
      const offsetZ = (Math.random() - 0.5) * CARD_HEIGHT * 0.85;
      mesh.position.set(x + offsetX, y + 0.1 + Math.random() * 0.22, z + offsetZ);

      const angle = Math.atan2(offsetZ, offsetX) + (Math.random() - 0.5) * 0.7;
      const speed = 2.0 + Math.random() * 4.4;
      const initialScale = 0.65 + Math.random() * 0.85;
      mesh.scale.set(initialScale * (0.7 + Math.random() * 0.6), 1, initialScale);
      scene.add(mesh);

      activeShardsRef.current.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.8 + Math.random() * 4.8,
          Math.sin(angle) * speed
        ),
        rotVelocity: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        gravity: -10.5,
        createdAt: now,
        duration: 0.58 + Math.random() * 0.24,
        initialScale,
      });
    }
  };

  const spawnLightningBolt = (x: number, z: number, colorHex: number = 0xfef08a) => {
    const scene = sceneRef.current;
    if (!scene) return;

    const segments = 10;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const py = THREE.MathUtils.lerp(12.5, 0.08, frac);
      const jitter = i === 0 || i === segments ? 0 : 0.48;
      pts.push(
        new THREE.Vector3(
          x + (Math.random() - 0.5) * jitter * 2,
          py,
          z + (Math.random() - 0.5) * jitter * 2
        )
      );
    }
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geom, mat);
    scene.add(line);

    activeBoltsRef.current.push({
      line,
      createdAt: performance.now(),
      duration: 0.42,
    });
  };

  // Multi-layer 3D Destruction Explosion (Flash + Double Shockwave + Shards + Dual Ember Clouds)
  const spawnExplosionVFX = (x: number, y: number, z: number, primaryHex: number = 0xf97316) => {
    spawnFlashCore(x, y + 0.35, z, 0xfffbeb, 0.2, 1.55, 0.24, 0.98);
    spawnFlashCore(x, y + 0.3, z, primaryHex, 0.25, 2.05, 0.42, 0.72);
    spawnShockwaveRing(x, y + 0.14, z, {
      colorHex: 0xef4444,
      startScale: 0.25,
      endScale: 3.4,
      duration: 0.48,
      opacity: 0.95,
    });
    spawnShockwaveRing(x, y + 0.22, z, {
      colorHex: 0xfde68a,
      startScale: 0.15,
      endScale: 2.5,
      duration: 0.36,
      opacity: 0.9,
      tiltX: -Math.PI / 2 + 0.22,
      spinSpeed: 3.2,
    });
    spawnCardShatterShards(x, y, z, 16);
    spawnParticleBurst(x, y + 0.18, z, {
      colorHex: 0xfbbf24,
      count: 34,
      speedXZ: 5.2,
      speedYMin: 2.0,
      speedYMax: 6.4,
      size: 0.19,
      duration: 0.68,
      gravity: -5.8,
    });
    spawnParticleBurst(x, y + 0.12, z, {
      colorHex: 0xef4444,
      count: 28,
      speedXZ: 3.8,
      speedYMin: 1.2,
      speedYMax: 4.5,
      size: 0.24,
      duration: 0.78,
      gravity: -3.2,
      opacity: 0.85,
    });
  };

  // 3D Collision Impact VFX (Attack clash or direct hit on LP row)
  const spawnCollisionVFX = (x: number, y: number, z: number, isDirectAttack: boolean = false) => {
    spawnFlashCore(
      x,
      y + 0.38,
      z,
      isDirectAttack ? 0xfef08a : 0xffffff,
      0.16,
      isDirectAttack ? 1.85 : 1.25,
      0.22,
      0.95
    );
    spawnShockwaveRing(x, y + 0.26, z, {
      colorHex: isDirectAttack ? 0xef4444 : 0xf59e0b,
      startScale: 0.2,
      endScale: isDirectAttack ? 3.5 : 2.35,
      duration: 0.36,
      opacity: 0.95,
    });
    spawnShockwaveRing(x, y + 0.32, z, {
      colorHex: 0xfffbeb,
      startScale: 0.18,
      endScale: isDirectAttack ? 2.4 : 1.75,
      duration: 0.26,
      opacity: 0.9,
      tiltX: -Math.PI / 3,
      tiltZ: 0.35,
    });
    spawnParticleBurst(x, y + 0.3, z, {
      colorHex: isDirectAttack ? 0xef4444 : 0xfde68a,
      count: isDirectAttack ? 38 : 26,
      spread: 0.35,
      speedXZ: isDirectAttack ? 6.2 : 4.8,
      speedYMin: 1.4,
      speedYMax: 4.8,
      size: 0.16,
      duration: 0.46,
      gravity: -6.2,
    });
  };

  // 3D Flip Reveal VFX (Golden ring + soft spark chime burst)
  const spawnFlipRevealVFX = (x: number, y: number, z: number) => {
    spawnShockwaveRing(x, y + 0.12, z, {
      colorHex: 0xfbbf24,
      startScale: 0.35,
      endScale: 2.25,
      duration: 0.44,
      opacity: 0.88,
      riseSpeed: 0.65,
    });
    spawnParticleBurst(x, y + 0.25, z, {
      colorHex: 0xfef3c7,
      count: 20,
      spread: 0.6,
      speedXZ: 2.3,
      speedYMin: 1.8,
      speedYMax: 3.9,
      size: 0.14,
      duration: 0.52,
      gravity: -2.0,
    });
  };

  // 3D Summon / Set Slam Landing Dust Ring
  const spawnSlamDustVFX = (x: number, y: number, z: number) => {
    spawnShockwaveRing(x, y + 0.06, z, {
      colorHex: 0xd97706,
      startScale: 0.45,
      endScale: 2.15,
      duration: 0.36,
      opacity: 0.72,
      riseSpeed: 0.08,
    });
    spawnParticleBurst(x, y + 0.08, z, {
      colorHex: 0xd6d3d1,
      count: 14,
      spread: 0.75,
      speedXZ: 2.4,
      speedYMin: 0.4,
      speedYMax: 1.5,
      size: 0.13,
      duration: 0.38,
      gravity: -1.8,
      opacity: 0.55,
    });
  };

  // Spatial coordinates for all 20 field zones
  const zoneCoords: ZoneCoord[] = useMemo(() => {
    const coords: ZoneCoord[] = [];
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * ZONE_SPACING_X;
      coords.push({ isPlayer: true, zoneType: 'SPELL_TRAP', index: i, x, z: Z_PLAYER_ST });
      coords.push({ isPlayer: true, zoneType: 'MONSTER', index: i, x, z: Z_PLAYER_MONSTER });
      coords.push({ isPlayer: false, zoneType: 'MONSTER', index: i, x, z: Z_OPPONENT_MONSTER });
      coords.push({ isPlayer: false, zoneType: 'SPELL_TRAP', index: i, x, z: Z_OPPONENT_ST });
    }
    return coords;
  }, []);

  // Project 3D world position to 2D percentage coordinates for tactical HUD pills & floating damage
  const projectToScreenPercent = useMemo(() => {
    const fov = computeResponsiveCameraFov(viewportAspect);
    const cam = new THREE.PerspectiveCamera(fov, viewportAspect, 0.1, 100);
    cam.position.copy(CAM_POS);
    cam.lookAt(CAM_LOOK_AT);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();

    return (x: number, y: number, z: number): { left: string; top: string } => {
      const vec = new THREE.Vector3(x, y, z);
      vec.project(cam);
      const left = ((vec.x + 1) / 2) * 100;
      const top = ((-vec.y + 1) / 2) * 100;
      return {
        left: `${left.toFixed(2)}%`,
        top: `${top.toFixed(2)}%`,
      };
    };
  }, [viewportAspect]);

  // 1. Initialize Three.js Scene & Hybrid WebGPU/WebGL2 Renderer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0a09);
    scene.fog = new THREE.FogExp2(0x0c0a09, 0.015);
    sceneRef.current = scene;

    // Allocate shared VFX geometries once
    sharedVfxGeomRef.current = {
      ring: new THREE.RingGeometry(0.42, 0.56, 32),
      sphere: new THREE.SphereGeometry(0.42, 16, 12),
      shard: new THREE.BoxGeometry(0.28, 0.028, 0.34),
    };

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const initialAspect = width / Math.max(1, height);
    setViewportAspect(initialAspect);

    let isMounted = true;
    isRendererReadyRef.current = false;

    const camera = new THREE.PerspectiveCamera(
      computeResponsiveCameraFov(initialAspect),
      initialAspect,
      0.1,
      100
    );
    camera.position.copy(CAM_POS);
    camera.lookAt(CAM_LOOK_AT);
    cameraRef.current = camera;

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
    flankGroupRef.current = flankGroup;

    const handGroup = new THREE.Group();
    scene.add(handGroup);
    handGroupRef.current = handGroup;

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
    wabokuRingGroupRef.current = wabokuGroup;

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

    zoneMeshesRef.current.clear();
    zoneBorderMapRef.current.clear();
    interactiveObjectsRef.current = [];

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
      zoneMeshesRef.current.set(zoneKey, zoneMesh);
      zoneBorderMapRef.current.set(zoneKey, borderLines);
      interactiveObjectsRef.current.push(zoneMesh);
      scene.add(zoneMesh);
      scene.add(borderLines);
    });

    // Initialize Hybrid Renderer (WebGPU -> WebGL2 fallback)
    createHybridRenderer({ antialias: true, alpha: true })
      .then(({ renderer, backend }) => {
        if (!isMounted || !container) {
          disposeSceneResources(scene, renderer);
          return;
        }
        const cw = container.clientWidth || width;
        const ch = container.clientHeight || height;
        if (typeof renderer.setSize === 'function') {
          renderer.setSize(cw, ch);
        }
        if (typeof renderer.setPixelRatio === 'function') {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        }
        if (renderer.shadowMap) {
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }

        container.innerHTML = '';
        if (renderer.domElement && renderer.domElement instanceof Node) {
          renderer.domElement.style.width = '100%';
          renderer.domElement.style.height = '100%';
          renderer.domElement.style.display = 'block';
          container.appendChild(renderer.domElement);
        }
        rendererRef.current = renderer;
        isRendererReadyRef.current = true;
        setRendererType(backend);
      })
      .catch((err) => {
        if (onErrorRef.current) onErrorRef.current(err);
      });

    // Precision Raycasting (Mouse + Mobile Touch)
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const triggerRaycastClick = (clientX: number, clientY: number) => {
      if (!isRendererReadyRef.current) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(interactiveObjectsRef.current, false);

      for (const hit of intersects) {
        const data = hit.object.userData;
        if (!data) continue;

        if (data.isHandCard && data.cardInstance) {
          if (onCardHoverRef.current) {
            onCardHoverRef.current(data.cardInstance);
          }
          if (onHandCardClickRef.current) {
            onHandCardClickRef.current(data.cardInstance);
          }
          break;
        }

        if ((data.isCardMesh || data.isZoneSlot) && onZoneClickRef.current) {
          if (data.cardInstance && onCardHoverRef.current) {
            onCardHoverRef.current(data.cardInstance);
          }
          onZoneClickRef.current(data.isPlayer, data.zoneType, data.index);
          break;
        }
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!isRendererReadyRef.current) return;
      // Avoid sticky hover tooltips on mobile touchscreens
      if (event.pointerType === 'touch') return;

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(interactiveObjectsRef.current, false);

      let hoveredCard: CardInstance | null = null;
      let nextHoveredHandUid: string | null = null;
      let hasInteractive = false;

      for (const hit of intersects) {
        const data = hit.object.userData;
        if (data?.isHandCard && data?.cardInstance) {
          if (!hoveredCard) {
            hoveredCard = data.cardInstance;
            nextHoveredHandUid = data.cardInstance.uid;
          }
          hasInteractive = true;
          break;
        }
        if (data?.cardInstance && !hoveredCard) {
          hoveredCard = data.cardInstance;
        }
        if (!hoveredCard && data?.isZoneSlot && data.zoneType === 'MONSTER') {
          const list = data.isPlayer ? monsterCardsRef.current.p1 : monsterCardsRef.current.p2;
          const m = list[data.index];
          if (m) {
            hoveredCard = m;
          }
        }
        if (data?.isCardMesh || data?.isZoneSlot) {
          hasInteractive = true;
        }
        if (hoveredCard && hasInteractive) {
          break;
        }
      }

      hoveredHandUidRef.current = nextHoveredHandUid;
      container.style.cursor = hasInteractive ? 'pointer' : 'default';

      const nextHoverUid = hoveredCard?.uid ?? null;
      if (nextHoverUid !== lastReportedHoverUidRef.current) {
        lastReportedHoverUidRef.current = nextHoverUid;
        setHoveredCardUid(nextHoverUid);
        if (onCardHoverRef.current) {
          onCardHoverRef.current(hoveredCard);
        }
      }
    };

    const handlePointerLeave = () => {
      hoveredHandUidRef.current = null;
      lastReportedHoverUidRef.current = null;
      setHoveredCardUid(null);
      container.style.cursor = 'default';
      if (onCardHoverRef.current) {
        onCardHoverRef.current(null);
      }
    };

    let lastRaycastClickTime = 0;
    const executeRaycastFromEvent = (clientX: number, clientY: number) => {
      const now = performance.now();
      if (now - lastRaycastClickTime < 150) return;
      lastRaycastClickTime = now;
      triggerRaycastClick(clientX, clientY);
    };

    let pointerStartX = 0;
    let pointerStartY = 0;

    const handlePointerDown = (event: PointerEvent) => {
      pointerStartX = event.clientX;
      pointerStartY = event.clientY;
    };

    const handlePointerUp = (event: PointerEvent) => {
      const dx = event.clientX - pointerStartX;
      const dy = event.clientY - pointerStartY;
      const dist = Math.hypot(dx, dy);
      const tolerance = event.pointerType === 'touch' ? 34 : 25;

      if (dist < tolerance) {
        executeRaycastFromEvent(event.clientX, event.clientY);
      }
    };

    const handleClick = (event: MouseEvent) => {
      executeRaycastFromEvent(event.clientX, event.clientY);
    };

    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerleave', handlePointerLeave);
    container.addEventListener('pointerdown', handlePointerDown);
    container.addEventListener('pointerup', handlePointerUp);
    container.addEventListener('click', handleClick);

    // Continuous 60/120 FPS Render Loop (Hand, Attack Lunge, Flip 180°, Slam, Hit Recoil, Explosions, Camera Shake)
    const clock = new THREE.Clock();
    const renderLoop = () => {
      const rawDelta = clock.getDelta();
      const delta = Math.min(rawDelta, 0.05);
      const elapsed = clock.getElapsedTime();
      const now = performance.now();
      const lerpAlpha = Math.min(1, delta * 15);

      // A) Smoothly interpolate 3D player hand visual meshes without moving stationary hitboxes
      for (const item of playerHandVisualsRef.current) {
        const isSelected = selectedHandCardUidRef.current === item.uid;
        const isHovered = hoveredHandUidRef.current === item.uid;
        const target = computeHandCardTransform(
          item.index,
          item.total,
          true,
          isSelected,
          isHovered
        );

        item.mesh.position.x = THREE.MathUtils.lerp(item.mesh.position.x, target.x, lerpAlpha);
        item.mesh.position.y = THREE.MathUtils.lerp(item.mesh.position.y, target.y, lerpAlpha);
        item.mesh.position.z = THREE.MathUtils.lerp(item.mesh.position.z, target.z, lerpAlpha);

        const targetRotX = -target.rotX * 0.55;
        item.mesh.rotation.x = THREE.MathUtils.lerp(item.mesh.rotation.x, targetRotX, lerpAlpha);
        item.mesh.rotation.y = THREE.MathUtils.lerp(item.mesh.rotation.y, target.rotY, lerpAlpha);
        item.mesh.rotation.z = THREE.MathUtils.lerp(item.mesh.rotation.z, target.rotZ, lerpAlpha);

        const nextScale = THREE.MathUtils.lerp(item.mesh.scale.x, target.scale, lerpAlpha);
        item.mesh.scale.setScalar(nextScale);
      }

      // B) Clean up completed transient card animations
      const lungeAnim = activeLungeRef.current;
      if (lungeAnim && now - lungeAnim.startedAt > lungeAnim.duration + 60) {
        activeLungeRef.current = null;
      }
      const slamAnim = activeSlamRef.current;
      if (slamAnim && now - slamAnim.startedAt > slamAnim.duration + 60) {
        activeSlamRef.current = null;
      }
      const hitAnim = activeHitRef.current;
      if (hitAnim && now - hitAnim.startedAt > hitAnim.duration + 60) {
        activeHitRef.current = null;
      }
      activeFlipsRef.current.forEach((flip, key) => {
        if (now - flip.startedAt > flip.duration + 60) {
          activeFlipsRef.current.delete(key);
        }
      });

      // C) Animate every 3D card mesh on the field smoothly at 60 FPS
      cardVisualsRef.current.forEach((visual) => {
        let posX = visual.baseX;
        let posY = 0.055;
        let posZ = visual.baseZ;
        let rotX = 0;
        let rotZ = 0;
        let scale = 1;

        // Smooth battle-position pivot (ATK <-> DEF)
        visual.currentRotY = THREE.MathUtils.lerp(
          visual.currentRotY,
          visual.targetRotY,
          Math.min(1, delta * 14)
        );
        let rotY = visual.currentRotY;

        // Subtle inspection hover elevation
        if (inspectedCardUidRef.current === visual.uid) {
          posY = Math.max(posY, 0.16);
        }

        // 1. Summon / Set Slam Drop
        const activeSlam = activeSlamRef.current;
        if (
          activeSlam &&
          activeSlam.isPlayer === visual.isPlayer &&
          activeSlam.zoneIndex === visual.index &&
          visual.zoneType === 'MONSTER'
        ) {
          const progress = clamp01((now - activeSlam.startedAt) / activeSlam.duration);
          const slam = computeSlamDropState(progress);
          posY += slam.yOffset;
          rotX += slam.rotX;
          scale *= slam.scale;
          if (slam.hasLanded && !activeSlam.dustSpawned) {
            activeSlam.dustSpawned = true;
            spawnSlamDustVFX(visual.baseX, 0.04, visual.baseZ);
          }
        }

        // 2. Flip 180-degree Reveal / Position Pivot
        const flipKey = `${visual.isPlayer ? 'p1' : 'p2'}-${visual.index}`;
        const activeFlip = activeFlipsRef.current.get(flipKey);
        if (activeFlip && visual.zoneType === 'MONSTER') {
          const progress = clamp01((now - activeFlip.startedAt) / activeFlip.duration);
          const flip = computeFlipRevealState(progress, activeFlip.isRevealFromFaceDown);
          posY += flip.yOffset;
          rotZ += flip.rotZ;
          scale *= flip.scale;
          if (activeFlip.isRevealFromFaceDown && flip.pastMidpoint && !activeFlip.sparkSpawned) {
            activeFlip.sparkSpawned = true;
            spawnFlipRevealVFX(visual.baseX, 0.08, visual.baseZ);
          }
        }

        // 3. Attack Lunge (Wind-Up -> Charge -> Collision Hit-Stop -> Return)
        const activeLunge = activeLungeRef.current;
        if (
          activeLunge &&
          activeLunge.isPlayer === visual.isPlayer &&
          activeLunge.zoneIndex === visual.index &&
          visual.zoneType === 'MONSTER'
        ) {
          const progress = clamp01((now - activeLunge.startedAt) / activeLunge.duration);
          const isDirect = activeLunge.targetIndex === null || activeLunge.targetIndex === undefined;
          const targetX = isDirect
            ? visual.baseX * 0.35
            : (activeLunge.targetIndex! - 2) * ZONE_SPACING_X;
          const targetZ = isDirect
            ? visual.isPlayer
              ? Z_OPPONENT_DIRECT_TARGET
              : Z_PLAYER_DIRECT_TARGET
            : visual.isPlayer
            ? Z_OPPONENT_MONSTER
            : Z_PLAYER_MONSTER;

          const lunge = computeAttackLungeState(
            progress,
            visual.baseX,
            visual.baseZ,
            targetX,
            targetZ,
            visual.isPlayer
          );
          posX = lunge.x;
          posY = lunge.y;
          posZ = lunge.z;
          rotX = lunge.pitchX;
          rotY = visual.targetRotY + lunge.yawOffset;
          scale = lunge.scale;

          if (!activeLunge.impactSpawned && progress >= 0.46) {
            activeLunge.impactSpawned = true;
            spawnCollisionVFX(
              THREE.MathUtils.lerp(lunge.x, targetX, 0.5),
              0.22,
              THREE.MathUtils.lerp(lunge.z, targetZ, 0.5),
              isDirect
            );
          }
        }

        // 4. Collision Hit Recoil / Shake on Struck Card
        const activeHit = activeHitRef.current;
        if (
          activeHit &&
          activeHit.isPlayer === visual.isPlayer &&
          activeHit.zoneIndex === visual.index &&
          visual.zoneType === 'MONSTER'
        ) {
          const progress = clamp01((now - activeHit.startedAt) / activeHit.duration);
          const hit = computeCollisionHitState(progress, visual.isPlayer);
          posX += hit.offsetX;
          posY += hit.offsetY;
          posZ += hit.offsetZ;
          scale *= hit.scale;
        }

        visual.mesh.position.set(posX, posY, posZ);
        visual.mesh.rotation.set(rotX, rotY, rotZ);
        visual.mesh.scale.setScalar(scale);

        lastKnownCoordsRef.current.set(visual.uid, { x: posX, y: posY, z: posZ });
      });

      // D) Update Active Particle Bursts (with gravity & aerodynamic drag)
      activeParticlesRef.current = activeParticlesRef.current.filter((p) => {
        const age = (now - p.createdAt) / 1000;
        if (age >= p.duration) {
          scene.remove(p.points);
          p.points.geometry.dispose();
          (p.points.material as THREE.Material).dispose();
          return false;
        }

        const positions = (p.points.geometry.attributes.position as THREE.BufferAttribute)
          .array as Float32Array;
        const dragStep = Math.pow(p.drag, delta * 60);
        for (let i = 0; i < p.velocities.length; i++) {
          const v = p.velocities[i]!;
          v.x *= dragStep;
          v.z *= dragStep;
          v.y += p.gravity * delta;
          positions[i * 3 + 0] += v.x * delta;
          positions[i * 3 + 1] = Math.max(0.03, positions[i * 3 + 1]! + v.y * delta);
          positions[i * 3 + 2] += v.z * delta;
        }
        p.points.geometry.attributes.position.needsUpdate = true;
        const t = age / p.duration;
        (p.points.material as THREE.PointsMaterial).opacity = Math.max(
          0,
          p.initialOpacity * (1 - t * t)
        );
        return true;
      });

      // E) Update Expanding Shockwave Rings
      activeShockwavesRef.current = activeShockwavesRef.current.filter((sw) => {
        const age = (now - sw.createdAt) / 1000;
        if (age >= sw.duration) {
          scene.remove(sw.mesh);
          (sw.mesh.material as THREE.Material).dispose();
          return false;
        }
        const t = easeOutCubic(age / sw.duration);
        const s = THREE.MathUtils.lerp(sw.startScale, sw.endScale, t);
        sw.mesh.scale.setScalar(s);
        sw.mesh.position.y += sw.riseSpeed * delta;
        if (sw.spinSpeed !== 0) {
          sw.mesh.rotation.z += sw.spinSpeed * delta;
        }
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          sw.initialOpacity * (1 - t)
        );
        return true;
      });

      // F) Update Additive Explosion/Collision Flash Cores
      activeFlashesRef.current = activeFlashesRef.current.filter((fl) => {
        const age = (now - fl.createdAt) / 1000;
        if (age >= fl.duration) {
          scene.remove(fl.mesh);
          (fl.mesh.material as THREE.Material).dispose();
          return false;
        }
        const t = easeOutCubic(age / fl.duration);
        fl.mesh.scale.setScalar(THREE.MathUtils.lerp(fl.startScale, fl.endScale, t));
        (fl.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          fl.initialOpacity * Math.pow(1 - age / fl.duration, 1.8)
        );
        return true;
      });

      // G) Update 3D Tumbling Card Shatter Shards
      activeShardsRef.current = activeShardsRef.current.filter((sh) => {
        const age = (now - sh.createdAt) / 1000;
        if (age >= sh.duration) {
          scene.remove(sh.mesh);
          (sh.mesh.material as THREE.Material).dispose();
          return false;
        }
        sh.velocity.y += sh.gravity * delta;
        sh.mesh.position.x += sh.velocity.x * delta;
        sh.mesh.position.y = Math.max(0.02, sh.mesh.position.y + sh.velocity.y * delta);
        sh.mesh.position.z += sh.velocity.z * delta;
        if (sh.mesh.position.y <= 0.03 && sh.velocity.y < 0) {
          sh.velocity.y *= -0.35;
          sh.velocity.x *= 0.72;
          sh.velocity.z *= 0.72;
        }
        sh.mesh.rotation.x += sh.rotVelocity.x * delta;
        sh.mesh.rotation.y += sh.rotVelocity.y * delta;
        sh.mesh.rotation.z += sh.rotVelocity.z * delta;
        const t = age / sh.duration;
        const shrink = Math.max(0.01, sh.initialScale * (1 - t * t));
        sh.mesh.scale.setScalar(shrink);
        (sh.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
        return true;
      });

      // H) Update Jagged Lightning Bolts (Raigeki)
      activeBoltsRef.current = activeBoltsRef.current.filter((b) => {
        const age = (now - b.createdAt) / 1000;
        if (age >= b.duration) {
          scene.remove(b.line);
          b.line.geometry.dispose();
          (b.line.material as THREE.Material).dispose();
          return false;
        }
        const flicker = Math.sin(age * 70) > -0.3 ? 1 : 0.25;
        (b.line.material as THREE.LineBasicMaterial).opacity =
          Math.max(0, 1 - age / b.duration) * flicker;
        return true;
      });

      // I) Pulse Waboku sacred protection rings when active
      if (wabokuRingGroupRef.current && wabokuRingGroupRef.current.visible) {
        const pulse = 1 + 0.08 * Math.sin(elapsed * 4.5);
        wabokuRingGroupRef.current.children.forEach((child, idx) => {
          const hasMonster = Boolean(monsterCardsRef.current.p1[idx]);
          child.visible = hasMonster;
          if (hasMonster) {
            child.scale.setScalar(pulse);
            child.rotation.z = elapsed * 0.9;
          }
        });
      }

      // J) Pulse highlighted summon / spell / attack / target zones
      zoneMeshesRef.current.forEach((mesh) => {
        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (mesh.userData.isHighlight) {
          mat.opacity = 0.28 + 0.24 * Math.sin(elapsed * 5);
        } else {
          mat.opacity = 0.14;
        }
      });

      // K) Smooth 3D Camera Micro-Shake (never exposes blank viewport borders)
      if (cameraRef.current) {
        if (isCameraShakingRef.current) {
          const shakeX = Math.sin(elapsed * 68) * 0.24;
          const shakeY = Math.cos(elapsed * 54) * 0.18;
          const shakeZ = Math.sin(elapsed * 46) * 0.14;
          cameraRef.current.position.set(
            CAM_POS.x + shakeX,
            CAM_POS.y + shakeY,
            CAM_POS.z + shakeZ
          );
        } else {
          cameraRef.current.position.lerp(CAM_POS, Math.min(1, delta * 22));
        }
        cameraRef.current.lookAt(CAM_LOOK_AT);
      }

      if (
        isRendererReadyRef.current &&
        rendererRef.current &&
        sceneRef.current &&
        cameraRef.current
      ) {
        try {
          rendererRef.current.render(sceneRef.current, cameraRef.current);
        } catch (err: any) {
          if (err?.message?.includes('backend is initialized') || err?.message?.includes('WebGPU')) {
            isRendererReadyRef.current = false;
            try {
              if (rendererRef.current?.dispose) rendererRef.current.dispose();
              const fallbackGl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
              fallbackGl.setSize(container.clientWidth, container.clientHeight);
              fallbackGl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
              fallbackGl.domElement.style.width = '100%';
              fallbackGl.domElement.style.height = '100%';
              fallbackGl.domElement.style.display = 'block';
              container.innerHTML = '';
              container.appendChild(fallbackGl.domElement);
              rendererRef.current = fallbackGl;
              setRendererType('WebGL2');
              isRendererReadyRef.current = true;
            } catch (glFallbackErr: any) {
              if (onErrorRef.current) onErrorRef.current(glFallbackErr);
            }
          }
        }
      }
      animationFrameRef.current = requestAnimationFrame(renderLoop);
    };
    renderLoop();

    const updateViewportDimensions = (newWidth: number, newHeight: number) => {
      if (newWidth > 0 && newHeight > 0 && cameraRef.current) {
        const nextAspect = newWidth / newHeight;
        setViewportAspect(nextAspect);
        cameraRef.current.aspect = nextAspect;
        cameraRef.current.fov = computeResponsiveCameraFov(nextAspect);
        cameraRef.current.updateProjectionMatrix();
        if (
          isRendererReadyRef.current &&
          rendererRef.current &&
          typeof rendererRef.current.setSize === 'function'
        ) {
          rendererRef.current.setSize(newWidth, newHeight);
        }
      }
    };

    const handleResize = () => {
      if (!container) return;
      updateViewportDimensions(container.clientWidth, container.clientHeight);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              const { width: newWidth, height: newHeight } = entry.contentRect;
              updateViewportDimensions(newWidth, newHeight);
            }
          })
        : null;

    if (resizeObserver) {
      resizeObserver.observe(container);
    }

    return () => {
      isMounted = false;
      isRendererReadyRef.current = false;
      if (resizeObserver) resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointerup', handlePointerUp);
      container.removeEventListener('click', handleClick);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (sharedVfxGeomRef.current) {
        sharedVfxGeomRef.current.ring.dispose();
        sharedVfxGeomRef.current.sphere.dispose();
        sharedVfxGeomRef.current.shard.dispose();
        sharedVfxGeomRef.current = null;
      }
      activeParticlesRef.current = [];
      activeShockwavesRef.current = [];
      activeFlashesRef.current = [];
      activeShardsRef.current = [];
      activeBoltsRef.current = [];
      cardVisualsRef.current.clear();
      disposeSceneResources(sceneRef.current, rendererRef.current);
      if (container) {
        container.innerHTML = '';
      }
    };
  }, []);

  // 2. Render 3D Deck Stacks and Aged Bronze Graveyard Pedestals on Board Flanks (x = ±7.25)
  useEffect(() => {
    const flankGroup = flankGroupRef.current;
    if (!flankGroup) return;

    while (flankGroup.children.length > 0) {
      const child = flankGroup.children[0] as THREE.Mesh;
      flankGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      disposeMaterialOnly(child.material);
    }

    const backTex = getBackTexture();
    const deckSideMat = new THREE.MeshBasicMaterial({ color: 0x3b352e });
    const deckTopMat = new THREE.MeshBasicMaterial({ map: backTex });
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
  }, [playerDeckCount, playerGraveyardCount, opponentDeckCount, opponentGraveyardCount]);

  // Signature keys ensuring 3D meshes re-sync immediately on structural state changes
  const playerHandSignature = playerHand.map((c) => c.uid).join('|');
  const fieldZonesSignature = [
    ...playerMonsters,
    ...playerSpellTraps,
    ...opponentMonsters,
    ...opponentSpellTraps,
  ]
    .map((c) =>
      c
        ? `${c.uid}:${c.position}:${c.isFaceDown}:${c.tempAtkBoost ?? 0}:${c.tempDefBoost ?? 0}`
        : 'none'
    )
    .join('|');
  const destroyedSignature = destroyedCardUids.join('|');
  const targetsSignature = `${tacticalTargetUids.join('|')}::${selectableTargetUids.join('|')}`;

  // 3. Synchronize 3D Player Hand & Opponent Hand in Straight Horizontal Lines
  useEffect(() => {
    const handGroup = handGroupRef.current;
    if (!handGroup) return;

    while (handGroup.children.length > 0) {
      const child = handGroup.children[0] as THREE.Mesh;
      handGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      disposeMaterialOnly(child.material);
    }
    playerHandMeshesRef.current = [];
    playerHandVisualsRef.current = [];

    const backTexture = getBackTexture();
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
      const hitboxGeom = new THREE.BoxGeometry(
        CARD_WIDTH * 1.18,
        0.38,
        CARD_HEIGHT * 1.48
      );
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
      playerHandMeshesRef.current.push(hitboxMesh);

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
      playerHandVisualsRef.current.push({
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

    syncInteractiveObjects();
  }, [playerHand, playerHandSignature, opponentHandCount, languagePt]);

  // 4. Legendary Field VFX (RAIGEKI lightning bolts, DARK_HOLE vortex, MIRROR_FORCE shockwave, WABOKU aura)
  useEffect(() => {
    if (wabokuRingGroupRef.current) {
      wabokuRingGroupRef.current.visible = activeFieldVfx === 'WABOKU';
    }
    if (!activeFieldVfx) return;

    if (activeFieldVfx === 'RAIGEKI') {
      for (let i = -2; i <= 2; i++) {
        const zx = i * ZONE_SPACING_X;
        spawnLightningBolt(zx, Z_OPPONENT_MONSTER, 0xfef08a);
        spawnLightningBolt(zx + 0.18, Z_OPPONENT_MONSTER - 0.12, 0xfbbf24);
        spawnFlashCore(zx, 0.35, Z_OPPONENT_MONSTER, 0xfef9c3, 0.25, 1.9, 0.35, 0.95);
        spawnShockwaveRing(zx, 0.14, Z_OPPONENT_MONSTER, {
          colorHex: 0xfbbf24,
          startScale: 0.3,
          endScale: 3.1,
          duration: 0.52,
        });
        spawnParticleBurst(zx, 0.25, Z_OPPONENT_MONSTER, {
          colorHex: 0xfde047,
          count: 26,
          speedXZ: 4.4,
          speedYMin: 2.2,
          speedYMax: 6.2,
          size: 0.18,
          duration: 0.72,
        });
      }
    } else if (activeFieldVfx === 'DARK_HOLE') {
      spawnFlashCore(0, 0.5, 0, 0x44403c, 0.4, 3.8, 0.65, 0.85);
      spawnShockwaveRing(0, 0.18, 0, {
        colorHex: 0xd97706,
        startScale: 6.5,
        endScale: 0.4,
        duration: 0.62,
        opacity: 0.9,
        spinSpeed: 5.5,
      });
      spawnShockwaveRing(0, 0.25, 0, {
        colorHex: 0xa8a29e,
        startScale: 0.4,
        endScale: 7.2,
        duration: 0.75,
        opacity: 0.8,
        spinSpeed: -4.0,
      });
      spawnParticleBurst(0, 0.4, 0, {
        colorHex: 0xa8a29e,
        count: 85,
        spread: 2.5,
        speedXZ: 6.0,
        speedYMin: 1.5,
        speedYMax: 5.8,
        size: 0.2,
        duration: 0.85,
        gravity: -2.2,
      });
    } else if (activeFieldVfx === 'MIRROR_FORCE') {
      spawnShockwaveRing(0, 0.28, -0.05, {
        colorHex: 0xfef9c3,
        startScale: 0.5,
        endScale: 7.4,
        duration: 0.56,
        opacity: 0.95,
      });
      for (let i = -2; i <= 2; i++) {
        const zx = i * ZONE_SPACING_X;
        spawnFlashCore(zx, 0.35, Z_OPPONENT_MONSTER, 0xfef3c7, 0.2, 1.5, 0.32, 0.85);
        spawnParticleBurst(zx, 0.28, Z_OPPONENT_MONSTER, {
          colorHex: 0xfde68a,
          count: 20,
          speedXZ: 4.5,
          speedYMin: 1.8,
          speedYMax: 5.2,
          size: 0.16,
          duration: 0.62,
        });
      }
    } else if (activeFieldVfx === 'WABOKU') {
      spawnShockwaveRing(0, 0.2, Z_PLAYER_MONSTER, {
        colorHex: 0xfef3c7,
        startScale: 0.5,
        endScale: 6.5,
        duration: 0.6,
        opacity: 0.78,
        riseSpeed: 0.45,
      });
      spawnParticleBurst(0, 0.3, Z_PLAYER_MONSTER, {
        colorHex: 0xfef9c3,
        count: 48,
        spread: 4.8,
        speedXZ: 1.4,
        speedYMin: 1.4,
        speedYMax: 3.4,
        size: 0.15,
        duration: 0.85,
        gravity: -0.6,
        opacity: 0.85,
      });
    }
  }, [activeFieldVfx]);

  // 5. Trigger Smooth 60 FPS Combat/Flip/Slam/Collision Animations via Refs (Zero Mesh Destruction)
  useEffect(() => {
    if (!lungingZone) {
      lastLungeKeyRef.current = null;
      return;
    }
    const key = `${lungingZone.isPlayer ? 'p1' : 'p2'}-${lungingZone.zoneIndex}->${lungingZone.targetIndex ?? 'LP'}`;
    if (key !== lastLungeKeyRef.current) {
      lastLungeKeyRef.current = key;
      activeLungeRef.current = {
        key,
        isPlayer: lungingZone.isPlayer,
        zoneIndex: lungingZone.zoneIndex,
        targetIndex: lungingZone.targetIndex ?? null,
        startedAt: performance.now(),
        duration: LUNGE_DURATION_MS,
        impactSpawned: false,
      };
    }
  }, [lungingZone]);

  useEffect(() => {
    if (!slamZone) {
      lastSlamKeyRef.current = null;
      return;
    }
    const key = `${slamZone.isPlayer ? 'p1' : 'p2'}-${slamZone.zoneIndex}`;
    if (key !== lastSlamKeyRef.current) {
      lastSlamKeyRef.current = key;
      activeSlamRef.current = {
        key,
        isPlayer: slamZone.isPlayer,
        zoneIndex: slamZone.zoneIndex,
        startedAt: performance.now(),
        duration: SLAM_DURATION_MS,
        dustSpawned: false,
      };
    }
  }, [slamZone]);

  useEffect(() => {
    if (!targetHitZone) {
      lastHitKeyRef.current = null;
      return;
    }
    const key = `${targetHitZone.isPlayer ? 'p1' : 'p2'}-${targetHitZone.zoneIndex ?? 'LP'}`;
    if (key !== lastHitKeyRef.current) {
      lastHitKeyRef.current = key;
      activeHitRef.current = {
        key,
        isPlayer: targetHitZone.isPlayer,
        zoneIndex: targetHitZone.zoneIndex,
        startedAt: performance.now(),
        duration: HIT_DURATION_MS,
      };

      // Guarantee collision shockwave even if targetHitZone fired independently (e.g. burn spell or direct attack)
      const isDirect = targetHitZone.zoneIndex === null;
      const coord = isDirect
        ? { x: 0, z: targetHitZone.isPlayer ? Z_PLAYER_DIRECT_TARGET : Z_OPPONENT_DIRECT_TARGET }
        : getZoneWorldCoord(targetHitZone.isPlayer, 'MONSTER', targetHitZone.zoneIndex!);
      if (!activeLungeRef.current?.impactSpawned) {
        if (activeLungeRef.current) activeLungeRef.current.impactSpawned = true;
        spawnCollisionVFX(coord.x, 0.2, coord.z, isDirect);
      }
    }
  }, [targetHitZone]);

  const flippedSignature = flippedZones
    .map((f) => `${f.isPlayer ? 'p1' : 'p2'}-${f.zoneIndex}-${f.wasFaceDown ? '1' : '0'}`)
    .join('|');

  useEffect(() => {
    const now = performance.now();
    for (const f of flippedZones) {
      const key = `${f.isPlayer ? 'p1' : 'p2'}-${f.zoneIndex}`;
      if (!activeFlipsRef.current.has(key)) {
        activeFlipsRef.current.set(key, {
          key,
          isPlayer: f.isPlayer,
          zoneIndex: f.zoneIndex,
          isRevealFromFaceDown: f.wasFaceDown !== false,
          startedAt: now,
          duration: FLIP_DURATION_MS,
          sparkSpawned: false,
        });
      }
    }
  }, [flippedSignature]);

  // 6. Trigger Deduplicated Multi-Layer Explosions for Destroyed Cards (supports same-tick Trap Hole!)
  useEffect(() => {
    const currentSet = new Set(destroyedCardUids);
    // Clear exploded cache for UIDs no longer pending destruction
    explodedUidsRef.current.forEach((uid) => {
      if (!currentSet.has(uid)) {
        explodedUidsRef.current.delete(uid);
      }
    });

    if (destroyedCardUids.length === 0) return;

    const hintByUid = new Map<string, DestructionZoneHint>();
    destructionHints.forEach((h) => hintByUid.set(h.uid, h));

    for (const uid of destroyedCardUids) {
      if (explodedUidsRef.current.has(uid)) continue;
      explodedUidsRef.current.add(uid);

      const visual = cardVisualsRef.current.get(uid);
      if (visual) {
        spawnExplosionVFX(visual.mesh.position.x, visual.mesh.position.y, visual.mesh.position.z);
        continue;
      }

      const lastKnown = lastKnownCoordsRef.current.get(uid);
      if (lastKnown) {
        spawnExplosionVFX(lastKnown.x, lastKnown.y, lastKnown.z);
        lastKnownCoordsRef.current.delete(uid);
        continue;
      }

      const hint = hintByUid.get(uid);
      if (hint) {
        const coord = getZoneWorldCoord(hint.isPlayer, hint.zoneType, hint.zoneIndex);
        spawnExplosionVFX(coord.x, 0.12, coord.z);
      }
    }
  }, [destroyedSignature, destructionHints]);

  // 7. Dynamic Zone Highlighting (Warm Amber Gold for Summon/Set, Crimson for Attacker)
  useEffect(() => {
    zoneMeshesRef.current.forEach((mesh, key) => {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const border = zoneBorderMapRef.current.get(key);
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
  }, [validSummonZones, validSpellTrapZones, selectedAttackerZone]);

  // 8. Persistent Synchronization of 3D Field Card Meshes (Diff-based: zero animation resets!)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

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
        lastKnownCoordsRef.current.set(card.uid, { x, y: 0.055, z });
        if (destroyedSet.has(card.uid)) return;
        desired.set(card.uid, { card, x, z, isPlayer, zoneType, index: idx });
      });
    };

    registerRow(playerMonsters, true, 'MONSTER', Z_PLAYER_MONSTER);
    registerRow(playerSpellTraps, true, 'SPELL_TRAP', Z_PLAYER_ST);
    registerRow(opponentMonsters, false, 'MONSTER', Z_OPPONENT_MONSTER);
    registerRow(opponentSpellTraps, false, 'SPELL_TRAP', Z_OPPONENT_ST);

    // Remove meshes that left the field (and trigger explosion if destroyed)
    cardVisualsRef.current.forEach((visual, uid) => {
      if (!desired.has(uid)) {
        if (destroyedSet.has(uid) && !explodedUidsRef.current.has(uid)) {
          explodedUidsRef.current.add(uid);
          spawnExplosionVFX(visual.mesh.position.x, visual.mesh.position.y, visual.mesh.position.z);
        }
        scene.remove(visual.mesh);
        if (visual.mesh.geometry) visual.mesh.geometry.dispose();
        disposeMaterialOnly(visual.mesh.material);
        cardVisualsRef.current.delete(uid);
      }
    });

    const backTexture = getBackTexture();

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

      const existing = cardVisualsRef.current.get(uid);
      if (existing) {
        // Detect face-down -> face-up transition automatically to guarantee smooth 180° flip!
        if (existing.isFaceDown && !isFaceDown && zoneType === 'MONSTER') {
          const flipKey = `${isPlayer ? 'p1' : 'p2'}-${index}`;
          if (!activeFlipsRef.current.has(flipKey)) {
            activeFlipsRef.current.set(flipKey, {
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

      // Create new persistent 3D card mesh (Y+ is front/top, Y- is card back so 180° Z flip reveals naturally!)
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
      cardVisualsRef.current.set(uid, {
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

    syncInteractiveObjects();
  }, [
    fieldZonesSignature,
    destroyedSignature,
    targetsSignature,
    selectedAttackerZone,
    languagePt,
  ]);

  // Projected 2D-over-3D tactical stats pills (100% percentage positioning)
  const tacticalPills = useMemo(() => {
    const pills: {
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
      isPersistent?: boolean;
    }[] = [];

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
        const persistent = persistentStatLabels?.[card.uid];
        pills.push({
          key: card.uid,
          left: pos.left,
          top: pos.top,
          label: persistent?.label ?? `${shownAtk} / ${shownDef}`,
          subLabel: isSelectedTarget
            ? languagePt
              ? 'SELECIONADO'
              : 'SELECTED'
            : isSelectable
            ? languagePt
              ? 'CLIQUE (ALVO)'
              : 'CLICK (TARGET)'
            : persistent?.subLabel
            ? persistent.subLabel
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
          isPersistent: Boolean(persistent),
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
  }, [
    playerMonsters,
    opponentMonsters,
    opponentSpellTraps,
    fieldZonesSignature,
    destroyedSignature,
    targetsSignature,
    selectedAttackerZone,
    languagePt,
    projectToScreenPercent,
    persistentStatLabels,
  ]);

  // Projected 3D floating damage over exact monster zone during Monster vs Monster clashes
  const projectedZoneDamage = useMemo(() => {
    if (!floatingDamage || floatingDamage.zoneIndex === null) return null;
    const coord = getZoneWorldCoord(floatingDamage.isPlayer, 'MONSTER', floatingDamage.zoneIndex);
    const pos = projectToScreenPercent(coord.x, 0.9, coord.z);
    return {
      amount: floatingDamage.amount,
      left: pos.left,
      top: pos.top,
      isPlayer: floatingDamage.isPlayer,
    };
  }, [floatingDamage, projectToScreenPercent]);

  // 3D Flank Badges for Deck & Graveyard counts (100% percentage coordinates + SVG icons)
  const flankBadges = useMemo(() => {
    const pDeck = projectToScreenPercent(7.25, 0.35, Z_PLAYER_ST);
    const pGy = projectToScreenPercent(7.25, 0.2, Z_PLAYER_MONSTER);
    const oDeck = projectToScreenPercent(-7.25, 0.35, Z_OPPONENT_ST);
    const oGy = projectToScreenPercent(-7.25, 0.2, Z_OPPONENT_MONSTER);

    return [
      {
        key: 'p-deck',
        kind: 'deck' as const,
        left: pDeck.left,
        top: pDeck.top,
        label: `${playerDeckCount}`,
        title: `DECK: ${playerDeckCount}`,
        tone: 'border-amber-900/60 text-amber-200/90 bg-[#141210]/90',
      },
      {
        key: 'p-gy',
        kind: 'gy' as const,
        left: pGy.left,
        top: pGy.top,
        label: `${playerGraveyardCount}`,
        title: `${languagePt ? 'CEMITÉRIO' : 'GY'}: ${playerGraveyardCount}`,
        tone: 'border-stone-700/70 text-stone-300 bg-[#141210]/90',
      },
      {
        key: 'o-deck',
        kind: 'deck' as const,
        left: oDeck.left,
        top: oDeck.top,
        label: `${opponentDeckCount}`,
        title: `DECK OP.: ${opponentDeckCount}`,
        tone: 'border-amber-900/50 text-stone-300 bg-[#141210]/90',
      },
      {
        key: 'o-gy',
        kind: 'gy' as const,
        left: oGy.left,
        top: oGy.top,
        label: `${opponentGraveyardCount}`,
        title: `${languagePt ? 'CEM. OP.' : 'OP. GY'}: ${opponentGraveyardCount}`,
        tone: 'border-stone-700/70 text-stone-400 bg-[#141210]/90',
      },
    ];
  }, [
    playerDeckCount,
    playerGraveyardCount,
    opponentDeckCount,
    opponentGraveyardCount,
    languagePt,
    projectToScreenPercent,
  ]);

  const selectedHandCard = useMemo(
    () => playerHand.find((c) => c.uid === selectedHandCardUid) || null,
    [playerHand, selectedHandCardUid]
  );

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Three.js / WebGPU Canvas Container (touch-none for crisp mobile landscape tapping) */}
      <div ref={containerRef} className="w-full h-full touch-none" />

      {/* Pointer-Events-None Tactical Stats, Flanks & Floating Combat Damage Overlay */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {flankBadges.map((b) => (
          <div
            key={b.key}
            style={{ left: b.left, top: b.top }}
            title={b.title}
            className={`-translate-x-1/2 -translate-y-1/2 absolute rounded border px-[clamp(4px,0.6vw,7px)] py-[clamp(1px,0.25vh,2px)] text-[clamp(7px,1.25vh,9.5px)] font-mono font-bold tracking-wider backdrop-blur-md shadow inline-flex items-center gap-1 whitespace-nowrap ${b.tone}`}
          >
            {b.kind === 'deck' ? (
              <DeckCardsIcon className="w-[clamp(9px,1.4vh,12px)] h-[clamp(9px,1.4vh,12px)] text-amber-400 shrink-0" />
            ) : (
              <SkullIcon className="w-[clamp(9px,1.4vh,12px)] h-[clamp(9px,1.4vh,12px)] text-stone-400 shrink-0" />
            )}
            <span>{b.label}</span>
          </div>
        ))}

        {tacticalPills.map((pill) => {
          const isVisible =
            isTacticalPillVisible(
              pill.key,
              hoveredCardUid,
              pill.isAttacker,
              tacticalTargetUids
            ) || Boolean(pill.isSelectable) || Boolean(pill.isPersistent);

          return (
            <div
              key={pill.key}
              style={{ left: pill.left, top: pill.top }}
              className={`-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center rounded border px-1.5 py-0.5 ${pill.isPersistent ? 'text-[clamp(10px,1.9vh,14px)]' : 'text-[clamp(7.5px,1.35vh,10px)]'} font-mono backdrop-blur-md shadow-lg transition-all duration-200 pointer-events-none select-none whitespace-nowrap ${
                isVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
              } ${
                pill.isSelectedTarget
                  ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/70'
                  : pill.isSelectable
                  ? 'bg-amber-950/95 border-amber-400 text-amber-200 animate-pulse'
                  : pill.isAttacker
                  ? 'bg-red-950/90 border-red-700/80 text-red-200'
                  : pill.isBuffed
                  ? 'bg-emerald-950/90 border-emerald-600/80 text-emerald-300'
                  : pill.isDefense
                  ? 'bg-[#141210]/90 border-stone-600/80 text-stone-200'
                  : 'bg-[#141210]/90 border-amber-800/70 text-amber-200'
              }`}
            >
              {pill.subLabel && (
                <span className="text-[clamp(7px,1.15vh,8.5px)] font-sans font-bold text-stone-300 leading-tight">
                  {pill.subLabel}
                </span>
              )}
              <span className="font-extrabold tracking-tight leading-tight inline-flex items-center gap-1">
                {pill.isFaceDown && !pill.isPlayer ? (
                  <EyeOffIcon className="w-2.5 h-2.5 text-stone-400 shrink-0" />
                ) : pill.isDefense ? (
                  <ShieldIcon className="w-2.5 h-2.5 text-stone-300 shrink-0" />
                ) : (
                  <SwordsIcon className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                )}
                <span>{pill.label}</span>
              </span>
            </div>
          );
        })}

        {/* Floating Damage over exact 3D zone on Monster vs Monster collision */}
        {projectedZoneDamage && (
          <div
            style={{ left: projectedZoneDamage.left, top: projectedZoneDamage.top }}
            className="absolute z-30 pointer-events-none anim-damage-float whitespace-nowrap"
          >
            <span className="text-[clamp(1.15rem,4vh,2.2rem)] font-mono font-black text-red-500 drop-shadow-[0_3px_12px_rgba(0,0,0,1)]">
              -{projectedZoneDamage.amount}
            </span>
          </div>
        )}

        {selectedHandCard && (
          <div className="absolute bottom-[1.2%] left-1/2 -translate-x-1/2 max-w-[60%] truncate rounded-full border border-amber-700/70 bg-[#141210]/95 px-[clamp(10px,1.6vw,16px)] py-[clamp(2px,0.5vh,4px)] text-[clamp(8px,1.35vh,10.5px)] font-mono font-bold tracking-wider text-amber-200 shadow-lg backdrop-blur-md inline-flex items-center gap-1.5">
            <CrosshairIcon className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">
              {(languagePt && selectedHandCard.data.namePt) || selectedHandCard.data.name} —{' '}
              {languagePt ? 'SELECIONE UMA ZONA' : 'SELECT A ZONE'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
