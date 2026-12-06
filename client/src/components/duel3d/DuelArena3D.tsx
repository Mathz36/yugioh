import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';
import {
  createHybridRenderer,
  disposeSceneResources,
  type RendererBackendType,
} from './webgpuCore';
import {
  createCardBackTexture,
  createCardFaceTexture,
} from './cardTextureGenerator';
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
  clamp01,
  computeAttackLungeState,
  computeCollisionHitState,
  computeFlipRevealState,
  computeHandCardTransform,
  computeSlamDropState,
  easeOutCubic,
  getZoneWorldCoord,
  isTacticalPillVisible,
} from '../../modules/arena3d/arena3d.kinematics';
import {
  createPlaymatSurfaceTexture,
  disposeMaterialOnly,
} from '../../modules/arena3d/arena3d.textures';
import { createArenaVfxSpawners } from '../../modules/arena3d/arena3d.vfx';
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
