import * as THREE from "three";
import { VRM, VRMSpringBoneCollider, VRMSpringBoneColliderShapeSphere } from "@pixiv/three-vrm";

// ─────────────────────────────────────────────────────────────────────────────
// Seated skirt physics fix.
//
// The bug: Miko's skirt spring bones are parented to the thigh bones, have
// gravityPower = 0, and only collide with a few thigh spheres that stop ~6 cm
// short of the knee. That is fine while standing, but when the legs are folded
// forward for sitting (ik.ts → sitLegs) the skirt roots swing with the thighs:
// the front chains get thrown UP (a flap standing 15–20 cm above the lap), the
// back chains swing forward UNDER the thighs, and the hem sinks into the knees.
//
// The fix (only while sitting, blended with the sit amount, restored on stand):
//   • extend the thigh colliders down to the knee so the hem can't sink in;
//   • give the skirt real gravity, softer stiffness and a little hit radius so
//     it drapes over the thighs instead of snapping back to the "standing" shape;
//   • steer gravity per chain: front → forward over the lap, back → behind her,
//     sides → straight down.
//   • (the big one) the skirt's FRONT/BACK root bones are children of the thigh
//     bones, so raising a thigh also carries the front of the skirt up around the
//     hip joint — it ends up at belly height and leaves the pelvis uncovered.
//     `follow()` keeps those roots at the waist (they follow the hips), lifts the
//     front a little so the cloth sits on top of the thighs, and lets the chains
//     point along the thighs. It must run AFTER humanoid.update() (see model.ts).
// Models without "skirt" spring bones (or without thigh colliders) are untouched.
// ─────────────────────────────────────────────────────────────────────────────

const SEATED = {
  stiffness: 0.12,
  gravityPower: 1.6,
  hitRadius: 0.012,
  dragForce: 0.15,
  frontDown: 0.3, // front gravity tilts this much downward (relative to "forward" = 1)
  backBack: 0.8, // back gravity pushes this much backward (relative to "down" = 1)
};

// Skirt root bones that hang off a thigh (metres at the reference thigh length of 0.353 m).
const ROOT = {
  frontLift: 0.14, // raise the front of the skirt so the cloth rests on top of the thigh
  backLift: 0.08,
  frontRot: 0, // 0 = chain follows the thigh (lies along the lap), 1 = follows the hips (hangs down)
  backRot: 0.2,
};
const REF_THIGH = 0.353;

type Kind = "front" | "back" | "side";

type Root = {
  node: THREE.Object3D;
  restPos: THREE.Vector3;
  restQ: THREE.Quaternion;
  hipsRel: THREE.Matrix4; // root's matrix relative to the hips at rest
  back: boolean;
};

const _mt = new THREE.Matrix4();
const _mh = new THREE.Matrix4();
const _pi = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _sc = new THREE.Vector3();

export class SeatedSkirt {
  private _joints: any[] = [];
  private _kind: Kind[] = [];
  private _base: { s: number; g: number; h: number; d: number; dir: THREE.Vector3 }[] = [];
  private _extras: { shape: VRMSpringBoneColliderShapeSphere; y: number }[] = [];
  private _dirty = false;
  private _rootsDirty = false;
  private _tmp = new THREE.Vector3();
  private _hips: THREE.Object3D | null = null;
  private _roots: Root[] = [];
  private _legScale = 1;

  constructor(vrm: VRM) {
    const mgr: any = (vrm as any).springBoneManager;
    if (!mgr?.joints) return;

    // Skirt root bones that are parented to a thigh (rest pose is captured now, at load time).
    const hips = vrm.humanoid?.getRawBoneNode("hips") ?? null;
    if (hips) {
      this._hips = hips;
      vrm.scene.updateMatrixWorld(true);
      const hipsInv = hips.matrixWorld.clone().invert();
      hips.traverse((n) => {
        if (!/skirt/i.test(n.name) || !n.parent || !/upperleg/i.test(n.parent.name)) return;
        this._roots.push({
          node: n,
          restPos: n.position.clone(),
          restQ: n.quaternion.clone(),
          hipsRel: new THREE.Matrix4().multiplyMatrices(hipsInv, n.matrixWorld),
          back: /back/i.test(n.name),
        });
      });
      const lower = vrm.humanoid?.getRawBoneNode("leftLowerLeg");
      if (lower) this._legScale = lower.position.length() / REF_THIGH || 1;
    }

    mgr.joints.forEach((j: any) => {
      const name: string = j.bone?.name ?? "";
      if (!/skirt/i.test(name)) return;
      this._joints.push(j);
      this._kind.push(/front/i.test(name) ? "front" : /back/i.test(name) ? "back" : "side");
      this._base.push({
        s: j.settings.stiffness,
        g: j.settings.gravityPower,
        h: j.settings.hitRadius,
        d: j.settings.dragForce,
        dir: j.settings.gravityDir.clone(),
      });
    });

    // Extend each thigh collider group down toward the knee (scaled to the model's own thigh length).
    const seen = new Set<any>();
    for (const j of this._joints) {
      for (const grp of j.colliderGroups ?? []) {
        if (seen.has(grp)) continue;
        seen.add(grp);
        const ref: THREE.Object3D | undefined = grp.colliders.find(
          (c: THREE.Object3D) => c.parent && /upperleg/i.test(c.parent.name)
        );
        const leg = ref?.parent;
        if (!leg) continue;
        const lower = leg.children.find((c) => /lowerleg/i.test(c.name));
        const L = lower ? lower.position.length() : 0.35;
        for (const k of [0.77, 0.94]) {
          const shape = new VRMSpringBoneColliderShapeSphere({
            offset: new THREE.Vector3(0, -L * k, 0),
            radius: L * 0.2,
          });
          const col = new VRMSpringBoneCollider(shape);
          leg.add(col);
          grp.colliders.push(col);
          this._extras.push({ shape, y: -L * k });
        }
      }
    }
    this.apply(0, new THREE.Vector3(0, 0, 1));
  }

  /**
   * Keep the front/back skirt roots at the waist while seated (instead of riding up with the thighs).
   * Call AFTER `vrm.humanoid.update()` (so the raw thigh bones are posed) and BEFORE `vrm.update()`.
   */
  follow(sit: number) {
    if (!this._roots.length || !this._hips) return;
    if (sit <= 0.001 && !this._rootsDirty) return;
    this._rootsDirty = sit > 0.001;
    const s = Math.min(1, Math.max(0, sit));
    const hips = this._hips;

    for (const r of this._roots) {
      const n = r.node;
      n.position.copy(r.restPos);
      n.quaternion.copy(r.restQ);
      if (s <= 0.001) {
        n.updateMatrixWorld(true);
        continue;
      }
      // pose as if it followed the thigh (default), and as if it followed the hips
      n.parent!.updateWorldMatrix(true, false);
      n.updateMatrixWorld(true);
      _mt.copy(n.matrixWorld).decompose(_p1, _q1, _sc);
      hips.updateWorldMatrix(true, false);
      _mh.multiplyMatrices(hips.matrixWorld, r.hipsRel).decompose(_p2, _q2, _sc);

      _p1.lerp(_p2, s); // waist position stays on the hips
      _q1.slerp(_q2, (r.back ? ROOT.backRot : ROOT.frontRot) * s);
      _p1.y += (r.back ? ROOT.backLift : ROOT.frontLift) * this._legScale * s;

      _l.compose(_p1, _q1, _sc);
      _pi.copy(n.parent!.matrixWorld).invert();
      _l.premultiply(_pi).decompose(n.position, n.quaternion, _sc);
      n.updateMatrixWorld(true);
    }
  }

  /** sit: 0 standing … 1 seated. forward: world direction her thighs point (y ignored). */
  apply(sit: number, forward: THREE.Vector3) {
    if (!this._joints.length) return;
    if (sit <= 0.001 && !this._dirty) return; // fully standing and already restored
    this._dirty = sit > 0.001;

    const s = Math.min(1, Math.max(0, sit));
    const fx = forward.x, fz = forward.z;
    const n = Math.hypot(fx, fz) || 1;
    const ux = fx / n, uz = fz / n;
    const t = this._tmp;

    for (let i = 0; i < this._joints.length; i++) {
      const j = this._joints[i];
      const b = this._base[i];
      j.settings.stiffness = b.s + (SEATED.stiffness - b.s) * s;
      j.settings.gravityPower = b.g + (SEATED.gravityPower - b.g) * s;
      j.settings.hitRadius = b.h + (SEATED.hitRadius - b.h) * s;
      j.settings.dragForce = b.d + (SEATED.dragForce - b.d) * s;

      const kind = this._kind[i];
      if (kind === "front") t.set(ux, -SEATED.frontDown, uz);
      else if (kind === "back") t.set(-ux * SEATED.backBack, -1, -uz * SEATED.backBack);
      else t.copy(b.dir);
      t.normalize();
      j.settings.gravityDir.copy(b.dir).lerp(t, s).normalize();
    }

    // knee-side colliders only exist while sitting (so standing physics is exactly as before)
    for (const e of this._extras) e.shape.offset.y = s > 0.02 ? e.y : 50;
  }
}
