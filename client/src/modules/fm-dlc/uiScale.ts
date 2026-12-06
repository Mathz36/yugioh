import type { CSSProperties } from 'react';

/**
 * Readability zoom for the Forbidden Memories DLC HUD. Applied with CSS `zoom` to
 * the UI layers only, never to the 3D canvas. Inside zoomed layers, avoid vh/dvh.
 */
export const DUEL_HUD_ZOOM = 1.2;

export const uiZoom = (zoom: number): CSSProperties => ({ zoom });
