import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  shouldShowPortraitGuard,
  isCompactLandscapeViewport,
  computeProportionalScale,
  computeResponsiveCameraFov,
  computeViewportProportions,
  MIN_UI_SCALE,
  MAX_UI_SCALE,
} from './responsiveLayout';
import { soundFX } from './soundFX';
import { DuelMatchSession } from '@duel/duel-match-session';
import { CLASSIC_CARDS, createYugiDeck, createKaibaDeck } from '@duel/starter-decks';

describe('responsiveLayout - Mobile Horizontal (Landscape) Proportional % Scaling', () => {
  it('should trigger portrait guard strictly on mobile/tablet vertical screens (height > width && width <= 920)', () => {
    // Arrange & Act & Assert
    expect(shouldShowPortraitGuard(390, 844)).toBe(true);   // iPhone 15 portrait
    expect(shouldShowPortraitGuard(360, 800)).toBe(true);   // Android portrait
    expect(shouldShowPortraitGuard(768, 1024)).toBe(true);  // Tablet portrait
    expect(shouldShowPortraitGuard(844, 390)).toBe(false);  // iPhone 15 landscape
    expect(shouldShowPortraitGuard(667, 375)).toBe(false);  // iPhone SE landscape
    expect(shouldShowPortraitGuard(1920, 1080)).toBe(false); // Desktop landscape
    expect(shouldShowPortraitGuard(1080, 1920)).toBe(false); // Tall desktop monitor
  });

  it('should detect compact horizontal viewports for mobile phones and small tablets in landscape', () => {
    // Arrange & Act & Assert
    expect(isCompactLandscapeViewport(667, 375)).toBe(true);   // iPhone SE landscape
    expect(isCompactLandscapeViewport(800, 360)).toBe(true);   // Android 20:9 landscape
    expect(isCompactLandscapeViewport(844, 390)).toBe(true);   // iPhone 15 landscape
    expect(isCompactLandscapeViewport(932, 430)).toBe(true);   // iPhone Pro Max landscape
    expect(isCompactLandscapeViewport(1280, 720)).toBe(false); // HD desktop
    expect(isCompactLandscapeViewport(1920, 1080)).toBe(false); // Full HD desktop
    expect(isCompactLandscapeViewport(390, 844)).toBe(false);  // Portrait
  });

  it('should compute clamped proportional UI scale and percentage relative to 1280x720', () => {
    // Arrange & Act
    const reference = computeViewportProportions(1280, 720);
    const mobileSmall = computeViewportProportions(667, 375);
    const tinyScreen = computeProportionalScale(320, 200);
    const ultrawide4k = computeProportionalScale(3840, 2160);

    // Assert
    expect(reference.uiScale).toBe(1);
    expect(reference.uiScalePercent).toBe(100);
    expect(mobileSmall.uiScale).toBeCloseTo(0.5208, 2);
    expect(mobileSmall.uiScalePercent).toBe(52);
    expect(mobileSmall.isCompactLandscape).toBe(true);
    expect(mobileSmall.shouldPromptLandscape).toBe(false);
    expect(tinyScreen).toBe(MIN_UI_SCALE);
    expect(ultrawide4k).toBe(MAX_UI_SCALE);
  });

  it('should keep both 3D hands and deck flanks strictly inside 0%..100% viewport bounds across all landscape ratios', () => {
    // Arrange
    const camPos = new THREE.Vector3(0, 16.2, 9.8);
    const lookAt = new THREE.Vector3(0, -0.7, 1.25);
    const viewports: Array<[string, number, number]> = [
      ['iPhone SE Landscape', 667, 375],
      ['Android 20:9 Landscape', 800, 360],
      ['iPhone 15 Landscape', 844, 390],
      ['iPhone Pro Max Landscape', 932, 430],
      ['iPad Landscape', 1024, 768],
      ['Laptop 16:10', 1440, 900],
      ['Desktop 16:9', 1920, 1080],
      ['Ultrawide 21:9', 2560, 1080],
    ];
    const boundsPoints = [
      new THREE.Vector3(0, 0.1, 8.2),    // Bottom edge of player 3D hand
      new THREE.Vector3(0, 0.55, -7.2),  // Top edge of opponent 3D hand
      new THREE.Vector3(8.0, 0.25, 3.85), // Player deck outer edge
      new THREE.Vector3(-8.0, 0.25, -3.95), // Opponent deck outer edge
    ];

    // Act & Assert
    for (const [, width, height] of viewports) {
      const aspect = width / height;
      const fov = computeResponsiveCameraFov(aspect);
      const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
      cam.position.copy(camPos);
      cam.lookAt(lookAt);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();

      for (const pt of boundsPoints) {
        const projected = pt.clone().project(cam);
        const leftPct = ((projected.x + 1) / 2) * 100;
        const topPct = ((-projected.y + 1) / 2) * 100;
        expect(leftPct).toBeGreaterThan(2);
        expect(leftPct).toBeLessThan(98);
        expect(topPct).toBeGreaterThan(2);
        expect(topPct).toBeLessThan(98);
      }
    }
  });
});

describe('SoundFXEngine & Combat FLIP Regression Guards', () => {
  it('should toggle soundFX mute flag cleanly and safely expose new SFX methods', () => {
    // Arrange
    soundFX.setMuted(true);

    // Act & Assert
    expect(soundFX.isMuted()).toBe(true);
    expect(() => soundFX.playFlipCard(true)).not.toThrow();
    expect(() => soundFX.playCollisionImpact(true)).not.toThrow();
    expect(() => soundFX.playHeal()).not.toThrow();
    expect(() => soundFX.playDestruction()).not.toThrow();

    soundFX.setMuted(false);
    expect(soundFX.isMuted()).toBe(false);
  });

  it('should trigger opponent face-down FLIP effect when isFaceDown is preserved prior to declareAttack (regression guard)', () => {
    // Arrange
    const session = new DuelMatchSession(
      'Yugi Muto',
      createYugiDeck(),
      'Seto Kaiba',
      createKaibaDeck()
    );
    session.player1.monsterZones[2] = {
      uid: 'p1_attacker_dragon',
      data: CLASSIC_CARDS.LUSTER_DRAGON,
      position: 'ATTACK',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
      isFaceDown: false,
    };
    session.player2.monsterZones[2] = {
      uid: 'p2_hidden_bug',
      data: CLASSIC_CARDS.MAN_EATER_BUG,
      position: 'DEFENSE',
      hasAttacked: false,
      hasChangedPositionThisTurn: false,
      turnSummoned: 0,
      monstersDestroyedCount: 0,
      hasAttackedDirectly: false,
      hasUsedEffectThisTurn: false,
      isFaceDown: true,
      turnSet: 0,
    };
    session.matchState.currentTurn = 3; // Turn 1 has no Battle Phase
    session.nextPhase(); // MAIN1 -> BATTLE

    // Act: Do NOT pre-mutate isFaceDown = false before declareAttack
    const result = session.declareAttack(2, 2);

    // Assert: Man-Eater Bug flips face-up, survives, and destroys Luster Dragon!
    expect(result).toBe(true);
    expect(session.player2.monsterZones[2]?.uid).toBe('p2_hidden_bug');
    expect(session.player2.monsterZones[2]?.isFaceDown).toBe(false);
    expect(session.player1.monsterZones[2]).toBeNull();
  });
});
