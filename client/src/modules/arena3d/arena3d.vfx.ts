import * as THREE from 'three';
import { CARD_HEIGHT, CARD_WIDTH } from './arena3d.constants';
import type {
  FlashCoreVFX,
  LightningBoltVFX,
  ParticleVFX,
  ShardVFX,
  SharedVfxGeometries,
  ShockwaveVFX,
} from './arena3d.types';

export interface ArenaVfxContext {
  getScene: () => THREE.Scene | null;
  getSharedGeom: () => SharedVfxGeometries | null;
  activeParticles: { current: ParticleVFX[] };
  activeShockwaves: { current: ShockwaveVFX[] };
  activeFlashes: { current: FlashCoreVFX[] };
  activeShards: { current: ShardVFX[] };
  activeBolts: { current: LightningBoltVFX[] };
}

/**
 * Factory creating object-pooled 3D VFX spawners decoupled from the React component body.
 */
export function createArenaVfxSpawners(ctx: ArenaVfxContext) {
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
    const scene = ctx.getScene();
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

    ctx.activeParticles.current.push({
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
    const scene = ctx.getScene();
    const shared = ctx.getSharedGeom();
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

    ctx.activeShockwaves.current.push({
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
    const scene = ctx.getScene();
    const shared = ctx.getSharedGeom();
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

    ctx.activeFlashes.current.push({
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
    const scene = ctx.getScene();
    const shared = ctx.getSharedGeom();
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

      ctx.activeShards.current.push({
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
    const scene = ctx.getScene();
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

    ctx.activeBolts.current.push({
      line,
      createdAt: performance.now(),
      duration: 0.42,
    });
  };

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

  return {
    spawnParticleBurst,
    spawnShockwaveRing,
    spawnFlashCore,
    spawnCardShatterShards,
    spawnLightningBolt,
    spawnExplosionVFX,
    spawnCollisionVFX,
    spawnFlipRevealVFX,
    spawnSlamDustVFX,
  };
}
