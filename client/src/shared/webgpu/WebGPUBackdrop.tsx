import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createHybridRenderer,
  disposeSceneResources,
  RendererBackendType,
} from './webgpuCore';

export interface WebGPUBackdropProps {
  variant?: 'auth' | 'menu' | 'deck';
  videoSrc?: string;
  className?: string;
  showBadge?: boolean;
  /** Horizontal world-space offset for the 3D artifact (e.g. to center it beside the left menu). */
  artifactOffsetX?: number;
}

export const WebGPUBackdrop: React.FC<WebGPUBackdropProps> = ({
  variant = 'menu',
  videoSrc,
  className = '',
  showBadge = false,
  artifactOffsetX = 0,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [backend, setBackend] = useState<RendererBackendType>('WebGL2');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isMounted = true;
    let isRendererReady = false;
    let animationFrameId: number | null = null;
    let activeRenderer: any = null;
    let videoElement: HTMLVideoElement | null = null;
    let videoTexture: THREE.VideoTexture | null = null;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);
    camera.position.set(0, 0, 9);

    // Ambient and gold/stone point lights (Dark Stone & Aged Gold atmospheric illumination)
    const ambientLight = new THREE.AmbientLight(0xffedd5, 0.95);
    scene.add(ambientLight);

    const goldLight = new THREE.PointLight(0xf59e0b, 3.2, 25);
    goldLight.position.set(4, 3, 5);
    scene.add(goldLight);

    const stoneLight = new THREE.PointLight(0x78716c, 2.5, 25);
    stoneLight.position.set(-4, -3, 4);
    scene.add(stoneLight);

    // 3D Video Texture Plane inside the WebGPU/Three.js Scene (for Menu or custom videoSrc)
    const shouldRenderVideoPlane =
      typeof document !== 'undefined' && (variant === 'menu' || Boolean(videoSrc));

    if (shouldRenderVideoPlane) {
      try {
        const video = document.createElement('video');
        video.src = videoSrc || '/video/banner.mp4';
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = 'anonymous';
        video.play().catch(() => {});
        videoElement = video;

        const vTex = new THREE.VideoTexture(video);
        vTex.colorSpace = THREE.SRGBColorSpace;
        videoTexture = vTex;

        const videoPlaneGeom = new THREE.PlaneGeometry(32, 18);
        const videoPlaneMat = new THREE.MeshBasicMaterial({
          map: vTex,
          transparent: true,
          opacity: 0.95,
        });
        const videoPlaneMesh = new THREE.Mesh(videoPlaneGeom, videoPlaneMat);
        videoPlaneMesh.position.set(0.8, 0, -4.0);
        scene.add(videoPlaneMesh);
      } catch {
        // Fallback silently if VideoTexture creation fails in headless environments
      }
    }

    // Millennium Sacred Geometry Group (Auth screen & Menu backdrop)
    let artifactGroup: THREE.Group | null = null;
    let eyeMesh: THREE.Mesh | null = null;
    let ring1: THREE.Mesh | null = null;
    let ring2: THREE.Mesh | null = null;
    let ring3: THREE.Mesh | null = null;
    let octaSolidMat: THREE.MeshStandardMaterial | null = null;
    let octaWireMat: THREE.MeshBasicMaterial | null = null;
    let ring1Mat: THREE.MeshBasicMaterial | null = null;
    let ring2Mat: THREE.MeshBasicMaterial | null = null;
    let ring3Mat: THREE.MeshBasicMaterial | null = null;
    let eyeMat: THREE.MeshBasicMaterial | null = null;
    let baseArtifactX = 0;

    if (variant === 'auth') {
      baseArtifactX = artifactOffsetX * Math.min(1.15, Math.max(0.55, camera.aspect / 1.77));
      artifactGroup = new THREE.Group();
      artifactGroup.position.set(baseArtifactX, 0.15, -1.0);
      scene.add(artifactGroup);

      const octaGeom = new THREE.OctahedronGeometry(1.65, 0);
      octaSolidMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        emissive: 0x451a03,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.85,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const octaMesh = new THREE.Mesh(octaGeom, octaSolidMat);
      artifactGroup.add(octaMesh);

      octaWireMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        wireframe: true,
        transparent: true,
        opacity: 0.68,
      });
      const octaWire = new THREE.Mesh(octaGeom, octaWireMat);
      octaWire.scale.setScalar(1.03);
      artifactGroup.add(octaWire);

      // Exact MillenniumEyeIcon crisp CanvasTexture centered inside the artifact (no occlusion)
      const eyeCanvas = document.createElement('canvas');
      eyeCanvas.width = 512;
      eyeCanvas.height = 512;
      const ctx = eyeCanvas.getContext('2d');
      if (ctx) {
        const s = 512 / 36;
        ctx.save();
        ctx.translate(0, (512 - 28 * s) / 2);
        ctx.scale(s, s);

        // Soft golden aura behind the eye
        const grad = ctx.createRadialGradient(18, 13, 1.5, 18, 13, 14);
        grad.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 36, 28);

        ctx.strokeStyle = '#fbbf24';
        ctx.fillStyle = '#fbbf24';
        ctx.lineWidth = 1.9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Brow arc
        ctx.beginPath();
        ctx.moveTo(4, 7.5);
        ctx.bezierCurveTo(9.5, 3.5, 14, 2.5, 18, 2.5);
        ctx.bezierCurveTo(23, 2.5, 28, 4.8, 32.5, 8.5);
        ctx.stroke();

        // Eye almond outline
        ctx.beginPath();
        ctx.moveTo(3, 13.5);
        ctx.bezierCurveTo(7.2, 8.2, 12.2, 6.2, 18, 6.2);
        ctx.bezierCurveTo(23.8, 6.2, 28.8, 8.2, 33, 13.5);
        ctx.bezierCurveTo(28.8, 18.2, 23.8, 19.6, 18, 19.6);
        ctx.bezierCurveTo(12.2, 19.6, 7.2, 18.2, 3, 13.5);
        ctx.closePath();
        ctx.stroke();

        // Inner pupil
        ctx.beginPath();
        ctx.arc(18, 13, 3.4, 0, Math.PI * 2);
        ctx.fill();

        // Outer iris ring
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(18, 13, 5.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Vertical stem & bottom curls
        ctx.beginPath();
        ctx.moveTo(18, 19.6);
        ctx.lineTo(18, 25.5);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(12.5, 18.8);
        ctx.bezierCurveTo(10.8, 21.8, 8.2, 24.4, 5.5, 24.8);
        ctx.bezierCurveTo(4.4, 25, 3.8, 24.2, 4.2, 23.2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(23.5, 18.8);
        ctx.bezierCurveTo(25.2, 21.8, 27.8, 24.4, 30.5, 24.8);
        ctx.bezierCurveTo(31.6, 25, 32.2, 24.2, 31.8, 23.2);
        ctx.stroke();

        ctx.restore();
      }
      const eyeTex = new THREE.CanvasTexture(eyeCanvas);
      eyeTex.colorSpace = THREE.SRGBColorSpace;
      eyeMat = new THREE.MeshBasicMaterial({
        map: eyeTex,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      eyeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), eyeMat);
      eyeMesh.position.copy(artifactGroup.position);
      eyeMesh.renderOrder = 5;
      scene.add(eyeMesh);

      // 3 Orbital Arcs / Rings around the artifact
      const ring1Geom = new THREE.TorusGeometry(2.45, 0.025, 12, 64);
      ring1Mat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.45,
      });
      ring1 = new THREE.Mesh(ring1Geom, ring1Mat);
      ring1.rotation.x = Math.PI / 3;
      artifactGroup.add(ring1);

      const ring2Geom = new THREE.TorusGeometry(3.05, 0.018, 12, 64);
      ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xd97706,
        transparent: true,
        opacity: 0.35,
      });
      ring2 = new THREE.Mesh(ring2Geom, ring2Mat);
      ring2.rotation.y = Math.PI / 4;
      artifactGroup.add(ring2);

      const ring3Geom = new THREE.TorusGeometry(3.55, 0.016, 12, 64);
      ring3Mat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.28,
      });
      ring3 = new THREE.Mesh(ring3Geom, ring3Mat);
      ring3.rotation.x = -Math.PI / 3.2;
      ring3.rotation.z = Math.PI / 5;
      artifactGroup.add(ring3);
    }

    // Floating Mystic Particles (Object Pooled BufferGeometry)
    const particleCount = variant === 'deck' ? 65 : 95;
    const particleGeom = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const speeds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1.5;
      speeds[i] = 0.22 + Math.random() * 0.48;
    }

    particleGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.08,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });
    const particleSystem = new THREE.Points(particleGeom, particleMat);
    scene.add(particleSystem);

    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let isHoveringArtifact = false;
    let hoverMix = 0;
    const pointerNdc = new THREE.Vector2(99, 99);
    const raycaster = new THREE.Raycaster();
    const hitSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const w = rect.width || window.innerWidth || 1;
      const h = rect.height || window.innerHeight || 1;
      const nx = ((e.clientX - rect.left) / w) * 2 - 1;
      const ny = -((e.clientY - rect.top) / h) * 2 + 1;
      targetParallaxX = nx * 0.35;
      targetParallaxY = ny * 0.25;
      pointerNdc.set(nx, ny);

      if (artifactGroup) {
        hitSphere.center.copy(artifactGroup.position);
        raycaster.setFromCamera(pointerNdc, camera);
        isHoveringArtifact = raycaster.ray.intersectsSphere(hitSphere);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    createHybridRenderer({ antialias: true, alpha: true })
      .then(({ renderer, backend: resolvedBackend }) => {
        if (!isMounted || !container) {
          disposeSceneResources(scene, renderer);
          return;
        }
        activeRenderer = renderer;
        setBackend(resolvedBackend);
        if (typeof renderer.setSize === 'function') {
          renderer.setSize(container.clientWidth || width, container.clientHeight || height);
        }
        if (typeof renderer.setPixelRatio === 'function') {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        }
        container.innerHTML = '';
        if (renderer.domElement && renderer.domElement instanceof Node) {
          container.appendChild(renderer.domElement);
        }
        isRendererReady = true;
      })
      .catch(() => {
        // Ignore silent backdrop failure
      });

    const clock = new THREE.Clock();
    const animate = () => {
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      hoverMix += ((isHoveringArtifact ? 1 : 0) - hoverMix) * 0.08;
      const speedMult = 1 + hoverMix * 1.15;

      if (artifactGroup && ring1 && ring2 && ring3) {
        artifactGroup.rotation.y += delta * 0.32 * speedMult;
        artifactGroup.rotation.x = Math.sin(elapsed * 0.5) * 0.18 + targetParallaxY * 0.4;
        ring1.rotation.z += delta * 0.45 * speedMult;
        ring2.rotation.x -= delta * 0.35 * speedMult;
        ring3.rotation.y += delta * 0.28 * speedMult;

        if (octaSolidMat) octaSolidMat.emissiveIntensity = 0.35 + hoverMix * 0.85;
        if (octaWireMat) octaWireMat.opacity = 0.68 + hoverMix * 0.3;
        if (ring1Mat) ring1Mat.opacity = 0.45 + hoverMix * 0.4;
        if (ring2Mat) ring2Mat.opacity = 0.35 + hoverMix * 0.35;
        if (ring3Mat) ring3Mat.opacity = 0.28 + hoverMix * 0.34;
        if (eyeMat) eyeMat.opacity = 0.88 + hoverMix * 0.12;
        if (eyeMesh) {
          eyeMesh.position.copy(artifactGroup.position);
          eyeMesh.scale.setScalar(1 + hoverMix * 0.08);
          eyeMesh.lookAt(camera.position);
        }
        goldLight.intensity = 3.2 + hoverMix * 2.4;
      }

      camera.position.x += (targetParallaxX - camera.position.x) * 0.05;
      camera.position.y += (targetParallaxY - camera.position.y) * 0.05;

      const posAttr = particleGeom.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        arr[i * 3 + 1] += speeds[i] * delta;
        if (arr[i * 3 + 1] > 6) {
          arr[i * 3 + 1] = -6;
        }
      }
      posAttr.needsUpdate = true;

      if (isRendererReady && activeRenderer) {
        try {
          activeRenderer.render(scene, camera);
        } catch {}
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              const { width: w, height: h } = entry.contentRect;
              if (w > 0 && h > 0) {
                camera.aspect = w / h;
                camera.updateProjectionMatrix();
                if (artifactGroup && artifactOffsetX !== 0) {
                  baseArtifactX = artifactOffsetX * Math.min(1.15, Math.max(0.55, camera.aspect / 1.77));
                  artifactGroup.position.x = baseArtifactX;
                  if (eyeMesh) eyeMesh.position.x = baseArtifactX;
                }
                if (isRendererReady && activeRenderer && typeof activeRenderer.setSize === 'function') {
                  activeRenderer.setSize(w, h);
                }
              }
            }
          })
        : null;

    if (resizeObserver) {
      resizeObserver.observe(container);
    }

    return () => {
      isMounted = false;
      isRendererReady = false;
      window.removeEventListener('pointermove', handlePointerMove);
      if (resizeObserver) resizeObserver.disconnect();
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      if (videoTexture) {
        try {
          videoTexture.dispose();
        } catch {}
      }
      if (videoElement) {
        try {
          videoElement.pause();
          videoElement.removeAttribute('src');
          videoElement.load();
        } catch {}
      }
      disposeSceneResources(scene, activeRenderer);
      if (container) container.innerHTML = '';
    };
  }, [variant, videoSrc, artifactOffsetX]);

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
