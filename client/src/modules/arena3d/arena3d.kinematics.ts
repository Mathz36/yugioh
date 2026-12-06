import * as THREE from 'three';
import type {
  AttackLungeFrame,
  CollisionHitFrame,
  FlipRevealFrame,
  HandCardTransform,
  SlamDropFrame,
} from './arena3d.types';
import {
  ZONE_SPACING_X,
  Z_OPPONENT_MONSTER,
  Z_OPPONENT_ST,
  Z_PLAYER_MONSTER,
  Z_PLAYER_ST,
} from './arena3d.constants';

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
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

  const strikeRatio = dist > 1.2 ? Math.min(0.92, (dist - 0.55) / dist) : 0.72;
  const strikeX = originX + dx * strikeRatio;
  const strikeZ = originZ + dz * strikeRatio;
  const windupSign = isPlayer ? 1 : -1;
  const aimYaw = dist > 0.05 ? Math.atan2(dx, Math.abs(dz)) * (isPlayer ? -0.45 : 0.45) : 0;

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
 */
export function computeFlipRevealState(
  rawProgress: number,
  isRevealFromFaceDown: boolean = true
): FlipRevealFrame {
  const t = clamp01(rawProgress);
  if (!isRevealFromFaceDown) {
    return {
      yOffset: Math.sin(t * Math.PI) * 0.45,
      rotZ: 0,
      scale: 1 + Math.sin(t * Math.PI) * 0.08,
      pastMidpoint: t >= 0.5,
    };
  }

  const eased = easeInOutCubic(t);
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
