import type React from 'react';
import * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';
import {
  CAM_LOOK_AT,
  CAM_POS,
  ZONE_SPACING_X,
  Z_OPPONENT_DIRECT_TARGET,
  Z_OPPONENT_MONSTER,
  Z_PLAYER_DIRECT_TARGET,
  Z_PLAYER_MONSTER,
} from './arena3d.constants';
import {
  clamp01,
  computeAttackLungeState,
  computeCollisionHitState,
  computeFlipRevealState,
  computeHandCardTransform,
  computeSlamDropState,
  easeOutCubic,
} from './arena3d.kinematics';
import type {
  ActiveFlipAnim,
  ActiveHitAnim,
  ActiveLungeAnim,
  ActiveSlamAnim,
  FieldCardVisual,
  FlashCoreVFX,
  HandVisualItem,
  LightningBoltVFX,
  ParticleVFX,
  ShardVFX,
  ShockwaveVFX,
} from './arena3d.types';

export interface ArenaFrameRefs {
  scene: THREE.Scene;
  playerHandVisualsRef: React.MutableRefObject<HandVisualItem[]>;
  selectedHandCardUidRef: React.MutableRefObject<string | null | undefined>;
  hoveredHandUidRef: React.MutableRefObject<string | null>;
  inspectedCardUidRef: React.MutableRefObject<string | null | undefined>;
  activeLungeRef: React.MutableRefObject<ActiveLungeAnim | null>;
  activeSlamRef: React.MutableRefObject<ActiveSlamAnim | null>;
  activeHitRef: React.MutableRefObject<ActiveHitAnim | null>;
  activeFlipsRef: React.MutableRefObject<Map<string, ActiveFlipAnim>>;
  cardVisualsRef: React.MutableRefObject<Map<string, FieldCardVisual>>;
  lastKnownCoordsRef: React.MutableRefObject<Map<string, { x: number; y: number; z: number }>>;
  activeParticlesRef: React.MutableRefObject<ParticleVFX[]>;
  activeShockwavesRef: React.MutableRefObject<ShockwaveVFX[]>;
  activeFlashesRef: React.MutableRefObject<FlashCoreVFX[]>;
  activeShardsRef: React.MutableRefObject<ShardVFX[]>;
  activeBoltsRef: React.MutableRefObject<LightningBoltVFX[]>;
  wabokuRingGroupRef: React.MutableRefObject<THREE.Group | null>;
  monsterCardsRef: React.MutableRefObject<{
    p1: (CardInstance | null)[];
    p2: (CardInstance | null)[];
  }>;
  zoneMeshesRef: React.MutableRefObject<Map<string, THREE.Mesh>>;
  cameraRef: React.MutableRefObject<THREE.PerspectiveCamera | null>;
  isCameraShakingRef: React.MutableRefObject<boolean>;
  spawnSlamDustVFX: (x: number, y: number, z: number) => void;
  spawnFlipRevealVFX: (x: number, y: number, z: number) => void;
  spawnCollisionVFX: (x: number, y: number, z: number, isDirect: boolean) => void;
}

/**
 * Advances one 60 FPS animation frame across hand interpolation, field card combat/flip/slam
 * kinematics, pooled VFX lifetimes, ambient pulses, and subtle 3D camera micro-shake.
 */
export function stepArenaFrame(
  refs: ArenaFrameRefs,
  delta: number,
  elapsed: number,
  now: number
): void {
  const { scene } = refs;
  const lerpAlpha = Math.min(1, delta * 15);

  // A) Smoothly interpolate 3D player hand visual meshes without moving stationary hitboxes
  for (const item of refs.playerHandVisualsRef.current) {
    const isSelected = refs.selectedHandCardUidRef.current === item.uid;
    const isHovered = refs.hoveredHandUidRef.current === item.uid;
    const target = computeHandCardTransform(item.index, item.total, true, isSelected, isHovered);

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
  const lungeAnim = refs.activeLungeRef.current;
  if (lungeAnim && now - lungeAnim.startedAt > lungeAnim.duration + 60) {
    refs.activeLungeRef.current = null;
  }
  const slamAnim = refs.activeSlamRef.current;
  if (slamAnim && now - slamAnim.startedAt > slamAnim.duration + 60) {
    refs.activeSlamRef.current = null;
  }
  const hitAnim = refs.activeHitRef.current;
  if (hitAnim && now - hitAnim.startedAt > hitAnim.duration + 60) {
    refs.activeHitRef.current = null;
  }
  refs.activeFlipsRef.current.forEach((flip, key) => {
    if (now - flip.startedAt > flip.duration + 60) {
      refs.activeFlipsRef.current.delete(key);
    }
  });

  // C) Animate every 3D card mesh on the field smoothly at 60 FPS
  refs.cardVisualsRef.current.forEach((visual) => {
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
    if (refs.inspectedCardUidRef.current === visual.uid) {
      posY = Math.max(posY, 0.16);
    }

    // 1. Summon / Set Slam Drop
    const activeSlam = refs.activeSlamRef.current;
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
        refs.spawnSlamDustVFX(visual.baseX, 0.04, visual.baseZ);
      }
    }

    // 2. Flip 180-degree Reveal / Position Pivot
    const flipKey = `${visual.isPlayer ? 'p1' : 'p2'}-${visual.index}`;
    const activeFlip = refs.activeFlipsRef.current.get(flipKey);
    if (activeFlip && visual.zoneType === 'MONSTER') {
      const progress = clamp01((now - activeFlip.startedAt) / activeFlip.duration);
      const flip = computeFlipRevealState(progress, activeFlip.isRevealFromFaceDown);
      posY += flip.yOffset;
      rotZ += flip.rotZ;
      scale *= flip.scale;
      if (activeFlip.isRevealFromFaceDown && flip.pastMidpoint && !activeFlip.sparkSpawned) {
        activeFlip.sparkSpawned = true;
        refs.spawnFlipRevealVFX(visual.baseX, 0.08, visual.baseZ);
      }
    }

    // 3. Attack Lunge (Wind-Up -> Charge -> Collision Hit-Stop -> Return)
    const activeLunge = refs.activeLungeRef.current;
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
        refs.spawnCollisionVFX(
          THREE.MathUtils.lerp(lunge.x, targetX, 0.5),
          0.22,
          THREE.MathUtils.lerp(lunge.z, targetZ, 0.5),
          isDirect
        );
      }
    }

    // 4. Collision Hit Recoil / Shake on Struck Card
    const activeHit = refs.activeHitRef.current;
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

    refs.lastKnownCoordsRef.current.set(visual.uid, { x: posX, y: posY, z: posZ });
  });

  // D) Update Active Particle Bursts (with gravity & aerodynamic drag)
  refs.activeParticlesRef.current = refs.activeParticlesRef.current.filter((p) => {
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
  refs.activeShockwavesRef.current = refs.activeShockwavesRef.current.filter((sw) => {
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
  refs.activeFlashesRef.current = refs.activeFlashesRef.current.filter((fl) => {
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
  refs.activeShardsRef.current = refs.activeShardsRef.current.filter((sh) => {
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
  refs.activeBoltsRef.current = refs.activeBoltsRef.current.filter((b) => {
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
  if (refs.wabokuRingGroupRef.current && refs.wabokuRingGroupRef.current.visible) {
    const pulse = 1 + 0.08 * Math.sin(elapsed * 4.5);
    refs.wabokuRingGroupRef.current.children.forEach((child, idx) => {
      const hasMonster = Boolean(refs.monsterCardsRef.current.p1[idx]);
      child.visible = hasMonster;
      if (hasMonster) {
        child.scale.setScalar(pulse);
        child.rotation.z = elapsed * 0.9;
      }
    });
  }

  // J) Pulse highlighted summon / spell / attack / target zones
  refs.zoneMeshesRef.current.forEach((mesh) => {
    const mat = mesh.material as THREE.MeshBasicMaterial;
    if (mesh.userData.isHighlight) {
      mat.opacity = 0.28 + 0.24 * Math.sin(elapsed * 5);
    } else {
      mat.opacity = 0.14;
    }
  });

  // K) Smooth 3D Camera Micro-Shake (never exposes blank viewport borders)
  if (refs.cameraRef.current) {
    if (refs.isCameraShakingRef.current) {
      const shakeX = Math.sin(elapsed * 68) * 0.24;
      const shakeY = Math.cos(elapsed * 54) * 0.18;
      const shakeZ = Math.sin(elapsed * 46) * 0.14;
      refs.cameraRef.current.position.set(
        CAM_POS.x + shakeX,
        CAM_POS.y + shakeY,
        CAM_POS.z + shakeZ
      );
    } else {
      refs.cameraRef.current.position.lerp(CAM_POS, Math.min(1, delta * 22));
    }
    refs.cameraRef.current.lookAt(CAM_LOOK_AT);
  }
}
