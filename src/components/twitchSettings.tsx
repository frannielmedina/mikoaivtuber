import React, { useCallback, useState } from "react";
import { TwitchConfig } from "@/features/twitch/twitchClient";
import { Link } from "./link";
import { startTwitchLogin, twitchRedirectUri } from "@/features/twitch/twitchAuth";
import { openStreamerWindow } from "@/features/streamer/streamerLink";

type Props = {
  config: TwitchConfig;
  isConnected: boolean;
  onChangeConfig: (config: TwitchConfig) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  /** Hide the "Streamer Mode" launcher (it makes no sense inside the streamer window itself). */
  hideStreamerMode?: boolean;
};

export const TwitchSettings = ({
  config,
  isConnected,
  onChangeConfig,
  onConnect,
  onDisconnect,
  hideStreamerMode = false,
}: Props) => {
  const [showLogin, setShowLogin] = useState(false);
  const update = useCallback(
    (partial: Partial<TwitchConfig>) => {
      onChangeConfig({ ...config, ...partial });
    },
    [config, onChangeConfig]
  );

  return (
    <>
    {!hideStreamerMode && (
      <div className="my-40">
        <div className="my-16 typography-20 font-bold">🎬 Streamer Mode</div>
        <div className="p-16 bg-surface1 rounded-8">
          <div className="text-sm text-text-primary/70 mb-12">
            Opens a clean stage in a new tab — the model looks exactly like it does here (including
            game / screen-share mode) — with its own Settings button that pops out a control window
            (chat, TTS, LLM, captions, background, vision, 3D, and RTMP broadcasting). Twitch and
            Discord connections move to the streamer tab, and this tab goes on standby so the AI
            doesn&apos;t answer twice.
          </div>
          <button
            onClick={() => openStreamerWindow()}
            className="px-24 py-8 bg-[#9146FF] hover:bg-[#a970ff] text-white font-bold rounded-oval"
          >
            Open Streamer Window
          </button>
          <button
            onClick={() => openStreamerWindow(true)}
            className="ml-8 px-24 py-8 border-2 border-[#9146FF] text-[#9146FF] hover:bg-[#9146FF]/10 font-bold rounded-oval"
            title="Opens as a separate window the page can resize (needed for the 'resize window' buttons)"
          >
            Open as window
          </button>
        </div>
      </div>
    )}
    <div className="my-40">
      <div className="my-16 typography-20 font-bold flex items-center gap-8">
        <span>Twitch Integration</span>
        <span
          className={`inline-block w-10 h-10 rounded-full ${
            isConnected ? "bg-green-500" : "bg-surface3"
          }`}
        />
        <span className="text-sm font-normal text-text-primary/60">
          {isConnected ? "Connected" : "Disconnected"}
        </span>
      </div>

      <div className="p-16 bg-surface1 rounded-8">
        {/* Channel */}
        <div className="mb-12">
          <div className="font-bold mb-4">Channel Name</div>
          <input
            className="text-ellipsis px-16 py-8 w-full bg-surface3 hover:bg-surface3-hover rounded-8"
            type="text"
            placeholder="yourchannel"
            value={config.channel}
            onChange={(e) => update({ channel: e.target.value })}
          />
        </div>

        {/* Twitch login (optional: chat is readable without it) */}
        <div className="mb-12">
          <div className="font-bold mb-4">Twitch Account</div>
          {hideStreamerMode ? (
            <div className="text-sm text-text-primary/70">
              {config.oauthToken ? "Logged in." : "Log in from the main tab's Settings."}
            </div>
          ) : config.oauthToken ? (
            <button onClick={() => update({ oauthToken: "" })} className="px-24 py-8 bg-surface3 font-bold rounded-oval">
              Log out of Twitch
            </button>
          ) : (
            <button
              onClick={() => setShowLogin(true)}
              className="px-24 py-8 bg-[#9146FF] hover:bg-[#a970ff] text-white font-bold rounded-oval"
            >
              Login on Twitch
            </button>
          )}
        </div>

        {showLogin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-16">
            <div className="w-full max-w-[480px] max-h-full overflow-y-auto bg-surface1 rounded-16 p-24">
              <div className="typography-20 font-bold mb-12">Login on Twitch</div>
              <ol className="text-sm pl-20 list-decimal space-y-4 mb-12">
                <li>
                  Open <Link url="https://dev.twitch.tv/console/apps" label="dev.twitch.tv/console/apps" /> and register
                  an app (or edit yours). Client type: Public.
                </li>
                <li>
                  Add this exact OAuth Redirect URL:{" "}
                  <code className="bg-surface3 px-4 rounded-4 break-all">{twitchRedirectUri()}</code>
                </li>
                <li>Paste the app&apos;s Client ID below, press Submit, then Authorize on Twitch.</li>
              </ol>
              <input
                className="px-16 py-8 w-full bg-surface3 rounded-8 mb-12"
                placeholder="Client ID"
                value={config.clientId || ""}
                onChange={(e) => update({ clientId: e.target.value.trim() })}
              />
              <div className="flex gap-8">
                <button
                  disabled={!config.clientId}
                  onClick={() => startTwitchLogin(config.clientId!)}
                  className="px-24 py-8 bg-[#9146FF] text-white font-bold rounded-oval disabled:opacity-40"
                >
                  Submit
                </button>
                <button onClick={() => setShowLogin(false)} className="px-24 py-8 font-bold">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Options */}
        <div className="mb-16 flex flex-col gap-8">
          <label className="flex items-center gap-8 cursor-pointer">
            <input
              type="checkbox"
              checked={config.readChat}
              onChange={(e) => update({ readChat: e.target.checked })}
              className="w-16 h-16 accent-primary"
            />
            <span>Show chat messages in overlay</span>
          </label>
          <label className="flex items-center gap-8 cursor-pointer">
            <input
              type="checkbox"
              checked={config.respondToChat}
              onChange={(e) => update({ respondToChat: e.target.checked })}
              className="w-16 h-16 accent-primary"
            />
            <span>AI responds to chat messages</span>
          </label>
        </div>

        {/* Connect / Disconnect */}
        <div className="flex gap-8">
          {!isConnected ? (
            <button
              onClick={onConnect}
              disabled={!config.channel}
              className="px-24 py-8 bg-[#9146FF] hover:bg-[#a970ff] text-white font-bold rounded-oval disabled:opacity-40"
            >
              Connect to Twitch
            </button>
          ) : (
            <button
              onClick={onDisconnect}
              className="px-24 py-8 bg-secondary hover:bg-secondary-hover text-white font-bold rounded-oval"
            >
              Disconnect
            </button>
          )}
        </div>
      </div>
    </div>
    </>
  );
};
