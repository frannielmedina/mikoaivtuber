import * as THREE from "three";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { VRMAnimation } from "../../lib/VRMAnimation/VRMAnimation";
import { VRMLookAtSmootherLoaderPlugin } from "@/lib/VRMLookAtSmootherLoaderPlugin/VRMLookAtSmootherLoaderPlugin";
import { LipSync } from "../lipSync/lipSync";
import { ExpressionController as EmoteController } from "../emoteController/expressionController";
import { Screenplay } from "../messages/messages";
import {
  playPose,
  cancelPose,
  applyPoseOverride,
  registerPoseMixerCallbacks,
} from "../emoteController/poseController";
import { isVrmaTag, loadVrmaForTag } from "../emoteController/vrmaController";
import { GestureEffects } from "../emoteController/gestureEffects";
import { isExpressionGestureTag } from "../emoteController/emoteConstants";
import { IdleController } from "../emoteController/idleController";
import { WalkController } from "../cafe/walkController";
import { TalkGestureController } from "../cafe/talkGestures";
import { BodyActions } from "../cafe/actionController";

// Crossfade time (seconds) between the idle loop and a VRMA animation.
const VRMA_FADE_SEC = 0.4;

export class Model {
  public vrm?: VRM | null;
  public mixer?: THREE.AnimationMixer;
  public emoteController?: EmoteController;
  /** Procedural walk cycle (driven by the CafeDirector). */
  public walk?: WalkController;
  /** Automatic hand/head gestures while speaking. */
  public talk?: TalkGestureController;
  /** Sitting, reaching, patting, carrying — hands/legs placed on real objects (IK). */
  public actions?: BodyActions;
  /** World height of the hips when standing, with the scene at y = 0. */
  public hipsHeight = 0.8;
  /** vrm.scene.rotation.y right after loading (π for VRM 0.x models). */
  public baseYaw = 0;
  /** While true (seated / patting the cat / carrying coffee) full-body poses are deferred; only face + hands run. */
  public bodyLocked = false;
  private _deferredPose?: string;
  private _speaking = false;
  private _gestures?: GestureEffects;
  private _volume = 0;

  private _lookAtTargetParent: THREE.Object3D;
  private _lipSync?: LipSync;

  // ── VRMA playback state ──
  private _idle?: IdleController;
  private _vrmaActions = new Map<string, THREE.AnimationAction>();
  private _currentVrma?: THREE.AnimationAction;
  private _currentVrmaTag?: string;

  constructor(lookAtTargetParent: THREE.Object3D) {
    this._lookAtTargetParent = lookAtTargetParent;
    this._lipSync = new LipSync(new AudioContext());
  }

  public async loadVRM(url: string): Promise<void> {
    const loader = new GLTFLoader();
    loader.register(
      (parser) =>
        new VRMLoaderPlugin(parser, {
          lookAtPlugin: new VRMLookAtSmootherLoaderPlugin(parser),
        })
    );
    const gltf = await loader.loadAsync(url);
    const vrm = (this.vrm = gltf.userData.vrm);
    vrm.scene.name = "VRMRoot";
    VRMUtils.rotateVRM0(vrm);
    this.mixer = new THREE.AnimationMixer(vrm.scene);
    this._vrmaActions.clear();
    this._currentVrma = undefined;
    this._currentVrmaTag = undefined;
    // Procedural idle (breathing, sway, arms-down pose) — replaces idle_loop.vrma
    this._idle = new IdleController(vrm);
    this.walk = new WalkController(vrm);
    this.talk = new TalkGestureController(vrm);
    this.actions = new BodyActions(vrm);
    this.baseYaw = vrm.scene.rotation.y;
    {
      const hips = vrm.humanoid?.getNormalizedBoneNode("hips");
      if (hips) {
        vrm.scene.updateMatrixWorld(true);
        this.hipsHeight = hips.getWorldPosition(new THREE.Vector3()).y - vrm.scene.position.y;
      }
    }
    this.emoteController = new EmoteController(vrm, this._lookAtTargetParent);
    this._gestures = new GestureEffects(vrm, this._lookAtTargetParent, this.emoteController);

    // No-op — pose system no longer pauses the mixer
    registerPoseMixerCallbacks(() => {}, () => {});
  }

  public unLoadVrm() {
    if (this.vrm) {
      this._gestures?.dispose();
      this._gestures = undefined;
      cancelPose(this.vrm);
      this.mixer?.stopAllAction();
      this._idle = undefined;
      this.walk = undefined;
      this.talk = undefined;
      this.actions = undefined;
      this._speaking = false;
      this.bodyLocked = false;
      this._deferredPose = undefined;
      this._vrmaActions.clear();
      this._currentVrma = undefined;
      this._currentVrmaTag = undefined;
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
  }

  public async loadAnimation(vrmAnimation: VRMAnimation): Promise<void> {
    const { vrm, mixer } = this;
    if (vrm == null || mixer == null) throw new Error("Load VRM first");
    const clip = vrmAnimation.createAnimationClip(vrm);
    const action = mixer.clipAction(clip);
    action.play();
  }

  /**
   * Play a one-shot .vrma animation (e.g. "wave", "spin") on top of the idle
   * loop: crossfade idle → animation, and crossfade back when it ends.
   * Safe to call repeatedly; calling it with the same tag restarts it.
   */
  public async playVrma(tag: string): Promise<void> {
    const { vrm, mixer } = this;
    if (!vrm || !mixer || !isVrmaTag(tag)) return;

    let action = this._vrmaActions.get(tag);
    if (!action) {
      const vrmAnimation = await loadVrmaForTag(tag);
      // The VRM may have been swapped/unloaded while the file was loading
      if (!vrmAnimation || this.vrm !== vrm || this.mixer !== mixer) return;
      action = this._vrmaActions.get(tag); // another call may have created it meanwhile
      if (!action) {
        const clip = vrmAnimation.createAnimationClip(vrm);
        action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        this._vrmaActions.set(tag, action);
      }
    }

    const previous = this._currentVrma;
    action.reset();
    action.play();

    if (previous === action) {
      // Same animation again: restart it
      action.fadeIn(VRMA_FADE_SEC);
    } else if (previous && previous.isRunning()) {
      // Another VRMA is playing: crossfade straight into the new one
      action.crossFadeFrom(previous, VRMA_FADE_SEC, false);
    } else {
      // Coming from the procedural idle: fade the VRMA in (the idle is
      // faded out in update() through _vrmaWeight()).
      action.fadeIn(VRMA_FADE_SEC);
    }

    this._currentVrma = action;
    this._currentVrmaTag = tag;
  }

  /**
   * Play a one-shot VRMA `times` times in a row (e.g. 5 spins for a sub). Resolves when the last
   * run has finished. `shouldStop` lets a caller cancel the remaining runs.
   */
  public async playVrmaRepeat(tag: string, times: number, shouldStop?: () => boolean): Promise<void> {
    for (let i = 0; i < times; i++) {
      if (shouldStop?.() || !this.vrm || !this.mixer) return;
      await this.playVrma(tag);
      const action = this._vrmaActions.get(tag);
      const seconds = action ? action.getClip().duration : 3;
      await new Promise((r) => setTimeout(r, Math.max(400, (seconds - 0.15) * 1000)));
    }
  }

  /** Fade the current VRMA animation (if any) back into the idle loop. */
  public stopVrma(): void {
    const current = this._currentVrma;
    if (!current) return;

    this._currentVrma = undefined;
    this._currentVrmaTag = undefined;

    // The procedural idle fades back in on its own as this weight drops to 0.
    current.fadeOut(VRMA_FADE_SEC);
  }

  /** 0..1: how much any .vrma animation currently controls the body. */
  private _vrmaWeight(): number {
    let w = 0;
    this._vrmaActions.forEach((a) => {
      if (a.enabled) w += a.getEffectiveWeight();
    });
    return Math.min(1, w);
  }

  /** True while TTS audio is playing for this character. */
  public get isSpeaking(): boolean {
    return this._speaking;
  }

  /** 0..1: how much a .vrma animation currently controls the body. */
  public get vrmaWeight(): number {
    return this._vrmaWeight();
  }

  /** Play the body pose that was held back while she was seated (called as she stands up). */
  public flushDeferredPose(): void {
    const pose = this._deferredPose;
    this._deferredPose = undefined;
    if (!pose || !this.vrm) return;
    if (isVrmaTag(pose)) {
      cancelPose(this.vrm);
      this.playVrma(pose).catch((err) => console.warn("[vrma] playback failed", err));
    } else {
      this.stopVrma();
      playPose(this.vrm, pose);
    }
  }

  public async speak(buffer: ArrayBuffer, screenplay: Screenplay) {
    this.emoteController?.playEmotion(screenplay.expression);

    if (screenplay.pose && this.vrm) {
      if (isExpressionGestureTag(screenplay.pose)) {
        // Facial gesture ([wink], [closeup]...) — layered on the face, body keeps doing
        // whatever it's doing (idle / VRMA / pose).
        this._gestures?.play(screenplay.pose);
      } else if (this.bodyLocked) {
        // She is sitting at a table / patting the cat: no body poses now. Remember the last one
        // and play it when she stands up (see flushDeferredPose).
        this._deferredPose = screenplay.pose;
      } else if (isVrmaTag(screenplay.pose)) {
        // Full-body .vrma animation (runs through the mixer).
        // Not awaited so speech never waits for the file to load.
        cancelPose(this.vrm);
        this.playVrma(screenplay.pose).catch((err) =>
          console.warn("[vrma] playback failed", err)
        );
      } else {
        // Static / 2-frame JSON pose (bone override).
        this.stopVrma();
        playPose(this.vrm, screenplay.pose);
      }
    }

    await new Promise((resolve) => {
      this._speaking = true;
      this._lipSync?.playFromArrayBuffer(buffer, () => {
        this._speaking = false;
        this._gestures?.release();
        this.emoteController?.playEmotion("neutral");
        resolve(true);
      });
    });
  }

  public update(delta: number): void {
    this._gestures?.beforeUpdate();

    // 1. Lip sync volume sampling
    if (this._lipSync) {
      const { volume } = this._lipSync.update(delta);
      this._volume = volume;
      this.emoteController?.lipSync("aa", volume);
    }

    // 2. Expression controller: blink, lip sync weights, look-at
    //    This runs independently of the mixer — always works.
    this.emoteController?.update(delta);

    // 3. Idle animation mixer — ALWAYS runs (never paused).
    //    Only drives .vrma one-shot animations now (the idle is procedural).
    this.mixer?.update(delta);

    // 3a. Procedural idle (breathing, head sway, arms-down rest pose).
    //     Fades out while a .vrma animation plays, back in afterwards.
    if (this._idle) {
      this._idle.update(
        delta,
        this.emoteController?.currentEmotion ?? "neutral",
        1 - this._vrmaWeight()
      );
    }

    // 3a'. Cafe layers on top of the idle: walk cycle + talking gestures.
    //      Both fade out while a .vrma plays, and an explicit pose (step 4) overrides them.
    {
      const bodyBlend = 1 - this._vrmaWeight();
      this.walk?.update(delta, bodyBlend);
      this.talk?.update(delta, bodyBlend, this._speaking, this._volume);
      this.actions?.update(delta, bodyBlend);
    }

    // 3b. When a VRMA animation is about to end, start fading back to idle
    //     (instead of freezing on its last frame).
    if (
      this._currentVrma &&
      this._currentVrma.time >=
        this._currentVrma.getClip().duration - VRMA_FADE_SEC
    ) {
      this.stopVrma();
    }

    // 4. Pose override — applied AFTER the mixer so the idle animation
    //    can't overwrite our pose bone rotations this frame.
    //    Only non-head/neck/eye bones are overridden, so blink and
    //    look-at continue working perfectly throughout.
    if (this.vrm) {
      applyPoseOverride(this.vrm);
      // Seated skirt: pose the raw bones now, then keep the skirt roots at the waist
      // (they hang off the thigh bones). vrm.update() below repeats humanoid.update() harmlessly.
      if (this.actions?.active) {
        this.vrm.humanoid?.update();
      }
      this.actions?.applySkirtRoots();
    }

    this._gestures?.afterUpdate(delta);

    // 5. VRM final update: spring bones, look-at applier, etc.
    this.vrm?.update(delta);
  }
}
