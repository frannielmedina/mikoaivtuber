import { LipSyncAnalyzeResult } from "./lipSyncAnalyzeResult";

const TIME_DOMAIN_DATA_LENGTH = 2048;

export class LipSync {
  public readonly audio: AudioContext;
  public readonly analyser: AnalyserNode;
  public readonly timeDomainData: Float32Array;

  public constructor(audio: AudioContext) {
    this.audio = audio;
    this.analyser = audio.createAnalyser();
    this.timeDomainData = new Float32Array(TIME_DOMAIN_DATA_LENGTH);
  }

  private _level = 0;
  private _peak = 0.1;

  public update(delta: number): LipSyncAnalyzeResult {
    this.analyser.getFloatTimeDomainData(this.timeDomainData);

    // Loudness (RMS) of the newest ~20 ms
    let sum = 0;
    for (let i = TIME_DOMAIN_DATA_LENGTH / 2; i < TIME_DOMAIN_DATA_LENGTH; i++) {
      sum += this.timeDomainData[i] * this.timeDomainData[i];
    }
    const rms = Math.sqrt(sum / (TIME_DOMAIN_DATA_LENGTH / 2));

    // Auto-gain so quiet and loud TTS voices both use the full mouth range
    this._peak = Math.max(rms, this._peak * Math.exp(-delta / 2), 0.05);
    const floor = 0.01;
    const target = Math.pow(Math.max(0, (rms - floor) / (this._peak - floor)), 0.8);

    // Open quickly, close a bit slower; independent of frame rate
    const tau = target > this._level ? 0.045 : 0.09;
    this._level += (target - this._level) * (1 - Math.exp(-delta / tau));

    return { volume: this._level < 0.01 ? 0 : Math.min(1, this._level) };
  }

  public async playFromArrayBuffer(buffer: ArrayBuffer, onEnded?: () => void) {
    try {
      if (this.audio.state === "suspended") this.audio.resume().catch(() => {});
      const audioBuffer = await this.audio.decodeAudioData(buffer);
      const bufferSource = this.audio.createBufferSource();
      bufferSource.buffer = audioBuffer;
      bufferSource.connect(this.audio.destination);
      bufferSource.connect(this.analyser);
      bufferSource.start();
      if (onEnded) {
        bufferSource.addEventListener("ended", onEnded);
      }
    } catch (e) {
      // decodeAudioData rejects if the TTS backend ever returns something
      // that isn't valid audio (an error page, empty body, truncated
      // stream, etc). Without this catch, that rejection vanishes into an
      // unawaited promise and onEnded never fires — which permanently
      // hangs the whole chat pipeline waiting for a callback that will
      // never come. Always call onEnded so the app can recover.
      console.error("[LipSync] Failed to decode/play TTS audio:", e);
      onEnded?.();
    }
  }

  public async playFromURL(url: string, onEnded?: () => void) {
    const res = await fetch(url);
    const buffer = await res.arrayBuffer();
    await this.playFromArrayBuffer(buffer, onEnded);
  }
}
