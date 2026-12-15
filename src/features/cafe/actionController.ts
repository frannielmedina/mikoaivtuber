import * as THREE from "three";
import { VRM } from "@pixiv/three-vrm";
import { bone, reachArm, sitLegs } from "./ik";
import { SeatedSkirt } from "./seatedSkirt";

// ─────────────────────────────────────────────────────────────────────────────
// BodyActions: the "doing things with real objects" layer — sitting on a chair,
// resting / reaching hands on a table, patting a cat, carrying a tray.
//
// It runs AFTER idle, walk and talk gestures, and BEFORE an explicit AI pose
// override. The CafeDirector tells it every frame what the body should be doing
// (world-space targets); this class only applies it, with smooth fade-in/out.
// ─────────────────────────────────────────────────────────────────────────────

export type ArmGoal = { target: THREE.Vector3; hint: THREE.Vector3 };

// Finger bones per hand, with how far each joint curls (radians at grip = 1).
// Fingers are curled in the bones' own frame (normalized humanoid, T-pose rest), so the hand
// closes around a mug / book / tray instead of staying flat open.
const FINGERS: { name: string; curl: number }[] = [
  { name: "IndexProximal", curl: 1.0 },
  { name: "IndexIntermediate", curl: 1.15 },
  { name: "IndexDistal", curl: 0.7 },
  { name: "MiddleProximal", curl: 1.1 },
  { name: "MiddleIntermediate", curl: 1.2 },
  { name: "MiddleDistal", curl: 0.7 },
  { name: "RingProximal", curl: 1.15 },
  { name: "RingIntermediate", curl: 1.2 },
  { name: "RingDistal", curl: 0.7 },
  { name: "LittleProximal", curl: 1.2 },
  { name: "LittleIntermediate", curl: 1.2 },
  { name: "LittleDistal", curl: 0.7 },
  // thumb: a gentler curl (names differ between VRM 0.x and 1.0 — missing ones are skipped)
  { name: "ThumbMetacarpal", curl: 0.25 },
  { name: "ThumbProximal", curl: 0.4 },
  { name: "ThumbIntermediate", curl: 0.4 },
  { name: "ThumbDistal", curl: 0.4 },
];

export class BodyActions {
  private _vrm: VRM;
  private _skirt: SeatedSkirt; // keeps the skirt spring-bones sane while the legs are folded for sitting
  private _bodyBlend = 1;
  private _sx: number; // VRM0 mirror sign — only used for the head nod, which is bone-local

  // set by the director
  sit = 0; // 0 standing … 1 seated (already eased by the director)
  sitForward = new THREE.Vector3(0, 0, 1);
  twist = 0; // radians the upper body turns (about the vertical axis) away from the hips
  headPitch = 0; // radians, + = look down
  lean = 0; // radians, forward bend of the spine
  leanRoll = 0; // radians, sideways lean of the spine
  private _goals: { left: ArmGoal | null; right: ArmGoal | null } = { left: null, right: null };
  private _w = { left: 0, right: 0 };

  // finger grip: 0 = relaxed open hand … 1 = closed around an object (goal set by the director, eased here)
  private _gripGoal = { left: 0, right: 0 };
  private _grip = { left: 0, right: 0 };
  private _fingerBones: Record<"left" | "right", { node: THREE.Object3D; rest: THREE.Quaternion; curl: number }[]> = { left: [], right: [] };
  private _fingersDirty = { left: false, right: false };

  private _e = new THREE.Euler();
  private _q = new THREE.Quaternion();

  constructor(vrm: VRM) {
    this._vrm = vrm;
    this._skirt = new SeatedSkirt(vrm);
    this._sx = String((vrm.meta as any)?.metaVersion) === "0" ? -1 : 1;
    for (const side of ["left", "right"] as const) {
      for (const f of FINGERS) {
        const node = bone(vrm, side + f.name);
        if (node) this._fingerBones[side].push({ node, rest: node.quaternion.clone(), curl: f.curl });
      }
    }
  }

  /** How tightly a hand grips (0 open … 1 closed). Eased; call every frame (0 = let go). */
  setGrip(side: "left" | "right", amount: number) {
    this._gripGoal[side] = Math.min(1, Math.max(0, amount));
  }

  /** Aim a hand at a world position (null = let go). Weight fades automatically. */
  setArm(side: "left" | "right", goal: ArmGoal | null) {
    this._goals[side] = goal;
  }

  get active() {
    return this.sit > 0.001 || this._w.left > 0.01 || this._w.right > 0.01;
  }

  update(delta: number, bodyBlend: number) {
    const vrm = this._vrm;
    const k = 1 - Math.exp(-7 * delta);
    for (const s of ["left", "right"] as const) {
      this._w[s] += ((this._goals[s] ? 1 : 0) - this._w[s]) * k;
    }
    const b = bodyBlend;
    this._bodyBlend = b;

    if (this.sit > 0.001) sitLegs(vrm, this.sitForward, this.sit * b);
    // Runs every frame (cheap no-op once standing) so the skirt settings fade back when she gets up.
    this._skirt.apply(this.sit * b, this.sitForward);

    // Upper body: turn toward the camera / lean toward something (parent-frame Y/Z rotations)
    if (Math.abs(this.twist) > 0.001 || Math.abs(this.leanRoll) > 0.001) {
      this.pre("spine", 0, this.twist * 0.4 * b, this.leanRoll * 0.5 * b);
      this.pre("chest", 0, this.twist * 0.4 * b, this.leanRoll * 0.5 * b);
      this.pre("head", 0, this.twist * 0.2 * b, 0);
    }
    if (Math.abs(this.lean) > 0.001) {
      this.pre("spine", this._sx * this.lean * 0.6 * b, 0, 0);
      this.pre("chest", this._sx * this.lean * 0.4 * b, 0, 0);
    }
    if (Math.abs(this.headPitch) > 0.001) this.pre("head", this._sx * this.headPitch * b, 0, 0);

    for (const s of ["left", "right"] as const) {
      const g = this._goals[s];
      const w = this._w[s] * b;
      if (w > 0.01 && g) reachArm(vrm, s, g.target, g.hint, w);
    }

    // Fingers last: curl them around whatever the hand is holding.
    const kg = 1 - Math.exp(-9 * delta);
    for (const s of ["left", "right"] as const) {
      this._grip[s] += (this._gripGoal[s] - this._grip[s]) * kg;
      const amt = this._grip[s] * b;
      const list = this._fingerBones[s];
      if (amt > 0.01) {
        // Z axis of the finger bone, mirrored for the right hand and for VRM 0.x
        const dir = (s === "left" ? -1 : 1) * this._sx;
        for (const f of list) {
          this._e.set(0, 0, dir * f.curl * amt, "XYZ");
          this._q.setFromEuler(this._e);
          f.node.quaternion.copy(f.rest).multiply(this._q);
        }
        this._fingersDirty[s] = true;
      } else if (this._fingersDirty[s]) {
        for (const f of list) f.node.quaternion.copy(f.rest); // hand fully open again: restore once
        this._fingersDirty[s] = false;
      }
    }
  }

  /**
   * Second half of the seated-skirt fix: must run after vrm.humanoid.update() and before vrm.update()
   * (the skirt roots hang off the RAW thigh bones, which only get posed in humanoid.update()).
   */
  applySkirtRoots() {
    this._skirt.follow(this.sit * this._bodyBlend);
  }

  private pre(name: string, x: number, y: number, z: number) {
    const n = bone(this._vrm, name);
    if (!n) return;
    this._e.set(x, y, z, "XYZ");
    this._q.setFromEuler(this._e);
    n.quaternion.premultiply(this._q);
  }
}
