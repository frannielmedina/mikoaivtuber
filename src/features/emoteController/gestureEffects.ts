import * as THREE from "three";
import { VRM } from "@pixiv/three-vrm";
import { ExpressionController } from "./expressionController";
import * as C from "./emoteConstants";

type EyeShape = "heart" | "star";
type EyeSpot = { pos: THREE.Vector3; size: number }; // pos is local to the raw head bone
type Particle = { sprite: THREE.Sprite; vel: THREE.Vector3; age: number; life: number; size: number };

const textures = new Map<string, THREE.CanvasTexture>();
function texture(shape: EyeShape | "bang"): THREE.CanvasTexture {
  const cached = textures.get(shape);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d")!;
  g.lineWidth = 8;
  g.lineJoin = "round";
  g.strokeStyle = "#fff";
  g.fillStyle = shape === "star" ? "#ffd21f" : "#ff3d8b";
  g.beginPath();
  if (shape === "heart") {
    g.moveTo(64, 112);
    g.bezierCurveTo(-18, 58, 22, -6, 64, 36);
    g.bezierCurveTo(106, -6, 146, 58, 64, 112);
  } else if (shape === "star") {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 27 : 60;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(64 + r * Math.cos(a), 66 + r * Math.sin(a));
    }
  } else {
    g.rect(52, 10, 24, 72);
    g.rect(52, 94, 24, 24);
  }
  g.closePath();
  g.stroke();
  g.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textures.set(shape, tex);
  return tex;
}

function makeSprite(shape: EyeShape | "bang", overlay = false): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture(shape), transparent: true, depthWrite: false, depthTest: !overlay })
  );
  sprite.renderOrder = 999;
  return sprite;
}

// Only used if the model has no "iris" material. Higher = eyes further apart.
const FALLBACK_EYE_SPREAD = 2.8;

/** Facial/body gestures: wink, closeup, surprised, heart eyes, star eyes. */
export class GestureEffects {
  private group = new THREE.Group();
  private particles: Particle[] = [];
  private eyes: THREE.Sprite[] = [];
  private eyeShape?: EyeShape;
  private eyeSpots?: EyeSpot[];
  private closeT = -1;
  private surpriseT = -1;
  private faceT = 0;
  private faceMin = 0;
  private holding = false;
  private spawnIn = 0;
  private restore: (() => void)[] = [];
  private sign: number;

  constructor(private vrm: VRM, private camera: THREE.Object3D, private face: ExpressionController) {
    // VRM 0.x normalized bones face -Z, VRM 1.0 face +Z
    this.sign = (vrm.meta as any)?.metaVersion === "0" ? -1 : 1;
  }

  /** Start a gesture; face effects stay until release() (end of TTS). */
  public play(tag: string) {
    this.stopFace();
    if (tag === "wink") this.face.wink();
    else if (tag === "closeup") this.closeT = 0;
    else {
      this.holding = true;
      this.faceT = 0;
      this.faceMin = C.FACE_MIN_SEC;
      if (tag === "surprised") {
        this.surpriseT = 0;
        this.face.setFace(this.face.findExpression(/^surprised$/i) ?? "oh");
        const bang = makeSprite("bang");
        this.spawn(bang, this.headPosition().add(new THREE.Vector3(0.13, 0.2, 0)), new THREE.Vector3(0, 0.03, 0), 1.3, 0.11);
      } else if (tag === "heart_eyes" || tag === "star_eyes") {
        const shape: EyeShape = tag === "heart_eyes" ? "heart" : "star";
        // Use the model's own heart/star eyes if it has them, otherwise draw ours
        const own = this.face.findExpression(shape === "heart" ? /heart|love/i : /star|sparkl/i);
        this.face.setFace(own ?? "neutral");
        this.eyeShape = shape;
        if (!own) {
          this.eyes = [makeSprite(shape, true), makeSprite(shape, true)];
          this.group.add(...this.eyes);
        }
      }
    }
  }

  public release() {
    this.holding = false;
    this.face.releaseWink();
  }

  private stopFace() {
    this.group.remove(...this.eyes);
    this.eyes.forEach((e) => e.material.dispose());
    this.eyes = [];
    this.eyeShape = undefined;
    this.holding = false;
    this.face.setFace(null);
    this.face.releaseWink();
  }

  private headPosition(): THREE.Vector3 {
    const head = this.vrm.humanoid.getNormalizedBoneNode("head");
    return head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.35, 0);
  }

  private spawn(sprite: THREE.Sprite, pos: THREE.Vector3, vel: THREE.Vector3, life: number, size: number) {
    sprite.position.copy(pos);
    this.group.add(sprite);
    this.particles.push({ sprite, vel, age: 0, life, size });
  }

  /** Undo last frame's body offsets (call before the animation systems run). */
  public beforeUpdate() {
    this.restore.forEach((undo) => undo());
    this.restore = [];
  }

  private lean(bone: "spine" | "chest" | "neck", angle: number) {
    const node = this.vrm.humanoid.getNormalizedBoneNode(bone);
    if (!node) return;
    const saved = node.quaternion.clone();
    node.rotateX(angle * this.sign);
    this.restore.push(() => node.quaternion.copy(saved));
  }

  /** Apply body offsets + particles (call after animations and poses). */
  public afterUpdate(delta: number) {
    const scene = this.vrm.scene;
    if (!this.group.parent && scene.parent) scene.parent.add(this.group);

    const offset = new THREE.Vector3();
    if (this.closeT >= 0) {
      this.closeT += delta;
      const k =
        THREE.MathUtils.smoothstep(this.closeT, 0, 0.7) *
        (1 - THREE.MathUtils.smoothstep(this.closeT, C.CLOSEUP_SEC - 0.8, C.CLOSEUP_SEC));
      const toCamera = this.camera.getWorldPosition(new THREE.Vector3()).sub(this.headPosition());
      toCamera.y = 0;
      offset.addScaledVector(toCamera, C.CLOSEUP_AMOUNT * k);
      this.lean("spine", 0.1 * k);
      this.lean("chest", 0.08 * k);
      this.lean("neck", -0.16 * k); // keep the face towards the camera
      if (this.closeT >= C.CLOSEUP_SEC) this.closeT = -1;
    }
    if (this.surpriseT >= 0) {
      this.surpriseT += delta;
      const t = this.surpriseT;
      offset.y += Math.sin(Math.PI * Math.min(1, t / 0.35)) * 0.06; // little hop
      const back = Math.sin(Math.PI * Math.min(1, t / 0.9));
      this.lean("spine", -0.09 * back);
      this.lean("neck", -0.06 * back);
      if (t >= 0.9) this.surpriseT = -1;
    }
    if (offset.lengthSq() > 0) {
      const saved = scene.position.clone();
      scene.position.add(offset);
      this.restore.push(() => scene.position.copy(saved));
    }
    scene.updateMatrixWorld(true);

    if (this.holding || this.faceMin > 0) {
      this.faceT += delta;
      if (!this.holding && this.faceT >= this.faceMin) {
        this.faceMin = 0;
        this.stopFace();
      }
    }
    if (this.eyeShape) this.updateEyes(delta);
    this.updateParticles(delta);
  }

  /** Where the irises really are, measured from the iris mesh (eye bones sit too close to the nose). */
  private findEyeSpots(head: THREE.Object3D): EyeSpot[] {
    const boxes = [new THREE.Box3(), new THREE.Box3()];
    const v = new THREE.Vector3();
    this.vrm.scene.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const { index, groups, attributes } = mesh.geometry;
      const count = index ? index.count : attributes.position.count;
      const parts = Array.isArray(mesh.material) ? groups : [{ start: 0, count, materialIndex: 0 }];
      parts.forEach((part) => {
        if (!/iris/i.test(materials[part.materialIndex ?? 0]?.name ?? "")) return;
        const end = Math.min(part.start + part.count, count);
        for (let i = part.start; i < end; i++) {
          mesh.getVertexPosition(index ? index.getX(i) : i, v);
          head.worldToLocal(mesh.localToWorld(v));
          boxes[v.x > 0 ? 0 : 1].expandByPoint(v);
        }
      });
    });

    if (boxes.every((b) => !b.isEmpty())) {
      return boxes.map((b) => {
        const size = b.getSize(new THREE.Vector3());
        return { pos: b.getCenter(new THREE.Vector3()), size: Math.max(size.x, size.y) * 1.15 };
      });
    }

    // No material named "iris": widen the eye bone positions instead
    const eyes = (["leftEye", "rightEye"] as const).map((name) => this.vrm.humanoid.getRawBoneNode(name));
    const local = eyes.map((eye, i) =>
      eye
        ? head.worldToLocal(eye.getWorldPosition(new THREE.Vector3()))
        : new THREE.Vector3(i ? -0.013 : 0.013, 0.06, 0)
    );
    const middle = (local[0].x + local[1].x) / 2;
    return local.map((pos) => {
      pos.x = middle + (pos.x - middle) * FALLBACK_EYE_SPREAD;
      pos.y -= 0.005;
      pos.z += 0.02 * this.sign;
      return { pos, size: C.EYE_SIZE };
    });
  }

  private updateEyes(delta: number) {
    const head = this.vrm.humanoid.getNormalizedBoneNode("head");
    if (!head) return;
    const q = head.getWorldQuaternion(new THREE.Quaternion());
    const forward = new THREE.Vector3(0, 0, this.sign).applyQuaternion(q);
    const facing = forward.dot(this.camera.getWorldPosition(new THREE.Vector3()).sub(this.headPosition()).normalize()) > 0.3;
    const pulse = 1 + 0.12 * Math.sin(this.faceT * 9);
    const rawHead = this.vrm.humanoid.getRawBoneNode("head");
    if (rawHead && this.eyes.length) {
      const spots = (this.eyeSpots ??= this.findEyeSpots(rawHead));
      this.eyes.forEach((sprite, i) => {
        sprite.position
          .copy(rawHead.localToWorld(spots[i].pos.clone()))
          .addScaledVector(forward, C.EYE_FORWARD * 0.3);
        sprite.scale.setScalar(spots[i].size * pulse);
        sprite.visible = facing;
      });
    }

    this.spawnIn -= delta;
    if (this.spawnIn <= 0) {
      this.spawnIn = 0.18;
      const pos = this.headPosition().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.45, Math.random() * 0.15 - 0.03, 0.05)
      );
      const vel = new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.1 + Math.random() * 0.1, 0);
      this.spawn(makeSprite(this.eyeShape!), pos, vel, 1.6, 0.025 + Math.random() * 0.025);
    }
  }

  private updateParticles(delta: number) {
    this.particles = this.particles.filter((p) => {
      p.age += delta;
      if (p.age >= p.life) {
        this.group.remove(p.sprite);
        p.sprite.material.dispose();
        return false;
      }
      p.sprite.position.addScaledVector(p.vel, delta);
      p.sprite.scale.setScalar(p.size * Math.min(1, p.age / 0.2));
      p.sprite.material.opacity = Math.min(1, (p.life - p.age) / 0.4);
      return true;
    });
  }

  public dispose() {
    this.beforeUpdate();
    this.stopFace();
    this.particles.forEach((p) => p.sprite.material.dispose());
    this.particles = [];
    this.group.removeFromParent();
  }
}
