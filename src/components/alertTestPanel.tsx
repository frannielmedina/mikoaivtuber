import React, { useState } from "react";
import { TextButton } from "./textButton";
import { alertTests } from "@/features/alerts/alertTests";
import { getAlertAudioSettings, playAlertSound, setAlertAudioSettings } from "@/features/alerts/alertSound";

// Settings > Twitch: alert sound controls + test buttons for the stage effects.
export const AlertTestPanel = () => {
  const [audio, setAudio] = useState(getAlertAudioSettings());
  const update = (p: Partial<typeof audio>) => {
    const next = { ...audio, ...p };
    setAudio(next);
    setAlertAudioSettings(next);
  };

  return (
    <div className="my-40">
      <div className="my-16 typography-20 font-bold">Alert Sounds &amp; Effect Tests</div>
      <div className="p-16 bg-surface1 rounded-8">
        <div className="text-sm text-text-primary/70 mb-12">
          Every alert plays a sound when it appears. To use your own, drop mp3 files in{" "}
          <code className="bg-surface3 px-4 rounded-4">public/sounds/alerts/</code> named{" "}
          <code className="bg-surface3 px-4 rounded-4">follow.mp3</code>,{" "}
          <code className="bg-surface3 px-4 rounded-4">sub.mp3</code>,{" "}
          <code className="bg-surface3 px-4 rounded-4">gift_sub.mp3</code>,{" "}
          <code className="bg-surface3 px-4 rounded-4">bits.mp3</code>,{" "}
          <code className="bg-surface3 px-4 rounded-4">bits_large.mp3</code> or{" "}
          <code className="bg-surface3 px-4 rounded-4">raid.mp3</code>.
        </div>

        <label className="flex items-center gap-8 cursor-pointer mb-8">
          <input
            type="checkbox"
            checked={audio.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-16 h-16 accent-primary"
          />
          <span>Play alert sounds</span>
        </label>
        <div className="flex items-center gap-12 mb-16">
          <span className="text-sm w-[70px]">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={audio.volume}
            onChange={(e) => update({ volume: Number(e.target.value) })}
            onMouseUp={() => playAlertSound("test")}
            onTouchEnd={() => playAlertSound("test")}
            className="input-range flex-1"
          />
          <span className="text-sm w-[40px] text-right">{Math.round(audio.volume * 100)}%</span>
        </div>

        <div className="font-bold mb-4 text-sm">Alerts</div>
        <div className="flex flex-wrap gap-8 mb-12">
          <TextButton onClick={alertTests.bitsSmall}>Bits (50)</TextButton>
          <TextButton onClick={alertTests.bitsLarge}>Bits (500, large)</TextButton>
          <TextButton onClick={alertTests.bitsHuge}>Bits (5000)</TextButton>
          <TextButton onClick={alertTests.giftSub}>Gift Subs</TextButton>
          <TextButton onClick={alertTests.raid}>Raid (full sequence)</TextButton>
        </div>

        <div className="font-bold mb-4 text-sm">Cafe Mochi effects</div>
        <div className="flex flex-wrap gap-8 mb-12">
          <TextButton onClick={alertTests.confetti}>Confetti + 5 spins (60s)</TextButton>
          <TextButton onClick={alertTests.bitsRain}>Bits rain</TextButton>
          <TextButton onClick={alertTests.spin}>5 spins</TextButton>
        </div>

        <div className="font-bold mb-4 text-sm">Projector &amp; captions</div>
        <div className="flex flex-wrap gap-8">
          <TextButton onClick={alertTests.clip}>Play a clip (!so)</TextButton>
          <TextButton onClick={alertTests.welcomeCaption}>Welcome caption</TextButton>
          <TextButton onClick={alertTests.shoutoutCaption}>Shoutout caption</TextButton>
          <TextButton onClick={alertTests.clearBitsFeed}>Clear chat bits</TextButton>
        </div>
      </div>
    </div>
  );
};
