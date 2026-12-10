import * as THREE from "three";

/**
 * Generates a rich procedural soil + short-turf texture so the ground beneath
 * the instanced grass blades looks organic and tactile rather than flat.
 */
export function createGroundTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // Rich loamy turf base
  ctx.fillStyle = "#2d4c1e";
  ctx.fillRect(0, 0, size, size);

  // Subtle organic mottling patches
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 44;
    const shade = Math.random();
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (shade < 0.45) {
      grad.addColorStop(0, "rgba(38, 72, 24, 0.28)");
    } else if (shade < 0.8) {
      grad.addColorStop(0, "rgba(62, 102, 34, 0.24)");
    } else {
      grad.addColorStop(0, "rgba(44, 34, 22, 0.20)");
    }
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine blade & soil speckles
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 1 + Math.random() * 2.5;
    const h = 1 + Math.random() * 4;
    const pick = Math.random();
    if (pick < 0.5) {
      ctx.fillStyle = "rgba(86, 134, 44, 0.22)";
    } else if (pick < 0.85) {
      ctx.fillStyle = "rgba(26, 48, 16, 0.25)";
    } else {
      ctx.fillStyle = "rgba(110, 90, 56, 0.16)";
    }
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates warm cedar wood grain texture for the garden fence planks and posts.
 */
export function createWoodTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#8d6241";
  ctx.fillRect(0, 0, width, height);

  // Vertical wood grain streaks
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * width;
    const w = 1 + Math.random() * 5;
    const alpha = 0.05 + Math.random() * 0.12;
    ctx.fillStyle =
      Math.random() > 0.5
        ? `rgba(54, 32, 18, ${alpha})`
        : `rgba(176, 132, 90, ${alpha})`;
    ctx.fillRect(x, 0, w, height);
  }

  // Subtle knots
  for (let i = 0; i < 5; i++) {
    const kx = 20 + Math.random() * (width - 40);
    const ky = 40 + Math.random() * (height - 80);
    const rx = 5 + Math.random() * 9;
    const ry = 14 + Math.random() * 22;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
    g.addColorStop(0, "rgba(42, 24, 12, 0.55)");
    g.addColorStop(0.6, "rgba(70, 44, 24, 0.25)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle radial soft shadow / decal texture for stepping stones & mower target ring.
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, "rgba(255, 246, 200, 1)");
  grad.addColorStop(0.35, "rgba(255, 224, 130, 0.55)");
  grad.addColorStop(1, "rgba(255, 200, 90, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
