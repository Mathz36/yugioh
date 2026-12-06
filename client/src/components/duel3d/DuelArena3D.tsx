import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';
import {
  createHybridRenderer,
  disposeSceneResources,
  type RendererBackendType,
} from '../../shared/webgpu';
import {
  createCardBackTexture,
  createCardFaceTexture,
} from '../../shared/card-3d';
import { computeResponsiveCameraFov } from '../../shared/layout/responsiveLayout';
import type {
  ActiveFlipAnim,
  ActiveHitAnim,
  ActiveLungeAnim,
  ActiveSlamAnim,
  AttackLungeFrame,
  CollisionHitFrame,
  DestructionZoneHint,
  DuelArena3DProps,
  FieldCardVisual,
  FlashCoreVFX,
  FlipRevealFrame,
  HandCardTransform,
  HandVisualItem,
  LightningBoltVFX,
  ParticleVFX,
  ShardVFX,
  SharedVfxGeometries,
  ShockwaveVFX,
  SlamDropFrame,
  TacticalPillItem,
  ZoneCoord,
} from '../../modules/arena3d/arena3d.types';
import {
  CAM_LOOK_AT,
  CAM_POS,
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  FLIP_DURATION_MS,
  HIT_DURATION_MS,
  LUNGE_DURATION_MS,
  SLAM_DURATION_MS,
  ZONE_SPACING_X,
  Z_OPPONENT_DIRECT_TARGET,
  Z_OPPONENT_MONSTER,
  Z_OPPONENT_ST,
  Z_PLAYER_DIRECT_TARGET,
  Z_PLAYER_MONSTER,
  Z_PLAYER_ST,
} from '../../modules/arena3d/arena3d.constants';
import {
  computeAttackLungeState,
  computeCollisionHitState,
  computeFlipRevealState,
  computeHandCardTransform,
  computeSlamDropState,
  getZoneWorldCoord,
  isTacticalPillVisible,
} from '../../modules/arena3d/arena3d.kinematics';
import { createArenaVfxSpawners } from '../../modules/arena3d/arena3d.vfx';
import {
  buildArenaBoardScene,
  syncArenaHandMeshes,
  syncDeckAndGraveyardFlanks,
} from '../../modules/arena3d/arena3d.scene';
import { stepArenaFrame } from '../../modules/arena3d/arena3d.loop';
import { attachArenaPointerController } from '../../modules/arena3d/arena3d.pointer';
import { triggerLegendaryFieldVfx } from '../../modules/arena3d/arena3d.field-vfx';
import {
  buildTacticalPills,
  syncFieldCardMeshes,
  updateZoneHighlights,
} from '../../modules/arena3d/arena3d.field-sync';
import { Arena3DOverlays } from '../../modules/arena3d/Arena3DOverlays';

// Strangler Fig re-exports preserving 100% of external imports & unit test contracts
export type {
  DestructionZoneHint,
  DuelArena3DProps,
  HandCardTransform,
  AttackLungeFrame,
  FlipRevealFrame,
  SlamDropFrame,
  CollisionHitFrame,
};
export {
  computeAttackLungeState,
  computeFlipRevealState,
  computeSlamDropState,
  computeCollisionHitState,
  computeHandCardTransform,
  getZoneWorldCoord,
  isTacticalPillVisible,
};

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

  // --- VFX Spawners (Object-Pooled Geometries, delegated to modules/arena3d/arena3d.vfx) ---
  const {
    spawnParticleBurst,
    spawnShockwaveRing,
    spawnFlashCore,
    spawnLightningBolt,
    spawnExplosionVFX,
    spawnCollisionVFX,
    spawnFlipRevealVFX,
    spawnSlamDustVFX,
  } = createArenaVfxSpawners({
    getScene: () => sceneRef.current,
    getSharedGeom: () => sharedVfxGeomRef.current as SharedVfxGeometries | null,
    activeParticles: activeParticlesRef,
    activeShockwaves: activeShockwavesRef,
    activeFlashes: activeFlashesRef,
    activeShards: activeShardsRef,
    activeBolts: activeBoltsRef,
  });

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
    sceneRef.current = scene;

    const {
      sharedVfxGeom,
      flankGroup,
      handGroup,
      wabokuGroup,
      interactiveZoneMeshes,
    } = buildArenaBoardScene(
      scene,
      zoneCoords,
      zoneMeshesRef.current,
      zoneBorderMapRef.current
    );
    sharedVfxGeomRef.current = sharedVfxGeom;
    flankGroupRef.current = flankGroup;
    handGroupRef.current = handGroup;
    wabokuRingGroupRef.current = wabokuGroup;
    interactiveObjectsRef.current = interactiveZoneMeshes;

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
    const detachPointerListeners = attachArenaPointerController({
      container,
      camera,
      isRendererReadyRef,
      interactiveObjectsRef,
      monsterCardsRef,
      hoveredHandUidRef,
      lastReportedHoverUidRef,
      onCardHoverRef,
      onHandCardClickRef,
      onZoneClickRef,
      setHoveredCardUid,
    });

    // Continuous 60/120 FPS Render Loop (Hand, Attack Lunge, Flip 180°, Slam, Hit Recoil, Explosions, Camera Shake)
    const clock = new THREE.Clock();
    const frameRefs = {
      scene,
      playerHandVisualsRef,
      selectedHandCardUidRef,
      hoveredHandUidRef,
      inspectedCardUidRef,
      activeLungeRef,
      activeSlamRef,
      activeHitRef,
      activeFlipsRef,
      cardVisualsRef,
      lastKnownCoordsRef,
      activeParticlesRef,
      activeShockwavesRef,
      activeFlashesRef,
      activeShardsRef,
      activeBoltsRef,
      wabokuRingGroupRef,
      monsterCardsRef,
      zoneMeshesRef,
      cameraRef,
      isCameraShakingRef,
      spawnSlamDustVFX,
      spawnFlipRevealVFX,
      spawnCollisionVFX,
    };

    const renderLoop = () => {
      const rawDelta = clock.getDelta();
      const delta = Math.min(rawDelta, 0.05);
      const elapsed = clock.getElapsedTime();
      const now = performance.now();

      stepArenaFrame(frameRefs, delta, elapsed, now);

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
      detachPointerListeners();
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
    syncDeckAndGraveyardFlanks(
      flankGroup,
      getBackTexture(),
      playerDeckCount,
      playerGraveyardCount,
      opponentDeckCount,
      opponentGraveyardCount
    );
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
    const { hitboxes, visuals } = syncArenaHandMeshes(
      handGroup,
      playerHand,
      opponentHandCount,
      getBackTexture(),
      getCardFaceTexture
    );
    playerHandMeshesRef.current = hitboxes;
    playerHandVisualsRef.current = visuals;
    syncInteractiveObjects();
  }, [playerHand, playerHandSignature, opponentHandCount, languagePt]);

  // 4. Legendary Field VFX (RAIGEKI lightning bolts, DARK_HOLE vortex, MIRROR_FORCE shockwave, WABOKU aura)
  useEffect(() => {
    if (wabokuRingGroupRef.current) {
      wabokuRingGroupRef.current.visible = activeFieldVfx === 'WABOKU';
    }
    if (!activeFieldVfx) return;
    triggerLegendaryFieldVfx(activeFieldVfx, {
      spawnLightningBolt,
      spawnFlashCore,
      spawnShockwaveRing,
      spawnParticleBurst,
    });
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
    updateZoneHighlights(
      zoneMeshesRef.current,
      zoneBorderMapRef.current,
      validSummonZones,
      validSpellTrapZones,
      selectedAttackerZone
    );
  }, [validSummonZones, validSpellTrapZones, selectedAttackerZone]);

  // 8. Persistent Synchronization of 3D Field Card Meshes (Diff-based: zero animation resets!)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    syncFieldCardMeshes({
      scene,
      playerMonsters,
      playerSpellTraps,
      opponentMonsters,
      opponentSpellTraps,
      destroyedCardUids,
      tacticalTargetUids,
      selectableTargetUids,
      selectedAttackerZone,
      cardVisuals: cardVisualsRef.current,
      lastKnownCoords: lastKnownCoordsRef.current,
      explodedUids: explodedUidsRef.current,
      activeFlips: activeFlipsRef.current,
      backTexture: getBackTexture(),
      getCardFaceTexture,
      spawnExplosionVFX,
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
  const tacticalPills = useMemo(
    () =>
      buildTacticalPills({
        playerMonsters,
        opponentMonsters,
        opponentSpellTraps,
        destroyedCardUids,
        tacticalTargetUids,
        selectableTargetUids,
        selectedAttackerZone,
        languagePt,
        projectToScreenPercent,
      }),
    [
      playerMonsters,
      opponentMonsters,
      opponentSpellTraps,
      fieldZonesSignature,
      destroyedSignature,
      targetsSignature,
      selectedAttackerZone,
      languagePt,
      projectToScreenPercent,
    ]
  );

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

      <Arena3DOverlays
        flankBadges={flankBadges}
        tacticalPills={tacticalPills as TacticalPillItem[]}
        hoveredCardUid={hoveredCardUid}
        tacticalTargetUids={tacticalTargetUids}
        projectedZoneDamage={projectedZoneDamage}
        selectedHandCard={selectedHandCard}
        languagePt={languagePt}
      />
    </div>
  );
};
