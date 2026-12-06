import { ZONE_SPACING_X, Z_OPPONENT_MONSTER, Z_PLAYER_MONSTER } from './arena3d.constants';
import type { createArenaVfxSpawners } from './arena3d.vfx';

export type FieldVfxKind = 'RAIGEKI' | 'DARK_HOLE' | 'MIRROR_FORCE' | 'WABOKU';

type ArenaVfxSpawners = ReturnType<typeof createArenaVfxSpawners>;

/**
 * Triggers multi-layered 3D field effects for signature Spells & Traps
 * (RAIGEKI lightning bolts, DARK_HOLE vortex, MIRROR_FORCE shockwave, WABOKU aura).
 */
export function triggerLegendaryFieldVfx(
  activeFieldVfx: FieldVfxKind,
  spawners: Pick<
    ArenaVfxSpawners,
    'spawnLightningBolt' | 'spawnFlashCore' | 'spawnShockwaveRing' | 'spawnParticleBurst'
  >
): void {
  const { spawnLightningBolt, spawnFlashCore, spawnShockwaveRing, spawnParticleBurst } = spawners;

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
}
