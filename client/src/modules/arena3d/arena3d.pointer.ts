import type React from 'react';
import * as THREE from 'three';
import type { CardInstance } from '@duel/duel-types';

export interface ArenaPointerControllerDeps {
  container: HTMLDivElement;
  camera: THREE.PerspectiveCamera;
  isRendererReadyRef: React.MutableRefObject<boolean>;
  interactiveObjectsRef: React.MutableRefObject<THREE.Object3D[]>;
  monsterCardsRef: React.MutableRefObject<{
    p1: (CardInstance | null)[];
    p2: (CardInstance | null)[];
  }>;
  hoveredHandUidRef: React.MutableRefObject<string | null>;
  lastReportedHoverUidRef: React.MutableRefObject<string | null>;
  onCardHoverRef: React.MutableRefObject<((card: CardInstance | null) => void) | undefined>;
  onHandCardClickRef: React.MutableRefObject<((card: CardInstance) => void) | undefined>;
  onZoneClickRef: React.MutableRefObject<
    ((isPlayer: boolean, zoneType: 'MONSTER' | 'SPELL_TRAP', index: number) => void) | undefined
  >;
  setHoveredCardUid: (uid: string | null) => void;
}

/**
 * Attaches unified mouse & touch raycasting listeners for 3D hand cards, field meshes, and zones.
 * Returns a cleanup callback that removes all registered DOM listeners.
 */
export function attachArenaPointerController(deps: ArenaPointerControllerDeps): () => void {
  const { container, camera } = deps;
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  const triggerRaycastClick = (clientX: number, clientY: number) => {
    if (!deps.isRendererReadyRef.current) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(deps.interactiveObjectsRef.current, false);

    for (const hit of intersects) {
      const data = hit.object.userData;
      if (!data) continue;

      if (data.isHandCard && data.cardInstance) {
        if (deps.onCardHoverRef.current) {
          deps.onCardHoverRef.current(data.cardInstance);
        }
        if (deps.onHandCardClickRef.current) {
          deps.onHandCardClickRef.current(data.cardInstance);
        }
        break;
      }

      if ((data.isCardMesh || data.isZoneSlot) && deps.onZoneClickRef.current) {
        if (data.cardInstance && deps.onCardHoverRef.current) {
          deps.onCardHoverRef.current(data.cardInstance);
        }
        deps.onZoneClickRef.current(data.isPlayer, data.zoneType, data.index);
        break;
      }
    }
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!deps.isRendererReadyRef.current) return;
    // Avoid sticky hover tooltips on mobile touchscreens
    if (event.pointerType === 'touch') return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(deps.interactiveObjectsRef.current, false);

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
        const list = data.isPlayer
          ? deps.monsterCardsRef.current.p1
          : deps.monsterCardsRef.current.p2;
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

    deps.hoveredHandUidRef.current = nextHoveredHandUid;
    container.style.cursor = hasInteractive ? 'pointer' : 'default';

    const nextHoverUid = hoveredCard?.uid ?? null;
    if (nextHoverUid !== deps.lastReportedHoverUidRef.current) {
      deps.lastReportedHoverUidRef.current = nextHoverUid;
      deps.setHoveredCardUid(nextHoverUid);
      if (deps.onCardHoverRef.current) {
        deps.onCardHoverRef.current(hoveredCard);
      }
    }
  };

  const handlePointerLeave = () => {
    deps.hoveredHandUidRef.current = null;
    deps.lastReportedHoverUidRef.current = null;
    deps.setHoveredCardUid(null);
    container.style.cursor = 'default';
    if (deps.onCardHoverRef.current) {
      deps.onCardHoverRef.current(null);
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

  return () => {
    container.removeEventListener('pointermove', handlePointerMove);
    container.removeEventListener('pointerleave', handlePointerLeave);
    container.removeEventListener('pointerdown', handlePointerDown);
    container.removeEventListener('pointerup', handlePointerUp);
    container.removeEventListener('click', handleClick);
  };
}
