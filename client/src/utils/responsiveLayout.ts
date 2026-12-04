/**
 * Pure utility functions for proportional percentage-based responsive scaling
 * targeting mobile landscape (horizontal) viewports through desktop ultrawide displays.
 */

export interface ViewportProportionMetrics {
  width: number;
  height: number;
  aspect: number;
  isPortrait: boolean;
  shouldPromptLandscape: boolean;
  isCompactLandscape: boolean;
  /** Uniform scale ratio relative to a 1280x720 reference canvas (clamped 0.52..1.25). */
  uiScale: number;
  /** Percentage of the reference 1280x720 scale (e.g. 58 -> "58%"). */
  uiScalePercent: number;
  /** Vertical FOV in degrees for the 3D PerspectiveCamera so the full arena fits comfortably. */
  cameraFov: number;
}

export const REFERENCE_VIEWPORT_WIDTH = 1280;
export const REFERENCE_VIEWPORT_HEIGHT = 720;
export const MIN_UI_SCALE = 0.52;
export const MAX_UI_SCALE = 1.25;

/**
 * Returns true when a mobile/tablet-sized screen is held vertically (portrait)
 * and should display the rotate-to-landscape guidance overlay.
 */
export function shouldShowPortraitGuard(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  return height > width && width <= 920;
}

/**
 * Returns true for compact horizontal viewports (phones and small tablets in landscape).
 */
export function isCompactLandscapeViewport(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  return width >= height && (height <= 540 || width <= 960);
}

/**
 * Computes a proportional UI scale factor relative to 1280x720,
 * clamped to keep touch targets and text crisp on small mobile landscape screens.
 */
export function computeProportionalScale(
  width: number,
  height: number,
  refWidth: number = REFERENCE_VIEWPORT_WIDTH,
  refHeight: number = REFERENCE_VIEWPORT_HEIGHT
): number {
  if (width <= 0 || height <= 0 || refWidth <= 0 || refHeight <= 0) {
    return 1;
  }
  const ratio = Math.min(width / refWidth, height / refHeight);
  return Number(Math.max(MIN_UI_SCALE, Math.min(MAX_UI_SCALE, ratio)).toFixed(4));
}

/**
 * Computes a calibrated vertical FOV (in degrees) for the 3D duel camera across all
 * landscape aspect ratios (4:3 tablets, 16:9 desktops, 20:9 / 21:9 mobile phones)
 * so both 3D hands, all 20 field zones, and deck/graveyard flanks remain unclipped.
 */
export function computeResponsiveCameraFov(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0) return 46;
  if (aspect < 1.2) return 60;
  if (aspect < 1.45) return 52;
  if (aspect < 1.65) return 48;
  if (aspect < 1.95) return 46;
  return 47;
}

/**
 * Computes complete proportional viewport metrics for the current window dimensions.
 */
export function computeViewportProportions(
  width: number,
  height: number
): ViewportProportionMetrics {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspect = safeW / safeH;
  const uiScale = computeProportionalScale(safeW, safeH);

  return {
    width: safeW,
    height: safeH,
    aspect,
    isPortrait: safeH > safeW,
    shouldPromptLandscape: shouldShowPortraitGuard(safeW, safeH),
    isCompactLandscape: isCompactLandscapeViewport(safeW, safeH),
    uiScale,
    uiScalePercent: Math.round(uiScale * 100),
    cameraFov: computeResponsiveCameraFov(aspect),
  };
}

/**
 * Applies root CSS custom properties (`--ui-scale`, `--ui-scale-pct`, `--vw-unit`, `--vh-unit`)
 * to `document.documentElement` for percentage-proportional sizing across the entire app.
 */
export function applyProportionalRootVars(width: number, height: number): ViewportProportionMetrics {
  const metrics = computeViewportProportions(width, height);
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    root.style.setProperty('--ui-scale', String(metrics.uiScale));
    root.style.setProperty('--ui-scale-pct', `${metrics.uiScalePercent}%`);
    root.style.setProperty('--app-vw', `${metrics.width}px`);
    root.style.setProperty('--app-vh', `${metrics.height}px`);
    root.dataset.layoutMode = metrics.isCompactLandscape ? 'mobile-landscape' : 'standard';
  }
  return metrics;
}
