// @ts-nocheck
// Pictures of one bottle, alone, standing on its box and beside it, for the screens that have no 3D. Drawn with the shelf's own graphics, where nobody sees it.
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { makeBottle, disposeBottle } from './bottles.js';
import { makeBox, boxMaterial, sizeOf, dressOf, groundTone, colorOf, lightness, shade } from './boxes.js';

const H = 880, YAW = -0.44, TURN = 0.2, SHOWN = 5 /* cm of the box that are seen */, rad = Math.PI / 180;

/** on: 'none', 'box' or 'pair' (the bottle in front of its closed box, a square picture). free(): nobody is touching anything. Gives a WebP, or null if the shelf was closed or used meanwhile. */
export async function portrait(shared, b, on, free) {
  const W = on === 'pair' ? 880 : 680;
  const light = lightness(colorOf(b)), tone = groundTone(colorOf(b), light > 0.62 ? 0.5 : 0.76);
  const studio = createStudio(document.createElement('div'), { on: shared, backdrop: tone, fov: 16 }), { scene, camera } = studio, { renderer } = shared, trash = [];
  // Drawn twice as big and scaled down for smooth edges: a smoothed (multisample) picture can't be read back, it comes out empty.
  const rt = new THREE.WebGLRenderTarget(W * 2, H * 2); rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; // the same colours as on the screen
  const bottle = makeBottle(b, { quality: 'hero', left: b.left }), u = bottle.userData; bottle.rotation.y = TURN + (on === 'box' ? YAW : 0); scene.add(bottle);
  try {
    let wide = u.width, low = -0.5;
    if (on === 'box') {
      const dress = dressOf(b), s = sizeOf(b, dress), size = { ...s, d: Math.max(s.d, Math.min(u.depth + 1.1, 7.6)), w: Math.max(s.w, u.width + 1) };
      const box = makeBox(b, { size, dens: 70, least: 0.6, quality: 'hero', dress }), g = new THREE.Group(), mat = boxMaterial(box, { value: new THREE.Color(tone) }, true), top = box.cut + 0.8;
      const body = new THREE.Mesh(box.geo.base, mat), tray = new THREE.Mesh(box.geo.tray, new THREE.MeshBasicMaterial({ color: lightness(box.stock) > 0.8 ? shade(box.stock, 0.82, 0.04) : '#d8c5a3' }));
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(size.w - 0.5, size.d - 0.5).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.35 }));
      body.castShadow = body.receiveShadow = shadow.receiveShadow = true; tray.position.y = top - 0.1; shadow.position.y = top - 0.08; g.add(body, tray, shadow); g.position.y = -top; g.rotation.y = YAW; scene.add(g);
      trash.push(...Object.values(box.geo), ...box.maps, mat, tray.material, shadow.geometry, shadow.material); wide = Math.hypot(size.w, size.d) * 0.98; low = -SHOWN;
    }
    let tall = u.height;
    if (on === 'pair') {
      const dress = dressOf(b), size = sizeOf(b, dress);
      const box = makeBox(b, { size, dens: 70, least: 0.6, quality: 'hero', dress }), g = new THREE.Group(), mat = boxMaterial(box, { value: new THREE.Color(tone) }, true);
      const body = new THREE.Mesh(box.geo.base, mat), lid = new THREE.Mesh(box.geo.lid, mat);
      body.castShadow = body.receiveShadow = lid.castShadow = lid.receiveShadow = true; lid.position.y = box.lidFrom; g.add(body, lid); scene.add(g);
      trash.push(...Object.values(box.geo), ...box.maps, mat);
      // Side by side, the bottle a little in front, overlapping the box by a finger.
      wide = u.width + size.w - 0.6; tall = Math.max(u.height, size.h);
      bottle.position.set((u.width - wide) / 2, 0, 1.5); bottle.rotation.y = TURN + YAW / 3; g.position.set((wide - size.w) / 2, 0, -1.5); g.rotation.y = YAW / 2;
    }
    const high = tall + 0.5, far = Math.max(high - low, (wide + 1.2) * H / W) / 2 / Math.tan(8 * rad), y = (high + low) / 2;
    camera.aspect = W / H; camera.position.set(0, y + far * Math.sin(8 * rad), far * Math.cos(8 * rad)); camera.near = far - 40; camera.far = far + 60; camera.lookAt(0, y, 0); camera.updateProjectionMatrix(); studio.aim({ x: 0, y: 4, z: 0, r: 18 });
    await renderer.compileAsync(scene, camera); if (!free()) return null;

    const was = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(); studio.light.seen.uFine.value = 4;
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.setClearColor(was, alpha);
    const px = new Uint8Array(W * H * 16); await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W * 2, H * 2, px);
    // upside down, and the see-through edges come already multiplied by how much they cover
    const big = document.createElement('canvas'); big.width = W * 2; big.height = H * 2; const bx = big.getContext('2d'), img = bx.createImageData(W * 2, H * 2), to = img.data;
    for (let r = 0; r < H * 2; r++) for (let i = (H * 2 - 1 - r) * W * 8, j = r * W * 8, end = j + W * 8; j < end; i += 4, j += 4) { const a = px[i + 3]; if (!a) continue; const k = 255 / a; to[j] = px[i] * k; to[j + 1] = px[i + 1] * k; to[j + 2] = px[i + 2] * k; to[j + 3] = a; }
    bx.putImageData(img, 0, 0); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, W, H); return await new Promise((done) => c.toBlob(done, 'image/webp', 0.86));
  } finally { for (const t of trash) t.dispose(); disposeBottle(bottle); rt.dispose(); studio.dispose(); }
}
