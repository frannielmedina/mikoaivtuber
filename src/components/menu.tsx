import { IconButton } from "./iconButton";
import { Message } from "@/features/messages/messages";
import { ChatLogDialog } from "./chatLogDialog";
import React, { useCallback, useContext, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StageSizeId } from "@/features/stage/stageConfig";
import { Settings, SettingsContent } from "./settings";
import { PopoutPortal, openControlWindow, SETTINGS_WINDOW_NAME } from "./popoutPortal";
import { CafeConfig } from "@/features/cafe/cafeConfig";
import { GamesConfig } from "@/features/games/gamesConfig";
import { ProjectorConfig } from "@/features/projector/projectorConfig";
import { CharactersApi } from "@/features/characters/useCharacters";
import { ThemeId } from "@/features/theme/theme";
import { ViewerContext } from "@/features/vrmViewer/viewerContext";
import { AssistantText } from "./assistantText";
import { TTSConfig } from "@/features/tts/ttsConfig";
import { TwitchConfig } from "@/features/twitch/twitchClient";
import { ScreenShareConfig } from "@/features/screenShare/screenShare";
import { AIProviderConfig } from "@/features/chat/aiProviders";
import { BackgroundConfig } from "@/features/background/backgroundConfig";
import { KoeiroParam } from "@/features/constants/koeiroParam";
import { SettingsSnapshot } from "@/features/settings/settingsPorter";
import { CaptionStyle } from "./captionSettings";
import { MinecraftConfig, MinecraftStatus } from "@/features/minecraft/minecraftConfig";
import { VisionConfig } from "@/features/vision/visionConfig";
import { VisionStatus } from "@/features/vision/useVision";
import { DiscordConfig } from "@/features/discord/discordConfig";
import { AdBreakConfig } from "@/features/adBreak/adBreakConfig";
import { AutonomousConfig } from "@/features/autonomous/autonomousConfig";
import { GraphicsConfig } from "@/features/graphics/graphicsConfig";

type Props = {
  aiConfig: AIProviderConfig;
  characters: CharactersApi;
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  chatLog: Message[];
  ttsConfig: TTSConfig;
  koeiroParam: KoeiroParam;
  assistantMessage: string;
  /** Spoken-language line shown under the English caption (bilingual captions). */
  assistantSecondaryMessage?: string;
  twitchConfig: TwitchConfig;
  twitchConnected: boolean;
  respondingTo?: string | null;
  screenShareConfig: ScreenShareConfig;
  backgroundConfig: BackgroundConfig;
  captionStyle: CaptionStyle;
  visionConfig: VisionConfig;
  visionStatus: VisionStatus;
  visionLastDescription: string;
  visionLastCaptureTime: Date | null;
  visionSecondsUntilNext: number;
  visionError: string | null;
  discordConfig: DiscordConfig;
  discordConnected: boolean;
  discordConnectionError: string | null;
  minecraftConfig: MinecraftConfig;
  minecraftStatus: MinecraftStatus;
  adBreakConfig: AdBreakConfig;
  onChangeAdBreakConfig: (config: AdBreakConfig) => void;
  onTestAdBreak: () => void;
  autonomousConfig: AutonomousConfig;
  onChangeAutonomousConfig: (config: AutonomousConfig) => void;
  autonomousActive: boolean;
  eventSubStatus: "idle" | "connecting" | "connected" | "error" | "disconnected";
  eventSubError: string | null;
  onTestFollow: () => void;
  onTestRaid: () => void;
  onTestSub: () => void;
  onTestResub: () => void;
  onTestStreak: () => void;
  onTestBits: () => void;
  uiVisible: boolean;
  onChangeAiConfig: (config: AIProviderConfig) => void;
  onChangeChatLog: (index: number, text: string) => void;
  onChangeTTSConfig: (config: TTSConfig) => void;
  onChangeKoeiroParam: (x: number, y: number) => void;
  handleClickResetChatLog: () => void;
  fallbackMessage: string;
  onChangeFallbackMessage: (message: string) => void;
  onClickResetFallbackMessage: () => void;
  onChangeTwitchConfig: (config: TwitchConfig) => void;
  onTwitchConnect: () => void;
  onTwitchDisconnect: () => void;
  onChangeScreenShareConfig: (config: ScreenShareConfig) => void;
  onScreenShareStart: (devices?: MediaDevices) => void;
  onScreenShareStop: () => void;
  onChangeBackgroundConfig: (config: BackgroundConfig) => void;
  onChangeCaptionStyle: (style: CaptionStyle) => void;
  onChangeVisionConfig: (config: VisionConfig) => void;
  onVisionCaptureNow: () => void;
  onChangeDiscordConfig: (config: DiscordConfig) => void;
  onDiscordConnect: () => void;
  onDiscordDisconnect: () => void;
  onChangeMinecraftConfig: (config: MinecraftConfig) => void;
  onMinecraftConnect: () => void;
  onMinecraftDisconnect: () => void;
  onLoadSettings: (snapshot: SettingsSnapshot) => void;
  onSaveSettings: () => void;
  graphicsConfig: GraphicsConfig;
  onChangeGraphicsConfig: (config: GraphicsConfig) => void;
  /** Streamer mode: the Settings button opens the pop-out control window instead of the modal. */
  onOpenSettings?: () => void;
  cafeConfig: CafeConfig;
  onChangeCafeConfig: (config: CafeConfig) => void;
  gamesConfig: GamesConfig;
  onChangeGamesConfig: (config: GamesConfig) => void;
  projectorConfig: ProjectorConfig;
  onChangeProjectorConfig: (config: ProjectorConfig) => void;
  stageSize: StageSizeId;
  onChangeStageSize: (size: StageSizeId) => void;
  /** Pre-built Aika collab panel (state lives in index.tsx). */
  aikaCollabPanel?: React.ReactNode;
};

export const Menu = ({
  aiConfig,
  characters,
  theme,
  onChangeTheme,
  chatLog,
  ttsConfig,
  koeiroParam,
  assistantMessage,
  assistantSecondaryMessage = "",
  twitchConfig,
  twitchConnected,
  respondingTo,
  screenShareConfig,
  backgroundConfig,
  captionStyle,
  visionConfig,
  visionStatus,
  visionLastDescription,
  visionLastCaptureTime,
  visionSecondsUntilNext,
  visionError,
  discordConfig,
  discordConnected,
  discordConnectionError,
  minecraftConfig,
  minecraftStatus,
  adBreakConfig,
  onChangeAdBreakConfig,
  onTestAdBreak,
  autonomousConfig,
  onChangeAutonomousConfig,
  autonomousActive,
  eventSubStatus,
  eventSubError,
  onTestFollow,
  onTestRaid,
  onTestSub,
  onTestResub,
  onTestStreak,
  onTestBits,
  uiVisible,
  onChangeAiConfig,
  onChangeChatLog,
  onChangeTTSConfig,
  onChangeKoeiroParam,
  handleClickResetChatLog,
  fallbackMessage,
  onChangeFallbackMessage,
  onClickResetFallbackMessage,
  onChangeTwitchConfig,
  onTwitchConnect,
  onTwitchDisconnect,
  onChangeScreenShareConfig,
  onScreenShareStart,
  cafeConfig,
  onChangeCafeConfig,
  gamesConfig,
  onChangeGamesConfig,
  projectorConfig,
  onChangeProjectorConfig,
  onScreenShareStop,
  onChangeBackgroundConfig,
  onChangeCaptionStyle,
  onChangeVisionConfig,
  onVisionCaptureNow,
  onChangeDiscordConfig,
  onDiscordConnect,
  onChangeMinecraftConfig,
  onMinecraftConnect,
  onMinecraftDisconnect,
  onDiscordDisconnect,
  onLoadSettings,
  onSaveSettings,
  graphicsConfig,
  onChangeGraphicsConfig,
  onOpenSettings,
  stageSize,
  onChangeStageSize,
  aikaCollabPanel,
}: Props) => {
  const [showSettings, setShowSettings] = useState(false);
  const [showChatLog, setShowChatLog] = useState(false);
  const { viewer } = useContext(ViewerContext);

  // Settings open in their own browser window (so they never cover the stage / the
  // OBS capture). If the popup is blocked, or on phones, the in-page modal is used instead.
  const [settingsWin, setSettingsWin] = useState<Window | null>(null);

  const closeSettings = useCallback(() => {
    setShowSettings(false);
    setSettingsWin((w) => {
      try { w?.close(); } catch { /* ignore */ }
      return null;
    });
  }, []);

  const handleSaveAndClose = useCallback(() => {
    onSaveSettings();
    closeSettings();
  }, [onSaveSettings, closeSettings]);

  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;

  // MUST run straight from the click: browsers block window.open otherwise.
  const openSettings = () => {
    if (onOpenSettings) return onOpenSettings(); // streamer mode has its own control window
    if (!isMobile) {
      const win = openControlWindow(900, 860, SETTINGS_WINDOW_NAME);
      if (win) {
        setSettingsWin(win);
        return;
      }
    }
    setShowSettings(true);
  };
  const shouldShowUI = uiVisible || (showSettings && isMobile);

  // Vision can be toggled if screen share is active (chrome or vdoninja)
  const canToggleVision = screenShareConfig.active;

  const handleVisionToggle = useCallback(() => {
    onChangeVisionConfig({ ...visionConfig, enabled: !visionConfig.enabled });
  }, [visionConfig, onChangeVisionConfig]);

  // Determine vision button appearance
  const visionActive = visionConfig.enabled && screenShareConfig.active;
  const visionBusy   = visionStatus === "capturing" || visionStatus === "analyzing";

  // `Component` = the centred modal (in-page) or the bare panel (inside the popup window).
  const renderSettings = (
    extra: Partial<React.ComponentProps<typeof Settings>> = {},
    Component: typeof Settings = Settings
  ) => (
    <Component
          aiConfig={aiConfig}
          chatLog={chatLog}
          characters={characters}
          theme={theme}
          onChangeTheme={onChangeTheme}
          ttsConfig={ttsConfig}
          koeiroParam={koeiroParam}
          twitchConfig={twitchConfig}
          twitchConnected={twitchConnected}
          screenShareConfig={screenShareConfig}
          backgroundConfig={backgroundConfig}
          captionStyle={captionStyle}
          visionConfig={visionConfig}
          visionStatus={visionStatus}
          visionLastDescription={visionLastDescription}
          visionLastCaptureTime={visionLastCaptureTime}
          visionSecondsUntilNext={visionSecondsUntilNext}
          visionError={visionError}
          discordConfig={discordConfig}
          discordConnected={discordConnected}
          discordConnectionError={discordConnectionError}
          minecraftConfig={minecraftConfig}
          minecraftStatus={minecraftStatus}
          onChangeMinecraftConfig={onChangeMinecraftConfig}
          onMinecraftConnect={onMinecraftConnect}
          onMinecraftDisconnect={onMinecraftDisconnect}
          adBreakConfig={adBreakConfig}
          onChangeAdBreakConfig={onChangeAdBreakConfig}
          onTestAdBreak={onTestAdBreak}
          eventSubStatus={eventSubStatus}
          eventSubError={eventSubError}
          onTestFollow={onTestFollow}
          onTestRaid={onTestRaid}
          onTestSub={onTestSub}
          onTestResub={onTestResub}
          onTestStreak={onTestStreak}
          onTestBits={onTestBits}
          autonomousConfig={autonomousConfig}
          onChangeAutonomousConfig={onChangeAutonomousConfig}
          graphicsConfig={graphicsConfig}
          onChangeGraphicsConfig={onChangeGraphicsConfig}
          isMobile={isMobile}
          aikaCollabPanel={aikaCollabPanel}
          onClickClose={closeSettings}
          onSaveAndClose={handleSaveAndClose}
          onChangeAiConfig={onChangeAiConfig}
          onChangeChatLog={onChangeChatLog}
          onClickResetChatLog={handleClickResetChatLog}
          fallbackMessage={fallbackMessage}
          onChangeFallbackMessage={onChangeFallbackMessage}
          onClickResetFallbackMessage={onClickResetFallbackMessage}
          onChangeTTSConfig={onChangeTTSConfig}
          onChangeKoeiroParam={onChangeKoeiroParam}
          onChangeTwitchConfig={onChangeTwitchConfig}
          onTwitchConnect={onTwitchConnect}
          onTwitchDisconnect={onTwitchDisconnect}
          onChangeScreenShareConfig={onChangeScreenShareConfig}
          onScreenShareStart={onScreenShareStart}
          onScreenShareStop={onScreenShareStop}
          onChangeBackgroundConfig={onChangeBackgroundConfig}
          onChangeCaptionStyle={onChangeCaptionStyle}
          onChangeVisionConfig={onChangeVisionConfig}
          onVisionCaptureNow={onVisionCaptureNow}
          onChangeDiscordConfig={onChangeDiscordConfig}
          onDiscordConnect={onDiscordConnect}
          onDiscordDisconnect={onDiscordDisconnect}
          onLoadSettings={onLoadSettings}
          stageSize={stageSize}
          onChangeStageSize={onChangeStageSize}
          cafeConfig={cafeConfig}
          onChangeCafeConfig={onChangeCafeConfig}
          gamesConfig={gamesConfig}
          onChangeGamesConfig={onChangeGamesConfig}
          projectorConfig={projectorConfig}
          onChangeProjectorConfig={onChangeProjectorConfig}
          {...extra}
        />
  );

  return (
    <>
      {/* Top-left buttons */}
      <div
        className={`absolute z-10 m-24 transition-opacity duration-500 ${
          shouldShowUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="grid grid-flow-col gap-[8px]">
          {/* Settings */}
          <IconButton
            iconName="24/Menu"
            label="Settings"
            isProcessing={false}
            onClick={openSettings}
          />

          {/* Chat Log */}
          <IconButton
            iconName={showChatLog ? "24/CommentFill" : "24/CommentOutline"}
            label="Chat Log"
            isProcessing={false}
            disabled={chatLog.length <= 0}
            onClick={() => setShowChatLog(true)}
          />

          {/* Twitch badge */}
          {twitchConnected && (
            <div className="flex items-center gap-4 px-12 py-8 bg-[#9146FF]/20 border border-[#9146FF]/40 rounded-16 text-[#9146FF] text-sm font-bold">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="#9146FF">
                <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
              </svg>
              Live
            </div>
          )}

          {/* Autonomous mode badge */}
          {autonomousActive && (
            <div className="flex items-center gap-4 px-12 py-8 bg-primary/20 border border-primary/40 rounded-16 text-primary text-sm font-bold animate-pulse">
              🤖 Autonomous
            </div>
          )}

          {/* Screen share active: Stop button + Vision toggle */}
          {screenShareConfig.active && (
            <>
              {/* Vision quick-toggle */}
              <button
                onClick={handleVisionToggle}
                title={visionActive ? "Disable real-time vision" : "Enable real-time vision"}
                className={`flex items-center gap-4 px-12 py-8 rounded-16 text-sm font-bold border transition-colors ${
                  visionActive
                    ? visionBusy
                      ? "bg-purple-500/40 border-purple-500/70 text-purple-700 animate-pulse cursor-default"
                      : "bg-purple-500/25 border-purple-500/60 text-purple-700 hover:bg-purple-500/35"
                    : "bg-surface1 border-surface3 text-text-primary/60 hover:border-purple-400/50 hover:text-purple-600"
                }`}
              >
                <span className={visionBusy ? "animate-spin inline-block" : ""}>
                  {visionBusy ? "⟳" : "👁"}
                </span>
                <span className="hidden sm:inline">
                  {visionBusy
                    ? visionStatus === "capturing" ? "Cap…" : "AI…"
                    : visionActive
                    ? `${visionSecondsUntilNext}s`
                    : "Vision"}
                </span>
              </button>

              {/* Stop share */}
              <button
                onClick={onScreenShareStop}
                className="flex items-center gap-4 px-12 py-8 bg-green-500/20 border border-green-500/40 rounded-16 text-green-600 text-sm font-bold hover:bg-secondary/20 hover:border-secondary/40 hover:text-secondary transition-colors"
              >
                🖥️ Stop Share
              </button>
            </>
          )}
        </div>
      </div>

      {/* Chat Log Dialog */}
      {/* Dialogs are portaled to <body> so a scaled fixed-size stage never shrinks them */}
      {showChatLog &&
        createPortal(
          <div className="font-M_PLUS_2">
            <ChatLogDialog
              messages={chatLog}
              onClose={() => setShowChatLog(false)}
            />
          </div>,
          document.body
        )}

      {showSettings && createPortal(
        <div className="font-M_PLUS_2">{renderSettings()}</div>,
        document.body
      )}

      {/* Settings in their own window. The children live in THIS React tree, so they share
          all state/handlers with the main window — no copy to keep in sync. */}
      {settingsWin && (
        <PopoutPortal win={settingsWin} title="Miko — Settings" onClosed={() => setSettingsWin(null)}>
          <div className="bg-white flex flex-col" style={{ height: "100vh" }}>
            {renderSettings({
              isMobile: true, // full-height layout, Close = close the window
              targetWindow: settingsWin,
              // getDisplayMedia only works from the window that received the click
              onScreenShareStart: () => onScreenShareStart(settingsWin.navigator.mediaDevices),
            }, SettingsContent)}
          </div>
        </PopoutPortal>
      )}

      {/* Caption */}
      {!showChatLog && assistantMessage && (
        <AssistantText
          message={assistantMessage}
          secondaryMessage={assistantSecondaryMessage}
          captionStyle={captionStyle}
          respondingTo={twitchConnected ? respondingTo : null}
        />
      )}

    </>
  );
};
