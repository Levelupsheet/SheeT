// Sculpts a solid hull from a top-down sprite. The silhouette is inflated into a
// rounded body (thickest in the middle, closing to nothing at the outline) and the
// painted highlights add panel relief. Pure data in, typed arrays out: no DOM or WebGL.
// px: RGBA bytes of a size x size image, row 0 at the top.
export function sculptHull(px, size, grid = 56) {
  const M = size, count = M * M;
  const inside = new Uint8Array(count), lum = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    inside[i] = px[i * 4 + 3] > 178 ? 1 : 0;   // solid paint only: soft glows around the art are not hull
    lum[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
  }
  // Keep the ship itself: stray specks or marks elsewhere in the image are not hull.
  const label = new Int32Array(count), sizes = [0], queue = new Int32Array(count);
  for (let start = 0; start < count; start++) {
    if (!inside[start] || label[start]) continue;
    const id = sizes.length; let head = 0, tail = 0, n = 0; queue[tail++] = start; label[start] = id;
    while (head < tail) {
      const i = queue[head++], x = i % M; n++;
      if (x > 0 && inside[i - 1] && !label[i - 1]) { label[i - 1] = id; queue[tail++] = i - 1; }
      if (x < M - 1 && inside[i + 1] && !label[i + 1]) { label[i + 1] = id; queue[tail++] = i + 1; }
      if (i >= M && inside[i - M] && !label[i - M]) { label[i - M] = id; queue[tail++] = i - M; }
      if (i < count - M && inside[i + M] && !label[i + M]) { label[i + M] = id; queue[tail++] = i + M; }
    }
    sizes.push(n);
  }
  let main = 0; for (let id = 1; id < sizes.length; id++) if (sizes[id] > sizes[main]) main = id;
  // Parts of the same ship (detached pods, engines) stay; anything under 4% of the body goes.
  let x0 = M, x1 = -1, y0 = M, y1 = -1;
  for (let i = 0; i < count; i++) {
    if (inside[i] && sizes[label[i]] < sizes[main] * .04) inside[i] = 0;
    if (inside[i]) { const x = i % M, y = (i - x) / M; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  // The painted area of the sprite, in texture coordinates (v points up).
  const bounds = x1 < 0 ? { u0: 0, u1: 1, v0: 0, v1: 1 } : { u0: x0 / M, u1: (x1 + 1) / M, v0: 1 - (y1 + 1) / M, v1: 1 - y0 / M };
  const midU = (bounds.u0 + bounds.u1) / 2, midV = (bounds.v0 + bounds.v1) / 2;
  // Engine mounts: the pair of columns beside the centreline where the hull reaches
  // furthest aft, so exhaust sits on the tail whatever the ship's shape.
  const engine = { x: .17, y: -.5 };
  if (x1 >= 0) {
    const mid = (x0 + x1) / 2, half = (x1 - x0 + 1) / 2, tall = y1 - y0 + 1;
    const aft = x => { x = Math.round(x); if (x < 0 || x >= M) return -1; for (let y = y1; y >= y0; y--) if (inside[y * M + x]) return y; return -1; };
    let best = -1;
    for (let o = Math.max(1, half * .08); o <= half * .7; o++) {
      const reach = Math.min(aft(mid - o), aft(mid + o));
      if (reach > best) { best = reach; engine.x = o / (half * 2); }
    }
    if (best >= 0) engine.y = -((best + 1 - y0) / tall - .5);
  }
  // Distance from each inside pixel to the outline (two-pass chamfer).
  const d = new Float32Array(count), FAR = 1e6, at = (x, y) => (x < 0 || y < 0 || x >= M || y >= M) ? 0 : d[y * M + x];
  for (let i = 0; i < count; i++) d[i] = inside[i] ? FAR : 0;
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const i = y * M + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
  for (let y = M - 1; y >= 0; y--) for (let x = M - 1; x >= 0; x--) {
    const i = y * M + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }
  // Soften the painted light so relief follows panels, not noise.
  const blur = src => {
    const out = new Float32Array(count);
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      let sum = 0, n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const xx = x + ox, yy = y + oy; if (xx < 0 || yy < 0 || xx >= M || yy >= M) continue;
        sum += src[yy * M + xx]; n++;
      }
      out[y * M + x] = sum / n;
    }
    return out;
  };
  const soft = blur(blur(lum));
  // Body thickness scales with how deep the widest part of the ship is, so thin
  // wings stay thin and the fuselage reads as the high point.
  let deepest = 1; for (let i = 0; i < count; i++) if (d[i] > deepest) deepest = d[i];
  const radius = Math.max(3, Math.min(M * .16, deepest * .9));
  const h = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    if (!inside[i]) continue;
    const r = Math.min(1, Math.max(0, d[i] - .5) / radius), dome = Math.sqrt(1 - (1 - r) * (1 - r));
    const spine = Math.min(1, d[i] / deepest);
    h[i] = Math.max(0, dome * (.62 + .38 * spine) + (soft[i] - .45) * .22 * r);
  }
  const height = blur(h);
  for (let i = 0; i < count; i++) if (!inside[i]) height[i] = 0;
  const sample = (u, v) => {
    const fx = Math.min(M - 1, Math.max(0, u * (M - 1))), fy = Math.min(M - 1, Math.max(0, (1 - v) * (M - 1)));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(M - 1, x0 + 1), y1 = Math.min(M - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    return (height[y0 * M + x0] * (1 - tx) + height[y0 * M + x1] * tx) * (1 - ty) + (height[y1 * M + x0] * (1 - tx) + height[y1 * M + x1] * tx) * ty;
  };
  // Two sheets over the sprite: the painted top and a shallower keel.
  const G = grid, row = G + 1, verts = row * row;
  const position = new Float32Array(verts * 2 * 3), uv = new Float32Array(verts * 2 * 2), side = new Float32Array(verts * 2), lift = new Float32Array(verts);
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
    const k = j * row + i, u = i / G, v = j / G, z = sample(u, v); lift[k] = z;
    // Centred on the painted area so the hull turns about its own middle.
    position.set([u - midU, v - midV, z], k * 3); position.set([u - midU, v - midV, -z * .55], (verts + k) * 3);
    uv.set([u, v], k * 2); uv.set([u, v], (verts + k) * 2);
    side[k] = 1; side[verts + k] = 0;
  }
  const index = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const a = j * row + i, b = a + 1, c = a + row, e = c + 1;
    if (!(lift[a] || lift[b] || lift[c] || lift[e])) continue;   // empty cell
    index.push(a, b, e, a, e, c);
    index.push(verts + a, verts + e, verts + b, verts + a, verts + c, verts + e);
  }
  return { position, uv, side, index: verts * 2 > 65535 ? new Uint32Array(index) : new Uint16Array(index), filled: index.length / 12, peak: Math.max(...lift), bounds, engine };
}

// One original ship is a JPEG on a white card; lift the card away from the edges inwards.
export function clearBackdrop(c, w, h) {
  const data = c.getImageData(0, 0, w, h), px = data.data, seen = new Uint8Array(w * h), stack = [];
  const white = i => px[i * 4] > 232 && px[i * 4 + 1] > 232 && px[i * 4 + 2] > 232;
  for (let x = 0; x < w; x++) stack.push(x, x + (h - 1) * w);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || !white(i)) continue;
    seen[i] = 1; px[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w); if (i < w * (h - 1)) stack.push(i + w);
  }
  c.putImageData(data, 0, 0);
}
