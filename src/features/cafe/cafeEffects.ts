import * as THREE from "three";
import { canvasTexture } from "./toon";

// Particle effects that live inside the cafe: confetti (subs) and a rain of bits (cheers).
// Both are driven by CafeScene.update(dt) and cost nothing while idle.

const FLOOR_Y = 0.015;
// Area above the room the particles fall over (inside the walls, in front of the back wall).
const AREA = { x0: -4.1, x1: 4.1, z0: -3.0, z1: 2.4, top: 4.0 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ─────────────────────────────────────────────────────────────────────────────
// Confetti: ~60 s of paper pieces that flutter down, pile up on the floor, and, when the
// animation ends, sink into the floor and vanish.
// ─────────────────────────────────────────────────────────────────────────────
type Piece = {
  state: 0 | 1 | 2 | 3; // free, falling, landed, sinking
  x: number; y: number; z: number;
  vy: number; sway: number; ph: number;
  rx: number; ry: number; rz: number;
  wx: number; wy: number; wz: number;
  sc: number; sink: number; rest: number;
};

const CONFETTI_COLORS = [0xff6f91, 0xffd66b, 0x7be0c3, 0x6fb7ff, 0xb48cff, 0xff9a5c, 0xffffff];

export class ConfettiRain {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private pieces: Piece[] = [];
  private readonly N = 900;
  private running = false;
  private elapsed = 0;
  private duration = 60;
  private acc = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private any = false;

  constructor() {
    const geo = new THREE.PlaneGeometry(0.055, 0.032);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.N);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    const c = new THREE.Color();
    for (let i = 0; i < this.N; i++) {
      c.setHex(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      this.mesh.setColorAt(i, c);
      this.pieces.push({ state: 0, x: 0, y: -10, z: 0, vy: 0, sway: 0, ph: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sc: 1, sink: 0, rest: 0 });
      this.hide(i);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.mesh);
    this.group.visible = false;
  }

  get isRunning() {
    return this.running || this.any;
  }

  /** (Re)start. Calling it while running just extends the show instead of stacking a second one. */
  start(seconds = 60) {
    this.duration = seconds;
    this.elapsed = 0;
    this.running = true;
    this.group.visible = true;
    for (let i = 0; i < 130; i++) this.spawn(true); // opening burst
  }

  private hide(i: number) {
    this.m.makeScale(0.0001, 0.0001, 0.0001);
    this.mesh.setMatrixAt(i, this.m);
  }

  private spawn(burst = false) {
    const i = this.pieces.findIndex((p) => p.state === 0);
    if (i < 0) return;
    const p = this.pieces[i];
    p.state = 1;
    p.x = rand(AREA.x0, AREA.x1);
    p.z = rand(AREA.z0, AREA.z1);
    p.y = burst ? rand(1.6, AREA.top) : AREA.top + rand(0, 0.4);
    p.vy = -rand(0.7, 1.35);
    p.sway = rand(0.12, 0.38);
    p.ph = rand(0, 6.28);
    p.rx = rand(0, 6.28); p.ry = rand(0, 6.28); p.rz = rand(0, 6.28);
    p.wx = rand(-7, 7); p.wy = rand(-7, 7); p.wz = rand(-5, 5);
    p.sc = rand(0.8, 1.5);
    p.sink = 0;
    p.rest = 0;
  }

  update(dt: number) {
    if (!this.running && !this.any) return;
    dt = Math.min(dt, 0.05);

    if (this.running) {
      this.elapsed += dt;
      this.acc += dt * 13;
      while (this.acc >= 1) {
        this.acc -= 1;
        this.spawn();
      }
      if (this.elapsed >= this.duration) this.running = false; // stop spawning: the finale
    }
    const ended = !this.running;

    let any = false;
    for (let i = 0; i < this.N; i++) {
      const p = this.pieces[i];
      if (p.state === 0) continue;
      any = true;

      if (p.state === 1) {
        p.ph += dt * 2.6;
        p.y += p.vy * dt;
        p.x += Math.sin(p.ph) * p.sway * dt;
        p.z += Math.cos(p.ph * 0.8) * p.sway * 0.6 * dt;
        p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
        if (p.y <= FLOOR_Y + Math.random() * 0.004) {
          p.y = FLOOR_Y + Math.random() * 0.01;
          p.state = 2; // landed: lie flat
          p.rx = -Math.PI / 2 + rand(-0.15, 0.15);
          p.ry = rand(-0.15, 0.15);
        }
      } else if (p.state === 2) {
        // resting on the floor until the animation is over, then each piece sinks away
        if (ended) {
          p.rest += dt;
          if (p.rest > Math.random() * 0.06 + (i % 40) * 0.05) p.state = 3;
        }
      } else if (p.state === 3) {
        p.sink += dt / 1.6;
        if (p.sink >= 1) {
          p.state = 0;
          this.hide(i);
          continue;
        }
      }

      const k = p.state === 3 ? 1 - p.sink : 1;
      const yy = p.state === 3 ? p.y - p.sink * 0.04 : p.y;
      this.e.set(p.rx, p.ry, p.rz);
      this.q.setFromEuler(this.e);
      this.p.set(p.x, yy, p.z);
      const sc = Math.max(0.0001, p.sc * k);
      this.s.set(sc, sc, sc);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.any = any;
    if (!any && ended) this.group.visible = false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Bits rain: glowing bit-gems pour from the ceiling when someone cheers. The amount and the
// length of the shower scale with the number of bits; colours follow Twitch's bit tiers.
// ─────────────────────────────────────────────────────────────────────────────
const BIT_COLORS = [0x9aa0a6, 0xb36bff, 0x2fe0c0, 0x3aa3ff, 0xff4a3d]; // 1, 100, 1k, 5k, 10k

export class BitsRain {
  readonly group = new THREE.Group();
  private points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private readonly N = 320;
  private vy: number[] = [];
  private state: number[] = []; // 0 free, 1 falling, 2 landed
  private t: number[] = [];
  private base: THREE.Color[] = [];
  private tierMax = 0;
  private toSpawn = 0;
  private spawnRate = 0;
  private acc = 0;
  private time = 0;
  private any = false;

  constructor() {
    const tex = canvasTexture(96, 96, (ctx, w, h) => {
      // a white faceted gem (tinted per particle by vertex colour)
      const cx = w / 2;
      const cy = h / 2;
      ctx.beginPath();
      ctx.moveTo(cx, 6);
      ctx.lineTo(w - 10, cy - 6);
      ctx.lineTo(w - 22, h - 14);
      ctx.lineTo(22, h - 14);
      ctx.lineTo(10, cy - 6);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, "#c9c9c9");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.stroke();
      ctx.strokeStyle = "rgba(120,120,120,0.55)";
      ctx.beginPath();
      ctx.moveTo(10, cy - 6); ctx.lineTo(w - 10, cy - 6);
      ctx.moveTo(cx, 6); ctx.lineTo(34, cy - 6); ctx.lineTo(cx, h - 14);
      ctx.moveTo(cx, 6); ctx.lineTo(w - 34, cy - 6); ctx.lineTo(cx, h - 14);
      ctx.stroke();
    });
    this.pos = new Float32Array(this.N * 3);
    this.col = new Float32Array(this.N * 3);
    for (let i = 0; i < this.N; i++) {
      this.pos[i * 3 + 1] = -20;
      this.vy.push(0);
      this.state.push(0);
      this.t.push(0);
      this.base.push(new THREE.Color(0xffffff));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 0.46,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      alphaTest: 0.25,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 13;
    this.group.add(this.points);
    this.group.visible = false;
  }

  start(bits: number) {
    const count = Math.min(240, Math.max(14, Math.round(10 + bits / 3)));
    const seconds = Math.min(16, Math.max(3.5, 3 + bits / 70));
    this.tierMax = bits >= 10000 ? 4 : bits >= 5000 ? 3 : bits >= 1000 ? 2 : bits >= 100 ? 1 : 0;
    this.toSpawn += count;
    this.spawnRate = Math.max(this.spawnRate, this.toSpawn / seconds);
    this.group.visible = true;
  }

  private spawn() {
    const i = this.state.indexOf(0);
    if (i < 0) return;
    this.state[i] = 1;
    this.pos[i * 3] = rand(AREA.x0, AREA.x1);
    this.pos[i * 3 + 1] = AREA.top + rand(0, 0.6);
    this.pos[i * 3 + 2] = rand(AREA.z0, AREA.z1);
    this.vy[i] = -rand(2.4, 4.2);
    this.t[i] = 0;
    this.base[i].setHex(BIT_COLORS[Math.floor(Math.random() * (this.tierMax + 1))]);
  }

  update(dt: number) {
    if (!this.any && this.toSpawn <= 0) return;
    dt = Math.min(dt, 0.05);
    this.time += dt;

    if (this.toSpawn > 0) {
      this.acc += dt * this.spawnRate;
      while (this.acc >= 1 && this.toSpawn > 0) {
        this.acc -= 1;
        this.toSpawn -= 1;
        this.spawn();
      }
      if (this.toSpawn <= 0) {
        this.toSpawn = 0;
        this.spawnRate = 0;
      }
    }

    let any = false;
    for (let i = 0; i < this.N; i++) {
      const s = this.state[i];
      if (s === 0) continue;
      any = true;
      const k = i * 3;
      let bright = 1;
      if (s === 1) {
        this.pos[k + 1] += this.vy[i] * dt;
        bright = 0.8 + 0.4 * Math.sin(this.time * 14 + i * 1.7); // sparkle
        if (this.pos[k + 1] <= 0.12) {
          this.pos[k + 1] = 0.12;
          this.state[i] = 2;
          this.t[i] = 0;
        }
      } else {
        this.t[i] += dt;
        bright = Math.max(0, 1 - this.t[i] / 1.1); // fades out as it lies on the floor
        if (this.t[i] >= 1.1) {
          this.state[i] = 0;
          this.pos[k + 1] = -20;
          this.col[k] = this.col[k + 1] = this.col[k + 2] = 0;
          continue;
        }
      }
      this.col[k] = this.base[i].r * bright;
      this.col[k + 1] = this.base[i].g * bright;
      this.col[k + 2] = this.base[i].b * bright;
    }
    const g = this.points.geometry;
    (g.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    this.any = any;
    if (!any && this.toSpawn <= 0) this.group.visible = false;
  }
}
