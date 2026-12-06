import type { CSSProperties } from 'react';

/**
 * Readability zoom for the Forbidden Memories duel HUD (~120% was needed on a
 * 1366x768 notebook). Applied with CSS `zoom` to the UI layers only, never to the
 * 3D canvases, so the arena keeps its native resolution. Inside zoomed layers,
 * avoid vh/dvh units (they grow with the zoom); prefer % or h-full.
 */
export const DUEL_HUD_ZOOM = 1.2;

export const uiZoom = (zoom: number): CSSProperties => ({ zoom });
