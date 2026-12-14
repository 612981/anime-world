// Sakuga 60fps damped spring physics + 2D Canvas VFX engine.
// Calibrated for Gallery White + Pitch Ink + Electric Studio Cobalt (#1A56DB).

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rnd = (a = 1, b?: number): number =>
  b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const out = (t: number): number => 1 - (1 - t) ** 3;
export const inn = (t: number): number => t * t * t;
export const back = (t: number): number =>
  1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

export class Spring {
  x: number;
  v: number;
  to: number;
  k: number;
  d: number;

  constructor(x = 0, k = 300, d = 20) {
    this.x = x;
    this.v = 0;
    this.to = x;
    this.k = k;
    this.d = d;
  }

  step(dt: number): number {
    if (!(dt > 0)) return this.x;
    for (let n = Math.ceil(dt / 0.008), h = dt / n; n--; ) {
      this.v += (-this.k * (this.x - this.to) - this.d * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export const PALETTE = {
  fill: '#F2EFE6',
  shade: '#9CA69E',
  line: '#0B100E',
  accent: '#E6C677',
  nsfw: '#E58080',
  ink: '#F2EFE6',
  sfx: ['#F2EFE6', '#0B100E'] as const,
};

interface Particle {
  t: number;
  life: number;
  dead?: boolean;
  draw: (k: number, t: number, dt: number) => void;
}

export interface CanvasLayer {
  c: HTMLCanvasElement | null;
  g: CanvasRenderingContext2D | null;
  live: Particle[];
  dirty: boolean;
}

let g: CanvasRenderingContext2D | null = null;
let dpr = 1;
let userVfxEnabled = true;
let prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (typeof window !== 'undefined') {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener?.('change', (e) => {
    prefersReducedMotion = e.matches;
  });
}

export function setSakugaVfxEnabled(enabled: boolean): void {
  userVfxEnabled = enabled;
}

export function isSakugaCalm(): boolean {
  return prefersReducedMotion || !userVfxEnabled;
}

export function isMotionReduced(): boolean {
  return prefersReducedMotion;
}

const front: CanvasLayer = { c: null, g: null, live: [], dirty: false };
const layers: CanvasLayer[] = [front];

function sizeFront(): void {
  if (typeof window === 'undefined') return;
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  if (front.c) {
    front.c.width = Math.round(window.innerWidth * dpr);
    front.c.height = Math.round(window.innerHeight * dpr);
  }
}

function ensureFront(): void {
  if (typeof document === 'undefined' || front.c || !document.body) return;
  const c = document.createElement('canvas');
  c.className = 'sakuga-fx-overlay';
  c.setAttribute('aria-hidden', 'true');
  document.body.append(c);
  front.c = c;
  front.g = c.getContext('2d');
  sizeFront();
  window.addEventListener('resize', sizeFront, { passive: true });
}

export function createBackLayer(canvas: HTMLCanvasElement): CanvasLayer {
  const layer: CanvasLayer = { c: canvas, g: canvas.getContext('2d'), live: [], dirty: false };
  layers.push(layer);
  return layer;
}

export function removeBackLayer(layer: CanvasLayer): void {
  const idx = layers.indexOf(layer);
  if (idx > 0) layers.splice(idx, 1);
  layer.live = [];
  layer.dirty = false;
}

let now = 0;
let last = 0;
let running = false;
const frames = new Set<(dt: number) => void>();
const timers: Array<{ at: number; f: () => void }> = [];

function start(): void {
  if (running || typeof requestAnimationFrame === 'undefined') return;
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

export function later(ms: number, f: () => void): void {
  timers.push({ at: now + ms / 1000, f });
  start();
}

export function subscribeFrame(fn: (dt: number) => void): () => void {
  frames.add(fn);
  start();
  return () => {
    frames.delete(fn);
  };
}

function tickLayers(dt: number): void {
  for (const L of layers) {
    if (!L.c || !L.g || (!L.live.length && !L.dirty)) continue;
    let ox = window.scrollX;
    let oy = window.scrollY;
    if (L !== front) {
      if (!L.c.isConnected) {
        L.live = [];
        L.dirty = false;
        continue;
      }
      const r = L.c.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (L.c.width !== w) L.c.width = w;
      if (L.c.height !== h) L.c.height = h;
      ox += r.left;
      oy += r.top;
    }
    g = L.g;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, L.c.width / dpr, L.c.height / dpr);
    g.translate(-ox, -oy);
    g.lineJoin = g.lineCap = 'round';
    L.live = L.live.filter((p) => !p.dead && (p.t += dt) < p.life);
    for (const p of L.live) {
      g.save();
      p.draw(p.t / p.life, p.t, dt);
      g.restore();
    }
    L.dirty = L.live.length > 0;
  }
}

function loop(ms: number): void {
  if (!running) return;
  const dt = clamp((ms - last) / 1000, 0, 0.034);
  last = ms;
  now += dt;

  const due = timers.filter((q) => q.at <= now).sort((a, b) => a.at - b.at);
  if (due.length) {
    for (const q of due) {
      const idx = timers.indexOf(q);
      if (idx !== -1) timers.splice(idx, 1);
    }
    for (const q of due) q.f();
  }

  for (const f of frames) f(dt);
  tickLayers(dt);

  if (!frames.size && !timers.length && layers.every((L) => !L.live.length && !L.dirty)) {
    running = false;
    return;
  }
  requestAnimationFrame(loop);
}

function add(
  life: number,
  draw: (k: number, t: number, dt: number) => void,
  layer?: CanvasLayer
): Particle {
  const p: Particle = { t: 0, life, draw };
  if (!isSakugaCalm()) {
    const target = layer || front;
    if (target === front) ensureFront();
    target.live.push(p);
    start();
  }
  return p;
}

function blob(
  cs: Array<[number, number, number]>,
  lw = 1.5,
  { lx = -1, arcs = false, deep = 1 } = {}
): void {
  if (!g) return;
  const u = new Path2D();
  for (const [x, y, r] of cs) {
    if (r > 0.3) {
      u.moveTo(x + r, y);
      u.arc(x, y, r, 0, TAU);
    }
  }
  g.save();
  g.lineWidth = lw * 2;
  g.strokeStyle = PALETTE.line;
  g.stroke(u);
  g.restore();

  g.save();
  g.clip(u);
  g.fillStyle = PALETTE.shade;
  g.fillRect(-1e4, -1e4, 2e4, 2e4);
  const r = cs[0] ? cs[0][2] : 8;
  g.save();
  g.translate(lx * r * 0.2 * deep, -r * 0.26 * deep);
  g.fillStyle = PALETTE.fill;
  g.fill(u);
  g.restore();

  if (arcs) {
    g.strokeStyle = PALETTE.line;
    g.lineWidth = lw * 0.75;
    g.beginPath();
    for (const [x, y, rr] of cs) {
      if (rr > 3) {
        g.moveTo(x + Math.cos(-2.7) * rr, y + Math.sin(-2.7) * rr);
        g.arc(x, y, rr, -2.7, -0.5);
      }
    }
    g.stroke();
  }
  g.restore();
}

function shape(path: Path2D, lw = 1.5, off = 3, fill = PALETTE.fill): void {
  if (!g) return;
  g.save();
  g.lineWidth = lw * 2;
  g.strokeStyle = PALETTE.line;
  g.stroke(path);
  g.restore();

  g.save();
  g.clip(path);
  g.fillStyle = PALETTE.shade;
  g.fillRect(-1e4, -1e4, 2e4, 2e4);
  g.translate(-off * 0.7, -off);
  g.fillStyle = fill;
  g.fill(path);
  g.restore();
}

export function puff(
  x: number,
  y: number,
  { n = 5, size = 13, vx = 0, vy = -18, life = 0.8, spread = 1 } = {}
): void {
  const lobes = Array.from({ length: n }, (_, i) => ({
    a: (i / n) * TAU + rnd(0.6),
    d: rnd(0.25, 0.9) * size * spread,
    r: rnd(0.55, 1) * size,
    ph: rnd(TAU),
    sp: rnd(0.6, 1.3),
  }));
  lobes.unshift({ a: 0, d: 0, r: size, ph: 0, sp: 1 });

  add(life, (k, t) => {
    const grow = back(clamp(t / 0.22));
    const die = 1 - inn(clamp((k - 0.55) / 0.45));
    const px = x + vx * out(k) * life;
    const py = y + vy * out(k) * life;
    blob(
      lobes.map((l) => [
        px + Math.cos(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9),
        py + Math.sin(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9) - out(k) * 5 * l.sp,
        l.r * grow * die * (1 + Math.sin(t * 9 + l.ph) * 0.05),
      ]),
      1.5,
      { lx: 0.5, arcs: size > 6.5, deep: 1.5 }
    );
  });
}

export function burst(
  x: number,
  y: number,
  { r = 44, spikes = 13, life = 0.34, layer }: { r?: number; spikes?: number; life?: number; layer?: CanvasLayer } = {}
): void {
  const j = Array.from({ length: spikes * 2 }, (_, i) =>
    i % 2 ? rnd(0.34, 0.5) : rnd(0.75, 1.15)
  );
  const rot = rnd(TAU);
  const pins = Array.from({ length: 8 }, (_, i) => ({
    a: (i / 8) * TAU + rnd(0.5),
    l: rnd(1.25, 1.75),
    w: rnd(0.03, 0.055),
  }));
  const star = (R: number, turn: number, inner = 1) => {
    const p = new Path2D();
    j.forEach((m, i) => {
      const a = rot + turn + (i / j.length) * TAU;
      const rr = R * (i % 2 ? m * inner : m);
      if (i === 0) p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    });
    p.closePath();
    return p;
  };

  add(
    life,
    (k) => {
      if (!g) return;
      const R = r * out(clamp(k / 0.3));
      const hollow = 1 + inn(clamp((k - 0.35) / 0.65)) * 1.3;
      const r0 = R * 0.6 * Math.min(1.9, hollow);

      g.save();
      g.fillStyle = PALETTE.accent;
      g.beginPath();
      for (const n of pins) {
        const l = R * n.l;
        if (l <= r0) continue;
        g.moveTo(x + Math.cos(n.a - n.w) * r0, y + Math.sin(n.a - n.w) * r0);
        g.lineTo(x + Math.cos(n.a) * l, y + Math.sin(n.a) * l);
        g.lineTo(x + Math.cos(n.a + n.w) * r0, y + Math.sin(n.a + n.w) * r0);
      }
      g.fill();
      g.restore();

      const big = star(R * 1.16, 0.19, hollow);
      g.save();
      g.fillStyle = PALETTE.shade;
      g.fill(big);
      g.strokeStyle = PALETTE.line;
      g.lineWidth = 1.25;
      g.stroke(big);
      g.restore();

      shape(star(R * 0.84, 0, hollow), 1.4, 3);
    },
    layer
  );
}

export function shards(
  x: number,
  y: number,
  { n = 7, speed = 190, size = 5, life = 0.75, dir = -Math.PI / 2, arc = Math.PI, grav = 420 } = {}
): void {
  for (let i = 0; i < n; i++) {
    const a = dir + rnd(-arc, arc) / 2;
    const v = speed * rnd(0.5, 1.15);
    const s = size * rnd(0.6, 1.4);
    const spin = rnd(-7, 7);
    const pts = [
      [-1.4, 0.1],
      [-0.6, -0.7],
      [1.2, -0.45],
      [1.5, 0.15],
      [0.4, 0.75],
    ].map(([px, py]) => [px * rnd(0.8, 1.2), py * rnd(0.8, 1.2)] as const);

    add(life * rnd(0.7, 1), (k, t) => {
      if (!g) return;
      const px = x + Math.cos(a) * v * t;
      const py = y + Math.sin(a) * v * t + grav * t * t;
      const sc = s * (1 - inn(clamp((k - 0.6) / 0.4)));
      g.translate(px, py);
      g.rotate(spin * t + a);
      const p = new Path2D();
      pts.forEach(([u, w], q) => {
        if (q === 0) p.moveTo(u * sc, w * sc);
        else p.lineTo(u * sc, w * sc);
      });
      p.closePath();
      shape(p, 1.1, sc * 0.45, PALETTE.fill);
    });
  }
}

export function lines(
  x: number,
  y: number,
  { n = 7, dir = Math.PI, len = 46, spread = 26, life = 0.3 } = {}
): void {
  for (let i = 0; i < n; i++) {
    const o = rnd(-spread, spread);
    const l = len * rnd(0.5, 1.3);
    const d = rnd(0, 0.25);
    const w = rnd(1, 2.4);
    add(life, (k) => {
      if (!g) return;
      const kk = clamp((k - d) / (1 - d));
      const a = out(kk);
      const b = inn(kk);
      const px = x - Math.sin(dir) * o;
      const py = y + Math.cos(dir) * o;
      g.strokeStyle = PALETTE.line;
      g.lineWidth = w * (1 - b);
      g.beginPath();
      g.moveTo(px + Math.cos(dir) * l * b * 1.4, py + Math.sin(dir) * l * b * 1.4);
      g.lineTo(px + Math.cos(dir) * l * (0.2 + a * 1.2), py + Math.sin(dir) * l * (0.2 + a * 1.2));
      if (kk > 0) g.stroke();
    });
  }
}

export function ticks(
  x: number,
  y: number,
  { n = 3, r = 16, len = 9, dir = -0.9, life = 0.4, fan = 0.42, color }: { n?: number; r?: number; len?: number; dir?: number; life?: number; fan?: number; color?: string } = {}
): void {
  add(life, (k) => {
    if (!g) return;
    const a = out(clamp(k / 0.5));
    const b = inn(clamp((k - 0.4) / 0.6));
    g.save();
    g.fillStyle = color || PALETTE.accent;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const an = dir + (i - (n - 1) / 2) * fan;
      const r0 = r + len * b * 1.25;
      const r1 = r + len * a * 1.25;
      const hw = 0.07 + 2.2 / (r1 + 8);
      if (r1 - r0 < 0.6) continue;
      g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0);
      g.lineTo(x + Math.cos(an - hw) * r1, y + Math.sin(an - hw) * r1);
      g.lineTo(x + Math.cos(an + hw) * r1, y + Math.sin(an + hw) * r1);
      g.closePath();
    }
    g.fill();
    g.restore();
  });
}

export function donut(
  x: number,
  y: number,
  { r = 20, vx = 30, vy = -50, life = 1, tilt = -0.25 } = {}
): void {
  const ph = rnd(TAU);
  add(life, (k, t) => {
    if (!g) return;
    const s = back(clamp(t / 0.22)) * (1 - inn(clamp((k - 0.6) / 0.4)));
    const px = x + vx * out(k) * life;
    const py = y + vy * out(k) * life;
    const hole = 0.42 + 0.22 * k;
    if (s < 0.03) return;
    const p = new Path2D();
    for (const [m, bump] of [
      [1, 0.09],
      [hole, 0.05],
    ]) {
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * TAU;
        const rr = r * s * m * (1 + bump * Math.sin(a * 9 + ph + t * 2));
        const ex = Math.cos(a) * rr;
        const ey = Math.sin(a) * rr * 0.52;
        const tx = px + ex * Math.cos(tilt) - ey * Math.sin(tilt);
        const ty = py + ex * Math.sin(tilt) + ey * Math.cos(tilt);
        if (i === 0) p.moveTo(tx, ty);
        else p.lineTo(tx, ty);
      }
    }
    g.save();
    g.lineWidth = 3;
    g.strokeStyle = PALETTE.line;
    g.stroke(p);
    g.restore();

    g.save();
    g.clip(p, 'evenodd');
    g.fillStyle = PALETTE.shade;
    g.fillRect(-1e4, -1e4, 2e4, 2e4);
    g.translate(r * 0.06, -r * 0.2);
    g.fillStyle = PALETTE.fill;
    g.fill(p, 'evenodd');
    g.restore();
  });
}

export function wob(x: number, y: number, { dir = 1, r = 16, life = 0.45 } = {}): void {
  add(life, (k) => {
    if (!g) return;
    g.strokeStyle = PALETTE.line;
    g.lineWidth = 2.2 * (1 - k);
    if (g.lineWidth < 0.2) return;
    g.beginPath();
    for (const d of [0, 7]) {
      const rr = r + d + out(k) * 8;
      const c = dir > 0 ? 0 : Math.PI;
      g.moveTo(x - dir * r + Math.cos(c - 0.45) * rr, y + Math.sin(c - 0.45) * rr);
      g.arc(x - dir * r, y, rr, c - 0.45, c + 0.45);
    }
    g.stroke();
  });
}

export function kira(
  x: number,
  y: number,
  { r = 9, life = 0.6, col }: { r?: number; life?: number; col?: string } = {}
): void {
  add(life, (k, t) => {
    if (!g) return;
    const s = r * Math.sin(k * Math.PI) ** 0.6;
    const q = s * 0.16;
    const p = new Path2D();
    g.translate(x, y);
    g.rotate(Math.sin(t * 3) * 0.2);
    p.moveTo(0, -s);
    p.quadraticCurveTo(q, -q, s * 0.7, 0);
    p.quadraticCurveTo(q, q, 0, s);
    p.quadraticCurveTo(-q, q, -s * 0.7, 0);
    p.quadraticCurveTo(-q, -q, 0, -s);
    g.save();
    g.fillStyle = col || PALETTE.fill;
    g.fill(p);
    g.restore();
    g.strokeStyle = PALETTE.accent;
    g.lineWidth = 2;
    g.stroke(p);
  });
}

const DON_WORD: [number, number, string] = [
  520,
  297,
  'M3 290C4 287 6 283 7 281C9 277 18 252 19 248C20 246 19 246 15 250C13 253 11 255 11 254C12 253 15 242 19 230C24 218 30 195 34 180C38 165 43 144 46 133C49 122 51 113 51 113C50 113 50 110 51 107C52 104 52 98 52 94C53 86 57 69 63 54C69 41 69 40 70 41C71 42 72 42 74 40L76 38L75 40C75 43 76 42 85 34C90 28 94 24 95 24C95 24 94 27 92 30C87 40 88 40 100 28C106 22 111 18 111 18C111 18 110 20 109 22C107 28 108 28 114 23C123 15 124 15 122 19C120 21 120 22 121 21C124 20 132 14 136 10C141 5 141 5 136 14C132 23 132 23 135 23C136 22 136 22 135 24C133 29 131 36 132 36C132 36 133 35 135 34C136 32 138 31 138 31C138 31 136 39 132 48C123 71 97 147 98 148C98 148 101 147 105 145C108 144 116 141 122 138C128 136 141 131 150 128C179 117 232 98 234 98C235 98 233 101 229 104C226 108 223 111 223 111C224 111 222 114 219 117C213 124 213 124 216 123C218 123 218 124 214 128C209 133 205 139 204 142C203 143 203 143 205 142C208 140 208 141 204 147C201 150 200 152 201 152C204 151 203 152 197 159C193 163 192 166 194 166C196 166 192 169 182 173C176 175 172 177 170 176C169 176 166 177 163 178C157 180 144 185 143 185C143 185 143 184 144 184C144 183 144 183 143 183C142 183 137 185 132 186C122 189 99 198 90 201L85 204L80 216C73 232 61 258 59 261C57 263 57 263 58 258L58 252L55 255C54 256 52 259 51 260C50 261 49 262 50 261C51 258 48 261 43 267C37 274 36 274 39 268C40 265 41 262 41 262C41 261 36 266 29 273C23 280 18 285 17 285C17 284 18 282 19 279C23 271 22 272 14 281C10 286 5 291 4 292L1 296L3 290ZM223 274C222 274 221 273 220 273C219 273 218 272 218 271C218 266 214 260 212 260C211 261 210 260 210 258C208 251 208 247 208 247C208 246 208 246 207 246C207 246 206 243 207 239C207 234 207 232 206 232C205 233 205 232 206 227C207 225 210 222 214 218C222 213 223 212 220 217C218 221 220 220 233 211C244 203 247 201 243 205C242 207 241 208 241 208C242 210 296 172 333 144C343 137 352 131 353 130C356 129 382 110 397 98C403 94 408 90 408 90C408 91 403 99 397 107C393 112 393 116 396 111C397 111 398 110 398 110C398 111 394 116 390 122C379 135 379 136 382 134C384 133 384 133 383 134C379 140 373 148 372 149C371 151 371 151 381 143C385 140 388 138 389 138C389 138 386 142 382 147C378 151 375 155 375 156C377 158 353 182 344 189C342 191 332 199 323 206C304 222 280 241 277 242C276 242 273 244 269 247C259 255 226 276 225 276C225 276 224 275 223 274ZM373 264C372 264 372 263 372 262C372 261 371 259 370 259C369 257 369 257 370 252C373 244 372 243 370 246C366 249 366 248 369 243C373 237 378 226 378 225C378 222 386 217 398 211C411 204 415 202 413 204C412 205 412 206 412 207C413 207 429 203 432 202C434 201 435 200 429 212C425 222 425 222 432 217C436 214 436 214 428 226C424 231 420 238 418 242L414 249L403 255C397 258 391 261 389 263C384 266 384 266 385 263C385 261 383 261 378 264C375 265 374 265 373 264ZM392 199C392 196 438 54 441 46C444 41 453 28 458 23C463 18 463 18 462 21C461 23 460 25 459 27L458 29L461 27C462 26 467 22 470 19C477 13 477 13 473 21C471 24 470 27 470 27C471 27 476 24 483 20C496 12 497 11 495 14C491 17 494 16 505 9C512 5 517 2 517 2C518 2 515 6 512 10C507 17 500 29 502 29C502 29 504 28 506 26C509 25 511 23 512 23C514 22 514 21 507 32C499 44 497 49 502 44C505 41 504 44 498 55C488 70 483 79 477 92C473 98 470 103 470 104C467 107 455 132 456 131C460 128 459 131 450 145C446 153 438 166 434 174C425 190 425 191 426 184L426 179L420 184C416 188 412 191 411 193C409 196 408 194 410 189C411 185 410 185 405 191C403 193 401 195 401 194C402 191 401 192 396 196C394 199 392 200 392 199ZM226 147C228 140 228 140 226 141C225 141 225 140 227 136C232 128 235 122 234 121C234 120 235 118 237 115C245 103 245 103 242 104C241 105 241 104 244 102C250 96 260 88 264 87C268 86 282 87 281 88C281 89 283 89 285 89C287 89 289 90 289 90C289 91 294 92 299 94C304 95 309 96 309 97C310 98 319 102 325 102C331 103 331 103 326 108C325 110 323 113 323 113C323 114 320 118 316 121C312 125 309 129 309 129C310 129 307 132 304 136L299 142L290 142C279 141 265 142 245 148C235 150 226 152 225 153L223 153L226 147ZM133 121C133 103 157 28 160 39C160 41 161 41 166 35C173 28 174 28 173 32C171 36 172 36 180 32C184 30 188 28 188 29C189 29 192 28 195 26C201 22 202 22 199 29C197 31 196 36 195 39C192 46 167 99 165 101C164 102 164 102 164 100C164 99 163 100 158 104C153 109 153 109 153 107L153 104L149 107C147 108 143 112 139 116C136 120 133 122 133 121ZM180 104C180 97 192 64 203 43C210 29 220 16 218 22L218 25L225 21C231 16 233 15 231 18C226 25 230 23 245 13C251 10 255 7 255 8C255 8 253 12 251 15C246 22 245 25 248 22C251 20 250 22 246 30C241 38 240 39 243 38C245 37 245 36 228 62C212 85 208 91 209 87C209 85 208 84 207 86C206 86 204 88 202 90L198 93L199 90C200 87 198 88 188 98C184 102 180 105 180 104Z',
];

let bakedDon: HTMLCanvasElement | null = null;

function getBakedDon(): HTMLCanvasElement {
  if (bakedDon) return bakedDon;
  const [w, h, d] = DON_WORD;
  const path = new Path2D(d);
  const pad = 26;
  const e = w * 0.036;
  const c = document.createElement('canvas');
  c.width = w + pad * 2;
  c.height = h + pad * 2;
  const x = c.getContext('2d')!;
  x.translate(pad, pad);
  x.lineJoin = 'round';
  x.strokeStyle = x.fillStyle = PALETTE.sfx[1];
  x.lineWidth = e * 2.1;
  x.stroke(path);
  x.fill(path);
  x.fillStyle = PALETTE.sfx[0];
  x.fill(path);
  bakedDon = c;
  return c;
}

export function sfxDon(x: number, y: number, { size = 152, rot = -0.11, life = 1.0 } = {}): void {
  const s = new Spring(0.2, 520, 17);
  s.to = 1;
  let lastT = 0;
  const c = getBakedDon();
  const k0 = size / DON_WORD[0];
  add(life, (k, t) => {
    if (!g) return;
    const sc = s.step(t - lastT) * (1 - inn(clamp((k - 0.86) / 0.14))) * k0;
    lastT = t;
    g.translate(x + Math.sin(t * 31) * 0.8, y + Math.cos(t * 27) * 0.8);
    g.rotate(rot + Math.sin(t * 6) * 0.03);
    g.drawImage(c, (-c.width / 2) * sc, (-c.height / 2) * sc, c.width * sc, c.height * sc);
  });
}

export function at(el: Element, fx = 0.5, fy = 0.5) {
  const b = el.getBoundingClientRect();
  return {
    x: b.left + window.scrollX + b.width * fx,
    y: b.top + window.scrollY + b.height * fy,
    w: b.width,
    h: b.height,
  };
}
