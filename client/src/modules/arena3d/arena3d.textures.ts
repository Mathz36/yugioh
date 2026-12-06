import * as THREE from 'three';

/**
 * Safely disposes mesh materials without disposing shared/cached THREE.Texture maps.
 */
export function disposeMaterialOnly(mat: THREE.Material | THREE.Material[] | undefined): void {
  if (!mat) return;
  const list = Array.isArray(mat) ? mat : [mat];
  const seen = new Set<THREE.Material>();
  for (const m of list) {
    if (m && !seen.has(m)) {
      seen.add(m);
      try {
        m.dispose();
      } catch {}
    }
  }
}

/**
 * Generates a carved ancient slate/obsidian stone & aged bronze/gold playmat surface texture.
 */
export function createPlaymatSurfaceTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return new THREE.Texture();
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new THREE.Texture();
  }

  const grad = ctx.createRadialGradient(512, 384, 40, 512, 384, 640);
  grad.addColorStop(0, '#1c1917');
  grad.addColorStop(0.55, '#141210');
  grad.addColorStop(1, '#0c0a09');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 768);

  ctx.strokeStyle = '#926c35';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 992, 736);

  ctx.strokeStyle = 'rgba(146, 108, 53, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 964, 708);

  ctx.save();
  ctx.translate(512, 384);
  ctx.strokeStyle = 'rgba(146, 108, 53, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(120, 92, 50, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(146, 108, 53, 0.24)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -114);
  ctx.lineTo(108, 78);
  ctx.lineTo(-108, 78);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
