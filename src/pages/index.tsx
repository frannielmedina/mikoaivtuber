import { useCallback, useContext, useEffect, useRef, useState, useMemo } from "react";
import VrmViewer from "@/components/vrmViewer";
import { ViewerContext } from "@/features/vrmViewer/viewerContext";
import {
  Message,
  textsToScreenplay,
  Screenplay,
} from "@/features/messages/messages";
import { speakCharacter, fetchAudio } from "@/features/messages/speakCharacter";
import { AikaCollabPanel } from "@/components/aikaCollabPanel";
import {
  AikaPeerConfig, DEFAULT_AIKA_PEER_CONFIG, loadAikaPeerConfig, saveAikaPeerConfig,
} from "@/features/aikaPeer/aikaPeerConfig";
import { useAikaCollab, GenerateGuestLine } from "@/features/aikaPeer/useAikaCollab";
import { MessageInputContainer } from "@/components/messageInputContainer";
import { SYSTEM_PROMPT } from "@/features/constants/systemPromptConstants";
import { KoeiroParam, DEFAULT_PARAM } from "@/features/constants/koeiroParam";
import { getChatResponseStream, truncateHistory, RateLimitError } from "@/features/chat/multiProviderChat";
import { Introduction } from "@/components/introduction";
import { Menu } from "@/components/menu";
import { Meta } from "@/components/meta";
import { TwitchOverlay } from "@/components/twitchOverlay";
import { ScreenShareBackground } from "@/components/screenShareBackground";
import { BackgroundRenderer } from "@/components/backgroundRenderer";
import { LoadingScreen } from "@/components/loadingScreen";
import { CafeTransitionOverlay } from "@/components/cafeDoors";
import { runResetSequence, runSceneSwitch, waitForVrmLoad } from "@/features/transition/cafeTransition";
import { TTSConfig, DEFAULT_TTS_CONFIG } from "@/features/tts/ttsConfig";
import {
  TwitchConfig,
  TwitchMessage,
  DEFAULT_TWITCH_CONFIG,
  twitchClient,
} from "@/features/twitch/twitchClient";
import {
  ScreenShareConfig,
  DEFAULT_SCREEN_SHARE_CONFIG,
  startScreenShare,
  stopScreenShare,
  restoreScreenShareConfig,
} from "@/features/screenShare/screenShare";
import {
  AIProviderConfig,
  DEFAULT_AI_CONFIG,
  getProviderMeta,
} from "@/features/chat/aiProviders";
import {
  BackgroundConfig,
  DEFAULT_BACKGROUND_CONFIG,
} from "@/features/background/backgroundConfig";
import { SettingsSnapshot } from "@/features/settings/settingsPorter";
import { useAutoHide } from "@/hooks/useAutoHide";
import { CaptionStyle, DEFAULT_CAPTION_STYLE } from "@/components/captionSettings";
import { VisionConfig, DEFAULT_VISION_CONFIG } from "@/features/vision/visionConfig";
import { useVision } from "@/features/vision/useVision";
import { buildUrl } from "@/utils/buildUrl";
import {
  DiscordConfig,
  DEFAULT_DISCORD_CONFIG,
} from "@/features/discord/discordConfig";
import { buildTwitchPrompt, hasTwitchRoleTags, TWITCH_ROLE_SYSTEM_NOTE } from "@/features/twitch/twitchRoles";
import { discordClient } from "@/features/discord/discordClient";
import {
  MinecraftConfig,
  MinecraftStatus,
  DEFAULT_MINECRAFT_CONFIG,
  DEFAULT_MINECRAFT_STATUS,
} from "@/features/minecraft/minecraftConfig";
import { minecraftClient } from "@/features/minecraft/minecraftClient";
import { DiscordOverlay } from "@/components/discordOverlay";
import { AlertOverlay } from "@/components/alertOverlay";
import { AdBreakConfig, DEFAULT_AD_BREAK_CONFIG } from "@/features/adBreak/adBreakConfig";
import { useAdBreak } from "@/features/adBreak/useAdBreak";
import {
  AutonomousConfig,
  DEFAULT_AUTONOMOUS_CONFIG,
} from "@/features/autonomous/autonomousConfig";
import { useAutonomousMode } from "@/features/autonomous/useAutonomousMode";
import { eventSubClient } from "@/features/twitch/eventSubClient";
import {
  fireFollowAlert,
  fireRaidAlert,
  fireSubAlert,
  fireResubAlert,
  fireStreakAlert,
  fireBitsAlert,
  fireGiftSubAlert,
  registerAlertPromptSender,
} from "@/features/twitch/twitchAlerts";
import { topCaptionStore } from "@/features/alerts/topCaptionStore";
import { registerTestRunners } from "@/features/alerts/alertTests";
import { TopCaptionOverlay } from "@/components/topCaptionOverlay";
import { EmoteWallOverlay } from "@/components/emoteWallOverlay";
import { spawnFromChat, setChannelEmotes } from "@/features/emoteWall/emoteWallQueue";
import { extractEmojis } from "@/features/emoteWall/emojiDetect";
import { fetchChannelEmoteUrls, extractTwitchEmoteUrls } from "@/features/twitch/twitchEmotes";
import { ensureThirdPartyEmotes, findThirdPartyEmoteUrls, resetThirdPartyEmotes } from "@/features/twitch/thirdPartyEmotes";
import { twitchFeedStore } from "@/features/twitch/twitchFeedStore";
import { GraphicsConfig, DEFAULT_GRAPHICS_CONFIG, detectHardware } from "@/features/graphics/graphicsConfig";
import { StreamerConfig, DEFAULT_STREAMER_CONFIG, resolveStreamProfile } from "@/features/streamer/streamerConfig";
import { rtmpBroadcaster, BroadcastState } from "@/features/streamer/rtmpBroadcaster";
import {
  TAB_ID, STANDBY_KEY, CLAIM_ON_LOAD_KEY, createLink, isStreamerUrl,
} from "@/features/streamer/streamerLink";
import { openControlWindow } from "@/components/popoutPortal";
import { StreamerControlWindow } from "@/components/streamerControlWindow";
import { StreamerToolbar } from "@/components/streamerToolbar";
import { StandbyScreen } from "@/components/standbyScreen";
import { useCharacters } from "@/features/characters/useCharacters";
import { ensureEmotionTag } from "@/features/characters/emotionPrompt";
import {
  BILINGUAL_INSTRUCTIONS,
  extractTranslationTag,
  resolveCaptionPair,
} from "@/features/messages/bilingualCaption";
import { ThemeId, DEFAULT_THEME, loadTheme, applyTheme } from "@/features/theme/theme";
import { Stage } from "@/components/stage";
import { CafeConfig, DEFAULT_CAFE_CONFIG, sanitizeCafeConfig } from "@/features/cafe/cafeConfig";
import { GamesConfig, DEFAULT_GAMES_CONFIG, sanitizeGamesConfig, GameCorner } from "@/features/games/gamesConfig";
import { gameManager } from "@/features/games/gameManager";
import { GamesOverlay } from "@/components/gamesOverlay";
import { ProjectorOverlay } from "@/components/projectorOverlay";
import { parseStreamCommand } from "@/features/streamCommands/streamCommands";
import { StreamClock } from "@/components/streamClock";
import { ClipDialogOverlay } from "@/components/clipDialogOverlay";
import { clipDialogStore } from "@/features/projector/clipDialogStore";
import { timeOfDayAt } from "@/features/clock/clock";
import { ProjectorConfig, DEFAULT_PROJECTOR_CONFIG, sanitizeProjectorConfig } from "@/features/projector/projectorConfig";
import { Clip, projectorStore } from "@/features/projector/projectorStore";
import { resolveMedia } from "@/features/projector/mediaSource";
import { fetchClipsForLogin, parseManualClips, pickRandom } from "@/features/projector/clipProvider";
import { StageSizeId, DEFAULT_STAGE_SIZE, parseStageSize, STAGE_ELEMENT_ID } from "@/features/stage/stageConfig";
import { pollPredictionStore } from "@/features/pollPrediction/pollPredictionStore";
import { parseSlashCommand, extractAiDirective } from "@/features/pollPrediction/pollParser";
import { createTwitchPoll, createTwitchPrediction } from "@/features/twitch/twitchPollsApi";
import { DiscordMessage, DiscordVoiceEvent } from "@/features/discord/discordConfig";


// ── CJK detection ─────────────────────────────────────────────────────────────
function isCJKHeavy(text: string): boolean {
  const cjkMatches = text.match(/[\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF]/g);
  if (!cjkMatches) return false;
  return cjkMatches.length / text.length > 0.2;
}

// ── Asterisk action stripper ──────────────────────────────────────────────────
function stripAsteriskActions(text: string): string {
  let clean = text.replace(/\*[^*\r\n]+\*/g, "");
  clean = clean.replace(/\*/g, "");
  return clean.replace(/\s{2,}/g, " ").trim();
}

function Home() {
  const { viewer } = useContext(ViewerContext);
  const uiVisible = useAutoHide(3000);

  const [isLoading, setIsLoading] = useState(true);
  // The model starts loading once the creator splash is gone (the doors are on screen by then).
  const [loadStarted, setLoadStarted] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [fallbackMessage, setFallbackMessage] = useState("");
  const [aiConfig, setAiConfig] = useState<AIProviderConfig>(DEFAULT_AI_CONFIG);
  const [koeiroParam, setKoeiroParam] = useState<KoeiroParam>(DEFAULT_PARAM);
  const [ttsConfig, setTtsConfig] = useState<TTSConfig>(DEFAULT_TTS_CONFIG);
  const [chatProcessing, setChatProcessing] = useState(false);
  const [chatLog, setChatLog] = useState<Message[]>([]);
  const [assistantMessage, setAssistantMessageRaw] = useState("");
  // Bilingual captions: the spoken-language line shown under the English caption.
  const [assistantSecondary, setAssistantSecondary] = useState("");
  // Plain caption (errors, notes, English replies): no second line.
  const setAssistantMessage = useCallback((msg: string) => {
    setAssistantMessageRaw(msg);
    setAssistantSecondary("");
  }, []);
  // Bilingual caption: English on top, spoken language below.
  const setAssistantCaption = useCallback((main: string, sub: string) => {
    setAssistantMessageRaw(main);
    setAssistantSecondary(sub);
  }, []);
  const [backgroundConfig, setBackgroundConfig] = useState<BackgroundConfig>(
    DEFAULT_BACKGROUND_CONFIG
  );
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [visionConfig, setVisionConfig] = useState<VisionConfig>(DEFAULT_VISION_CONFIG);

  // 3D / streamer mode
  const [graphicsConfig, setGraphicsConfig] = useState<GraphicsConfig>(DEFAULT_GRAPHICS_CONFIG);
  const [streamerConfig, setStreamerConfig] = useState<StreamerConfig>(DEFAULT_STREAMER_CONFIG);
  // Home is only ever mounted client-side (see Page below), so reading the URL here is safe.
  const [isStreamer] = useState(() => isStreamerUrl());
  const [stageSize, setStageSize] = useState<StageSizeId>(DEFAULT_STAGE_SIZE);
  const [cafeConfig, setCafeConfig] = useState<CafeConfig>(DEFAULT_CAFE_CONFIG);
  const [gamesConfig, setGamesConfig] = useState<GamesConfig>(DEFAULT_GAMES_CONFIG);
  const [projectorConfig, setProjectorConfig] = useState<ProjectorConfig>(DEFAULT_PROJECTOR_CONFIG);
  const [channelClips, setChannelClips] = useState<Clip[]>([]);
  const [controlWin, setControlWin] = useState<Window | null>(null);
  const [broadcast, setBroadcast] = useState<BroadcastState>(rtmpBroadcaster.getState());
  const [goLivePrompt, setGoLivePrompt] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [pendingHandoff, setPendingHandoff] = useState<{ twitch: boolean; discord: boolean } | null>(null);

  // Twitch
  const [twitchConfig, setTwitchConfig] = useState<TwitchConfig>(DEFAULT_TWITCH_CONFIG);
  const [twitchConnected, setTwitchConnected] = useState(false);
  const [activeTwitchMessage, setActiveTwitchMessage] = useState<TwitchMessage | null>(null);
  const [twitchQueueCount, setTwitchQueueCount] = useState(0);

  // Minecraft (via tools/minecraft-bridge)
  const [minecraftConfig, setMinecraftConfig] = useState<MinecraftConfig>(DEFAULT_MINECRAFT_CONFIG);
  const [minecraftStatus, setMinecraftStatus] = useState<MinecraftStatus>(DEFAULT_MINECRAFT_STATUS);

  // Discord
  const [discordConfig, setDiscordConfig] = useState<DiscordConfig>(DEFAULT_DISCORD_CONFIG);
  const [discordConnected, setDiscordConnected] = useState(false);
  const [discordConnectionError, setDiscordConnectionError] = useState<string | null>(null);
  const [discordMessages, setDiscordMessages] = useState<DiscordMessage[]>([]);
  const [discordVoiceEvents, setDiscordVoiceEvents] = useState<DiscordVoiceEvent[]>([]);

  // Screen Share
  const [screenShareConfig, setScreenShareConfig] = useState<ScreenShareConfig>(
    DEFAULT_SCREEN_SHARE_CONFIG
  );
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [vdoninjaUrl, setVdoninjaUrl] = useState("");

  // Ad break + autonomous mode
  const [adBreakConfig, setAdBreakConfig] = useState<AdBreakConfig>(DEFAULT_AD_BREAK_CONFIG);
  const [autonomousConfig, setAutonomousConfig] = useState<AutonomousConfig>(
    DEFAULT_AUTONOMOUS_CONFIG
  );
  const chatProcessingRef = useRef(false);

  // Twitch EventSub (follow/raid/sub/resub/bits/streak alerts)
  const [eventSubStatus, setEventSubStatus] = useState<
    "idle" | "connecting" | "connected" | "error" | "disconnected"
  >("idle");
  const [eventSubError, setEventSubError] = useState<string | null>(null);
  const twitchBroadcasterIdRef = useRef<string>("");

  // ── Twitch message queue ───────────────────────────────────────────────────
  const twitchQueueRef = useRef<TwitchMessage[]>([]);
  const twitchProcessingRef = useRef(false);
  const bannedTwitchUsersRef = useRef<Set<string>>(new Set());

  const sendChatRef = useRef<(text: string) => Promise<void>>(async () => {});
  // Text of the AI's most recent answer — read by the Minecraft queue to type it into game chat.
  const lastAiReplyRef = useRef("");
  const twitchUnsubRef = useRef<(() => void) | null>(null);
  const twitchCmdUnsubRef = useRef<(() => void) | null>(null);
  const twitchBanUnsubRef = useRef<(() => void) | null>(null);

  // Discord unsub refs
  const discordMsgUnsubRef = useRef<(() => void) | null>(null);
  const discordVoiceUnsubRef = useRef<(() => void) | null>(null);
  const discordStatusUnsubRef = useRef<(() => void) | null>(null);

  // ── Persist / restore settings ─────────────────────────────────────────────
  useEffect(() => {
    const saved = window.localStorage.getItem("chatVRMParams");
    if (saved) {
      try {
        const params = JSON.parse(saved);
        setFallbackMessage(params.fallbackMessage ?? "");
        setKoeiroParam(params.koeiroParam ?? DEFAULT_PARAM);
        setChatLog(params.chatLog ?? []);
        if (params.aiConfig) setAiConfig({ ...DEFAULT_AI_CONFIG, ...params.aiConfig });
        if (params.ttsConfig) setTtsConfig({ ...DEFAULT_TTS_CONFIG, ...params.ttsConfig });
        if (params.twitchConfig)
          setTwitchConfig({ ...DEFAULT_TWITCH_CONFIG, ...params.twitchConfig });
        if (params.discordConfig)
          setDiscordConfig({ ...DEFAULT_DISCORD_CONFIG, ...params.discordConfig });
        if (params.minecraftConfig)
          setMinecraftConfig({ ...DEFAULT_MINECRAFT_CONFIG, ...params.minecraftConfig });
        if (params.backgroundConfig)
          setBackgroundConfig({ ...DEFAULT_BACKGROUND_CONFIG, ...params.backgroundConfig });
        if (params.captionStyle)
          setCaptionStyle({ ...DEFAULT_CAPTION_STYLE, ...params.captionStyle });
        if (params.visionConfig)
          setVisionConfig({ ...DEFAULT_VISION_CONFIG, ...params.visionConfig });
        if (params.stageSize) setStageSize(params.stageSize);
        if (params.cafeConfig) setCafeConfig(sanitizeCafeConfig(params.cafeConfig));
        if (params.gamesConfig) setGamesConfig(sanitizeGamesConfig(params.gamesConfig));
        if (params.projectorConfig) setProjectorConfig(sanitizeProjectorConfig(params.projectorConfig));
        if (params.screenShareConfig)
          // never auto-resume a share: the browser's picker has to be used again
          setScreenShareConfig(restoreScreenShareConfig(params.screenShareConfig));
        if (params.graphicsConfig)
          setGraphicsConfig({ ...DEFAULT_GRAPHICS_CONFIG, ...params.graphicsConfig });
        if (params.streamerConfig)
          setStreamerConfig({ ...DEFAULT_STREAMER_CONFIG, ...params.streamerConfig });
        if (params.adBreakConfig)
          setAdBreakConfig({ ...DEFAULT_AD_BREAK_CONFIG, ...params.adBreakConfig });
        if (params.autonomousConfig)
          setAutonomousConfig({ ...DEFAULT_AUTONOMOUS_CONFIG, ...params.autonomousConfig });
      } catch (_) {}
    }
    setSettingsLoaded(true);
  }, []);

  useEffect(() => {
    process.nextTick(() =>
      window.localStorage.setItem(
        "chatVRMParams",
        JSON.stringify({
          fallbackMessage,
          koeiroParam,
          chatLog,
          aiConfig,
          ttsConfig,
          twitchConfig,
          discordConfig,
          minecraftConfig,
          backgroundConfig,
          captionStyle,
          visionConfig,
          graphicsConfig,
          stageSize,
          screenShareConfig,
          streamerConfig,
          adBreakConfig,
          autonomousConfig,
          cafeConfig,
          gamesConfig,
          projectorConfig,
        })
      )
    );
  }, [fallbackMessage, koeiroParam, chatLog, aiConfig, ttsConfig, twitchConfig, discordConfig, minecraftConfig, backgroundConfig, captionStyle, visionConfig, graphicsConfig, stageSize, screenShareConfig, streamerConfig, adBreakConfig, autonomousConfig, cafeConfig, gamesConfig, projectorConfig]);

  // ── VRM model persistence ──────────────────────────────────────────────────
  const [viewerReady, setViewerReady] = useState(false);

  useEffect(() => {
    const check = setInterval(() => {
      if (viewer.isReady) {
        setViewerReady(true);
        clearInterval(check);
      }
    }, 100);
    return () => clearInterval(check);
  }, [viewer]);

  // ── Theme (dark by default) ────────────────────────────────────────────────
  useEffect(() => {
    setTheme(loadTheme());
  }, []);
  const handleChangeTheme = useCallback((t: ThemeId) => {
    setTheme(t);
    applyTheme(t);
  }, []);

  // ── Character cards (prompt, LLM, TTS, VRM, knowledge, memory) ─────────────
  const characters = useCharacters({
    viewer,
    vrmEnabled: viewerReady && loadStarted,
    aiConfig,
    ttsConfig,
    koeiroParam,
    setAiConfig,
    setTtsConfig,
    setKoeiroParam,
    chatLog,
  });
  const systemPrompt = characters.activeCard?.systemPrompt ?? SYSTEM_PROMPT;
  const { reloadActiveVrm, loadLibrary, updateCard, buildPrompt, activeCard } = characters;

  const saveSettingsNow = useCallback(() => {
    window.localStorage.setItem(
      "chatVRMParams",
      JSON.stringify({
        fallbackMessage,
        koeiroParam,
        chatLog,
        aiConfig,
        ttsConfig,
        twitchConfig,
        discordConfig,
        minecraftConfig,
        backgroundConfig,
        captionStyle,
        visionConfig,
        graphicsConfig,
        stageSize,
        screenShareConfig,
        streamerConfig,
        adBreakConfig,
        autonomousConfig,
        cafeConfig,
        gamesConfig,
        projectorConfig,
      })
    );
  }, [fallbackMessage, koeiroParam, chatLog, aiConfig, ttsConfig, twitchConfig, discordConfig, minecraftConfig, backgroundConfig, captionStyle, visionConfig, graphicsConfig, stageSize, screenShareConfig, streamerConfig, adBreakConfig, autonomousConfig, cafeConfig, gamesConfig, projectorConfig]);

  // Apply 3D settings (FPS cap, resolution, lights, auto quality) to the viewer.
  useEffect(() => {
    if (viewerReady) viewer.applyGraphics(graphicsConfig);
  }, [graphicsConfig, viewerReady, viewer]);

  // While screen sharing, keep the game board on the side AWAY from the facecam box.
  const gamesCorner: GameCorner = (() => {
    const c = gamesConfig.corner;
    if (!screenShareConfig.active) return c;
    const cam = screenShareConfig.cornerPosition ?? "right";
    const v = c.startsWith("top") ? "top" : "bottom";
    if (cam === "left" && c.endsWith("left")) return `${v}-right` as GameCorner;
    if (cam === "right" && c.endsWith("right")) return `${v}-left` as GameCorner;
    return c;
  })();

  // ── Anime cafe ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const apply = () =>
      viewer.cafe.setConfig(
        cafeConfig.autoTime ? { ...cafeConfig, timeOfDay: timeOfDayAt(new Date(), cafeConfig.timeZone) } : cafeConfig
      );
    apply();
    const id = setInterval(apply, 10000); // no-op until the time of day changes
    return () => clearInterval(id);
  }, [cafeConfig, viewer]);

  // Out of the cafe the projector is out of sight: hold its video (and its sound).
  useEffect(() => {
    projectorStore.setPaused(screenShareConfig.active);
  }, [screenShareConfig.active]);

  // Cafe is the background → the 3D scene is shown (and hidden again for screen share / gaming).
  useEffect(() => {
    viewer.setCafeEnabled(backgroundConfig.type === "cafe");
  }, [backgroundConfig.type, viewer]);

  // The AI is thinking/answering → the camera stays in the close-up; 10 s after she
  // goes idle (cafeConfig.closeupHoldSeconds) it zooms back out.
  useEffect(() => {
    viewer.cafe.setConversationBusy(chatProcessing);
  }, [chatProcessing, viewer]);

  // !reset: Miko walks out of the cafe, the lights go off, the doors close on "Cleaning up..." and the
  // chat history + model are reset behind them; then the doors open and she comes back in.
  // (`by` = who ran it, kept for the signature; the old "chat history cleared by …" line is gone.)
  const handleResetCommand = useCallback((_by?: string) => {
    // Stop anything that is still being processed right away
    twitchQueueRef.current = [];
    twitchProcessingRef.current = false;
    setActiveTwitchMessage(null);
    setTwitchQueueCount(0);

    void runResetSequence(viewer, async () => {
      setChatLog([]);
      setAssistantMessage("");
      const since = performance.now();
      reloadActiveVrm();
      await waitForVrmLoad(viewer, since);
    });
  }, [reloadActiveVrm, viewer, setAssistantMessage]);

  const handleLoadSettings = useCallback((snapshot: SettingsSnapshot) => {
    if (snapshot.characters) {
      loadLibrary(snapshot.characters);
    } else if (activeCard) {
      // Older settings file: its prompt becomes the active character's prompt.
      updateCard(activeCard.id, { systemPrompt: snapshot.systemPrompt });
    }
    setAiConfig({ ...DEFAULT_AI_CONFIG, ...snapshot.aiConfig });
    setTtsConfig({ ...DEFAULT_TTS_CONFIG, ...snapshot.ttsConfig });
    setKoeiroParam({ ...DEFAULT_PARAM, ...snapshot.koeiroParam });
    setBackgroundConfig({
      ...DEFAULT_BACKGROUND_CONFIG,
      ...snapshot.backgroundConfig,
      imageUrl: "",
    });
    if (snapshot.captionStyle) setCaptionStyle(snapshot.captionStyle);
  }, [loadLibrary, updateCard, activeCard]);

  const handleChangeChatLog = useCallback(
    (targetIndex: number, text: string) => {
      setChatLog((prev) =>
        prev.map((v, i) => (i === targetIndex ? { role: v.role, content: text } : v))
      );
    },
    []
  );

  // Fallback used only when Miko speaks a non-English language but the model
  // forgot its <EN> translation tag. Never touches TTS.
  const translateToEnglish = useCallback(
    async (text: string): Promise<string> => {
      const stream = await getChatResponseStream(
        [
          {
            role: "system",
            content:
              "You are a translator. Translate the user's message into natural English. " +
              "Output ONLY the English translation, no notes, no quotes, no original text.",
          },
          { role: "user", content: text },
        ],
        aiConfig
      );
      const reader = stream.getReader();
      let out = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) out += value;
        }
      } finally {
        reader.releaseLock();
      }
      return out.replace(/\[([a-zA-Z_ ]*?)\]/g, "").trim();
    },
    [aiConfig]
  );

  const handleSpeakAi = useCallback(
    (
      screenplay: Screenplay,
      onStart?: () => void,
      onEnd?: () => void
    ) => {
      speakCharacter(screenplay, viewer, ttsConfig, koeiroParam, onStart, onEnd);
    },
    [viewer, ttsConfig, koeiroParam]
  );

  // ── Core send-chat function ────────────────────────────────────────────────
  const handleSendChat = useCallback(
    async (text: string): Promise<void> => {
      const providerMeta = getProviderMeta(aiConfig.provider);
      const needsKey = providerMeta.requiresKey;

      if (needsKey && !aiConfig.apiKey) {
        setAssistantMessage(
          `Please enter your ${providerMeta.label} API key in Settings.`
        );
        return;
      }
      if (!text?.trim()) return;

      setChatProcessing(true);
      lastAiReplyRef.current = "";

      const messageLog: Message[] = [
        ...chatLog,
        { role: "user", content: text },
      ];
      setChatLog(messageLog);

      const allMessages: Message[] = [
        {
          role: "system",
          content:
            buildPrompt(text) +
            BILINGUAL_INSTRUCTIONS +
            (hasTwitchRoleTags(text) ? TWITCH_ROLE_SYSTEM_NOTE : ""),
        },
        ...messageLog,
      ];

      const messages = truncateHistory(allMessages, aiConfig.provider);

      const stream = await getChatResponseStream(messages, aiConfig).catch((e) => {
        console.error(e);
        const isRateLimit = e instanceof RateLimitError;
        setAssistantMessage(
          isRateLimit
            ? `${getProviderMeta(aiConfig.provider).label} is rate-limiting requests right now — I'll respond again in a moment.`
            : `Something went wrong talking to ${getProviderMeta(aiConfig.provider).label} — check Settings if this keeps happening.`
        );
        return null;
      });

      if (!stream) {
        setChatProcessing(false);
        return;
      }

      const reader = stream.getReader();

      let fullResponse = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) fullResponse += value;
        }
      } catch (e) {
        console.error("[stream read]", e);
      } finally {
        reader.releaseLock();
      }

      const rawCleaned = stripAsteriskActions(fullResponse);
      if (!rawCleaned.trim()) {
        setChatProcessing(false);
        return;
      }

      // If the AI decided to start a poll/prediction (wrote a
      // "[POLL: ...]" / "[PREDICTION: ...]" tag), pull that out, fire the
      // Twitch API call, and don't speak the raw tag syntax aloud.
      const { cleanedText: cleanedResponse, directive } = extractAiDirective(rawCleaned);
      if (directive && twitchConfig.clientId && twitchConfig.oauthToken && twitchBroadcasterIdRef.current) {
        const create =
          directive.kind === "poll"
            ? createTwitchPoll(
                twitchConfig.clientId,
                twitchConfig.oauthToken,
                twitchBroadcasterIdRef.current,
                directive.question,
                directive.options
              )
            : createTwitchPrediction(
                twitchConfig.clientId,
                twitchConfig.oauthToken,
                twitchBroadcasterIdRef.current,
                directive.question,
                directive.options
              );
        create.then((r) => {
          if (!r.ok) console.error(`[${directive.kind}] Failed to create:`, r.error);
        });
      }

      if (!cleanedResponse.trim()) {
        setChatProcessing(false);
        return;
      }

      // Bilingual captions: split off the English translation (<EN>…</EN>) so
      // TTS only ever receives the language Miko is actually speaking. If she
      // spoke a foreign language without the tag, translate as a fallback —
      // started now so it runs in parallel with the TTS request.
      // The spoken text is extracted synchronously so TTS never waits on a translation.
      const spokenResponse = extractTranslationTag(cleanedResponse).spoken;
      const captionPairPromise = resolveCaptionPair(cleanedResponse, translateToEnglish);

      if (!spokenResponse.trim()) {
        setChatProcessing(false);
        return;
      }

      // If the model forgot its emotion tag, infer one so the avatar still reacts.
      const aiTalks = textsToScreenplay([ensureEmotionTag(spokenResponse)], koeiroParam);

      if (aiTalks.length === 0) {
        setChatProcessing(false);
        return;
      }

      lastAiReplyRef.current = stripAsteriskActions(spokenResponse);

      await new Promise<void>((resolve) => {
        handleSpeakAi(
          aiTalks[0],
          () => {
            captionPairPromise.then((pair) => {
              setAssistantCaption(pair.captionMain, pair.captionSub);
            });
          },
          () => {
            const displayResponse = stripAsteriskActions(spokenResponse);
            setChatLog([
              ...messageLog,
              { role: "assistant", content: displayResponse },
            ]);
            setChatProcessing(false);
            resolve();
          }
        );
      });
    },
    [buildPrompt, chatLog, handleSpeakAi, aiConfig, koeiroParam, twitchConfig, translateToEnglish, setAssistantCaption]
  );

  // ── Aika collab: Miko as a guest on Aika's stream ─────────────────────────
  // Generates one line (LLM → emotion tag → TTS) WITHOUT speaking it locally:
  // the audio goes to the widget page that Aika's OBS loads. Uses its own short
  // history so guest chatter doesn't pollute Miko's normal chat log.
  const [aikaConfig, setAikaConfig] = useState<AikaPeerConfig>(DEFAULT_AIKA_PEER_CONFIG);
  useEffect(() => { setAikaConfig(loadAikaPeerConfig()); }, []);
  useEffect(() => { saveAikaPeerConfig(aikaConfig); }, [aikaConfig]);
  const aikaHistoryRef = useRef<Message[]>([]);

  const generateAikaLine: GenerateGuestLine = useCallback(async ({ incoming, aikaMood }) => {
    if (incoming === null) aikaHistoryRef.current = []; // new session
    const userText = incoming === null
      ? "[You just stepped onto Aika's stream as a guest. Greet Aika and her viewers.]"
      : `Aika${aikaMood ? ` (${aikaMood})` : ""} says: ${incoming}`;
    const history: Message[] = [...aikaHistoryRef.current, { role: "user", content: userText }];
    const guestNote =
      "\n\nCONTEXT: You are a guest on another AI VTuber's livestream (Aika), talking with her live, " +
      "and her viewers are watching. Reply in 1-2 short spoken sentences, in English, no lists, no stage directions.";
    const messages = truncateHistory(
      [{ role: "system", content: buildPrompt(userText) + guestNote }, ...history],
      aiConfig.provider
    );
    const stream = await getChatResponseStream(messages, aiConfig);
    const reader = stream.getReader();
    let full = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) full += value;
      }
    } finally { reader.releaseLock(); }

    const { cleanedText } = extractAiDirective(stripAsteriskActions(full));
    if (!cleanedText.trim()) return null;
    const talks = textsToScreenplay([ensureEmotionTag(cleanedText)], koeiroParam);
    if (talks.length === 0) return null;
    const play = talks[0];
    const spoken = stripAsteriskActions(cleanedText);
    const audio = await fetchAudio(play.talk, ttsConfig, koeiroParam);
    const reply: Message = { role: "assistant", content: spoken };
    aikaHistoryRef.current = [...history, reply].slice(-12);
    return {
      text: spoken, expression: play.expression as any, pose: play.pose,
      style: play.talk.style, audio,
    };
  }, [buildPrompt, aiConfig, koeiroParam, ttsConfig]);

  const aika = useAikaCollab(aikaConfig, generateAikaLine);
  const aikaPanel = (
    <AikaCollabPanel
      config={aikaConfig}
      onChangeConfig={setAikaConfig}
      status={aika.status}
      statusDetail={aika.statusDetail}
      canKnock={aika.canKnock}
      inSession={aika.inSession}
      widgetViewers={aika.widgetViewers}
      log={aika.log}
      onConnect={aika.connect}
      onDisconnect={aika.disconnect}
      onRequestSession={aika.requestSession}
      onEndSession={aika.endSession}
      getWidgetUrl={aika.widgetUrl}
    />
  );

  useEffect(() => {
    sendChatRef.current = handleSendChat;
  }, [handleSendChat]);

  useEffect(() => {
    chatProcessingRef.current = chatProcessing;
  }, [chatProcessing]);

  // ── Ad break countdown ─────────────────────────────────────────────────────
  const sendPromptStable = useCallback(
    (text: string) => sendChatRef.current(text),
    []
  );

  // ── Projector screen & !so clips ───────────────────────────────────────────
  const manualClips = useMemo(() => parseManualClips(projectorConfig.clipList), [projectorConfig.clipList]);

  useEffect(() => {
    projectorStore.setSource(resolveMedia(projectorConfig.source, projectorConfig.sourceAudio));
    projectorStore.setMaxClipSeconds(projectorConfig.maxClipSeconds);
  }, [projectorConfig.source, projectorConfig.sourceAudio, projectorConfig.maxClipSeconds]);

  // The broadcaster's own clips (Helix, same Client ID + token as alerts)
  useEffect(() => {
    let cancelled = false;
    if (twitchConnected && projectorConfig.useChannelClips && twitchConfig.clientId && twitchConfig.oauthToken && twitchConfig.channel) {
      fetchClipsForLogin(twitchConfig.clientId, twitchConfig.oauthToken, twitchConfig.channel).then((c) => {
        if (!cancelled) setChannelClips(c);
      });
    } else {
      setChannelClips([]);
    }
    return () => {
      cancelled = true;
    };
  }, [twitchConnected, projectorConfig.useChannelClips, twitchConfig.clientId, twitchConfig.oauthToken, twitchConfig.channel]);

  // The screen only exists while there is something to show on it
  useEffect(() => {
    projectorStore.setClipAvailability(manualClips.length + channelClips.length > 0, twitchConnected);
  }, [manualClips.length, channelClips.length, twitchConnected]);

  // Plays a random clip with a "CHECK OUT NAME" title. In the cafe it goes on the projector (Miko
  // walks over, the screen rolls down, a running video fades out and comes back afterwards);
  // while screen sharing, or with another background, it opens in a pop-up window.
  // Kept in a ref so the Twitch handlers (created once per connection) always see the latest settings.
  const playShoutoutClipRef = useRef<(login?: string, displayName?: string) => Promise<boolean>>(async () => false);
  playShoutoutClipRef.current = async (login, displayName) => {
    let pool: Clip[] = [];
    if (login && twitchConfig.oauthToken) {
      pool = await fetchClipsForLogin(twitchConfig.clientId ?? "", twitchConfig.oauthToken, login);
    }
    if (!pool.length) pool = login ? manualClips : [...channelClips, ...manualClips];
    const clip = pickRandom(pool);
    const name = displayName || login || clip?.by || twitchConfig.channel;
    const label = name ? `CHECK OUT ${name.toUpperCase()}` : "CHECK OUT THIS CLIP";
    const id = "shoutout";
    if (!clip) {
      console.warn("[Projector] !so: no clips found (check the OAuth token, or that the channel has clips)");
      topCaptionStore.show(id, label, 15000);
      return false;
    }
    if (!viewer.cafe.active) {
      topCaptionStore.hide(id); // the title is on the window itself
      return clipDialogStore.open(clip, label);
    }
    // subscribe first: the clip can be dropped straight away
    let unsub = () => {};
    const done = () => {
      unsub();
      topCaptionStore.hide(id);
    };
    topCaptionStore.show(id, label, (projectorStore.state.maxClipSeconds + 60) * 1000);
    unsub = projectorStore.subscribe(() => {
      if (projectorStore.state.phase === "idle") done();
    });
    const queued = projectorStore.requestClip(clip);
    if (!queued) done();
    return queued;
  };

  // `!so` / `!so <channel>`
  const soCooldownRef = useRef(0);
  const shoutoutRef = useRef<(text: string, mod: boolean) => boolean>(() => false);
  shoutoutRef.current = (text, mod) => {
    const m = text.trim().match(/^!so(?:\s+@?([A-Za-z0-9_]{2,25}))?\s*$/i);
    if (!m) return false;
    if (!mod && !projectorConfig.everyoneCanShoutout) return true;
    if (Date.now() - soCooldownRef.current < 15000 || projectorStore.state.phase !== "idle" || clipDialogStore.state) return true;
    soCooldownRef.current = Date.now();
    const login = m[1];
    (async () => {
      await playShoutoutClipRef.current(login);
      if (login) {
        sendPromptStable(
          `[Shoutout] Give a short, cheerful shoutout to the Twitch streamer ${login}: say that you follow them and invite chat to follow too at twitch.tv/${login}.`
        );
      }
    })();
    return true;
  };

  // ── Raid: welcome → presentation → automatic shoutout ──────────────────────
  //  1. alert + "WELCOME RAIDERS~!" caption at the top (gone after 30 s), Miko waves
  //  2. Miko thanks the raiders and presents the raiding streamer
  //  3. a shoutout clip of their channel plays with "CHECK OUT <NAME>"
  const raidSequenceRef = useRef<(name: string, login: string, viewers: number) => void>(() => {});
  raidSequenceRef.current = (name, login, viewers) => {
    (async () => {
      fireRaidAlert(name, viewers);
      topCaptionStore.show("raid-welcome", "WELCOME RAIDERS~!", 30000);
      if (!viewer.model?.bodyLocked) viewer.model?.playVrma("wave").catch(() => {});

      await sendChatRef.current(
        `[Twitch Raid] ${name} just raided the channel with ${viewers} ${viewers === 1 ? "viewer" : "viewers"}! Welcome the raiders warmly and thank ${name} by name, then give a short, excited introduction of ${name} as if you were presenting them to chat (only mention things you actually know; do not invent facts about them). A few sentences at most.`
      );

      // wait for any other clip that is playing right now
      for (let i = 0; i < 60 && (projectorStore.state.phase !== "idle" || clipDialogStore.state); i++) {
        await new Promise((r) => setTimeout(r, 1000));
      }

      soCooldownRef.current = Date.now();
      await playShoutoutClipRef.current(login, name);
      sendChatRef.current(
        `[Shoutout] Give a short, cheerful shoutout to the Twitch streamer ${name} who just raided: say that you follow them and invite chat to follow too at twitch.tv/${login}.`
      ).catch(() => {});
    })().catch((e) => console.error("[Raid] sequence failed", e));
  };

  // ── Stream commands (!screenshare / !video) ────────────────────────────────
  // Kept in a ref so the Twitch listener (registered once) always sees fresh state.
  // Mods + channel owner only, unless the page is opened with ?cmds=everyone.
  const streamCommandAtRef = useRef(0);
  // Runs a cafe -> gaming switch behind the Café Mochi doors (see runSceneSwitch). The way back is in
  // handleScreenShareStop below.
  const switchSceneRef = useRef((apply: () => void) => {
    void runSceneSwitch(viewer, apply, true);
  });
  // Always-fresh "is gaming mode on" for callbacks that are registered once (native "stop sharing", VDO end…)
  const gamingActiveRef = useRef(false);
  gamingActiveRef.current = screenShareConfig.active;
  const streamCommandRef = useRef<(text: string, privileged: boolean) => boolean>(() => false);
  streamCommandRef.current = (text, privileged) => {
    const command = parseStreamCommand(text);
    if (!command) return false;
    if (!privileged) {
      // swallow it either way, so it is never sent to the AI
      if (new URLSearchParams(window.location.search).get("cmds") !== "everyone") return true;
      if (Date.now() - streamCommandAtRef.current < 2000) return true;
      streamCommandAtRef.current = Date.now();
    }

    const stopSharing = () => {
      if (screenShareConfig.active) handleScreenShareStop();
    };

    switch (command.type) {
      case "screenshare": {
        const apply = () => {
          stopScreenShare(); // drop a browser capture if one is running
          setScreenStream(null);
          setVdoninjaUrl(command.url);
          setScreenShareConfig((prev) => ({
            ...prev,
            mode: "vdoninja",
            vdoninjaRoomId: command.url,
            shareAudio: command.audio,
            active: true,
          }));
        };
        if (screenShareConfig.active) apply(); // already sharing: just swap the source
        else switchSceneRef.current(apply);
        break;
      }
      case "screenshareStop":
        stopSharing();
        break;
      case "video":
        // the projector only exists in the cafe
        stopSharing();
        setBackgroundConfig((prev) => (prev.type === "cafe" ? prev : { ...prev, type: "cafe" }));
        setProjectorConfig((prev) => ({ ...prev, source: command.url, sourceAudio: command.audio }));
        break;
      case "videoStop":
        projectorStore.finishClip();
        setProjectorConfig((prev) => ({ ...prev, source: "" }));
        break;
    }
    return true;
  };

  // ── Chat games (Connect 4) ────────────────────────────────────────────────
  useEffect(() => {
    gameManager.setConfig(gamesConfig);
  }, [gamesConfig]);

  // Miko reacts to the start / end of a game through the normal AI pipeline.
  useEffect(
    () =>
      gameManager.onEvent((e) => {
        const prompt =
          e.type === "started"
            ? `[Game] ${e.by === "You" ? "Your streamer" : e.by} just started a game of Connect 4 against you (you play the yellow discs). Announce it in one short, cheerful sentence and tell chat they play by typing !c4 and a column number from 1 to 7.`
            : e.type === "chatWon"
            ? "[Game] The Connect 4 game is over and chat beat you! Congratulate them in one short sentence (a little playfully salty is fine)."
            : e.type === "mikoWon"
            ? "[Game] The Connect 4 game is over and YOU won! Gloat playfully in one short sentence, then invite chat to a rematch with !c4."
            : "[Game] The Connect 4 game ended in a draw. React in one short sentence and invite chat to try again with !c4.";
        // Game announcements are not messages to her: no camera close-up. After the
        // "started" announcement (the rules explanation) the game itself may begin.
        viewer.cafe.setQuietSpeech(true);
        Promise.resolve(sendPromptStable(prompt))
          .catch(() => {})
          .finally(() => {
            viewer.cafe.setQuietSpeech(false);
            if (e.type === "started") gameManager.beginPlay();
          });
      }),
    [sendPromptStable, viewer]
  );

  const { startAdCountdown, handleAdBreakBegin } = useAdBreak({
    config: adBreakConfig,
    isTwitchActive: () => twitchConfig.enabled && twitchConnected,
    getAuth: () =>
      twitchConfig.clientId && twitchConfig.oauthToken && twitchBroadcasterIdRef.current
        ? { clientId: twitchConfig.clientId, token: twitchConfig.oauthToken, broadcasterId: twitchBroadcasterIdRef.current }
        : null,
    sendPrompt: sendPromptStable,
  });

  // ── Autonomous mode ────────────────────────────────────────────────────────
  const { isActive: autonomousActive, notifyActivity } = useAutonomousMode({
    config: autonomousConfig,
    isChatProcessingRef: chatProcessingRef,
    sendPrompt: sendPromptStable,
  });

  // Wraps the local message box's send so it also counts as "real activity"
  // for autonomous mode (deactivates it / resets the idle clock). Also
  // intercepts "/poll ..." and "/prediction ..." as UI commands rather than
  // sending them to the AI as conversation.
  const handleLocalSendChat = useCallback(
    async (text: string) => {
      // "!c4 3" typed in the text box plays the game instead of going to the AI.
      if (gameManager.handleLocalText(text)) return;
      if (shoutoutRef.current(text, true)) return;
      if (streamCommandRef.current(text, true)) return;
      notifyActivity();
      viewer.cafe.notifyConversation();

      const slash = parseSlashCommand(text);
      if (slash) {
        if (!twitchConfig.clientId || !twitchConfig.oauthToken || !twitchBroadcasterIdRef.current) {
          setAssistantMessage(
            "I need Twitch alerts connected (Client ID + token) before I can start a poll or prediction."
          );
          return;
        }
        const result =
          slash.kind === "poll"
            ? await createTwitchPoll(
                twitchConfig.clientId,
                twitchConfig.oauthToken,
                twitchBroadcasterIdRef.current,
                slash.question,
                slash.options
              )
            : await createTwitchPrediction(
                twitchConfig.clientId,
                twitchConfig.oauthToken,
                twitchBroadcasterIdRef.current,
                slash.question,
                slash.options
              );
        if (result.ok) {
          await sendChatRef.current(
            `[${slash.kind === "poll" ? "Poll" : "Prediction"} Started] You just started a ${slash.kind} asking: "${slash.question}". Briefly hype it up for viewers.`
          );
        } else {
          setAssistantMessage(`Couldn't start the ${slash.kind}: ${result.error}`);
        }
        return;
      }

      await sendChatRef.current(text);
    },
    [notifyActivity, twitchConfig, viewer]
  );

  // ── Alert test buttons (Settings > Twitch) ────────────────────────────────
  const handleTestFollow = useCallback(
    () => fireFollowAlert("TestFollower", sendPromptStable),
    [sendPromptStable]
  );
  // The full raid sequence, using your own channel as the "raider" so clips exist to show.
  const handleTestRaid = useCallback(
    () => raidSequenceRef.current(twitchConfig.channel || "TestRaider", twitchConfig.channel || "twitch", 25),
    [twitchConfig.channel]
  );
  useEffect(() => {
    registerAlertPromptSender(sendPromptStable);
  }, [sendPromptStable]);
  useEffect(() => {
    registerTestRunners({
      raid: handleTestRaid,
      clip: () => {
        soCooldownRef.current = 0;
        shoutoutRef.current("!so", true);
      },
    });
  }, [handleTestRaid]);
  const handleTestSub = useCallback(
    () => fireSubAlert("TestSubscriber", "1000", sendPromptStable),
    [sendPromptStable]
  );
  const handleTestResub = useCallback(
    () => fireResubAlert("TestSubscriber", 8, sendPromptStable),
    [sendPromptStable]
  );
  const handleTestStreak = useCallback(
    () => fireStreakAlert("TestSubscriber", 3, sendPromptStable),
    [sendPromptStable]
  );
  const handleTestBits = useCallback(
    () => fireBitsAlert("TestCheerer", 500, "Great stream!", sendPromptStable),
    [sendPromptStable]
  );

  // ── Twitch queue processor ─────────────────────────────────────────────────
  // Shows exactly one message on screen: the one Miko is currently replying
  // to. Drops any message from a user who got banned while it was waiting in
  // line, so the AI never responds to a spambot the mod bots already caught.
  const processTwitchQueue = useCallback(async () => {
    if (twitchProcessingRef.current) return;
    twitchProcessingRef.current = true;

    while (twitchQueueRef.current.length > 0) {
      const next = twitchQueueRef.current.shift()!;
      setTwitchQueueCount(twitchQueueRef.current.length);

      if (bannedTwitchUsersRef.current.has(next.username.toLowerCase())) {
        continue;
      }

      setActiveTwitchMessage(next);
      notifyActivity();
      viewer.cafe.notifyConversation();
      const prompt = buildTwitchPrompt(next);
      await sendChatRef.current(prompt);

      // Only clear if a ban handler hasn't already cleared it early
      setActiveTwitchMessage((cur) => (cur === next ? null : cur));
    }

    twitchProcessingRef.current = false;
  }, [notifyActivity, viewer]);

  // ── Streamer control panel actions ─────────────────────────────────────────
  // "Override": the character says exactly this text, no LLM involved.
  const handleOverrideSpeak = useCallback(
    async (text: string) => {
      const talks = textsToScreenplay([text], koeiroParam);
      if (talks.length === 0) return;
      notifyActivity();
      setChatProcessing(true);
      const display = stripAsteriskActions(text);
      // Foreign-language override text: English caption on top, original below.
      const overridePair = resolveCaptionPair(display, translateToEnglish);
      await new Promise<void>((resolve) => {
        handleSpeakAi(
          talks[0],
          () => {
            overridePair.then((pair) =>
              setAssistantCaption(pair.captionMain, pair.captionSub)
            );
          },
          () => {
            setChatLog((prev) => [...prev, { role: "assistant", content: display }]);
            setChatProcessing(false);
            resolve();
          }
        );
      });
    },
    [koeiroParam, handleSpeakAi, notifyActivity, translateToEnglish, setAssistantCaption]
  );

  // Send to the AI; with a username it goes through the Twitch queue (shows in the chat overlay).
  const handleStreamerSend = useCallback(
    (text: string, username?: string) => {
      if (!username) {
        handleLocalSendChat(text);
        return;
      }
      twitchQueueRef.current.push({
        username,
        message: text,
        color: "#9146FF",
        timestamp: Date.now(),
        emotesTag: "",
      });
      setTwitchQueueCount(twitchQueueRef.current.length);
      processTwitchQueue();
    },
    [handleLocalSendChat, processTwitchQueue]
  );

  // ── Vision ─────────────────────────────────────────────────────────────────
  const effectiveVisionConfig: VisionConfig = {
    ...visionConfig,
    groqApiKey:
      visionConfig.groqApiKey ||
      (aiConfig.provider === "groq" ? aiConfig.apiKey ?? "" : ""),
  };

  const {
    status: visionStatus,
    lastDescription: visionLastDescription,
    lastCaptureTime: visionLastCaptureTime,
    secondsUntilNext: visionSecondsUntilNext,
    captureNow: visionCaptureNow,
    error: visionError,
  } = useVision(
    effectiveVisionConfig,
    screenStream,
    screenShareConfig.mode,
    systemPrompt,
    (description) => sendChatRef.current(description)
  );

  // ── Twitch ─────────────────────────────────────────────────────────────────
  const handleTwitchConnect = useCallback(() => {
    twitchUnsubRef.current?.();
    twitchCmdUnsubRef.current?.();
    twitchBanUnsubRef.current?.();

    twitchClient.connect(twitchConfig.channel, twitchConfig.oauthToken);

    const unsub = twitchClient.onMessage((msg) => {
      // Emote wall: fires on any chat emoji regardless of whether the AI is
      // set to respond to chat — this is purely visual, gated only on the
      // Twitch connection itself being active.
      ensureThirdPartyEmotes(msg.roomId);
      twitchFeedStore.push(msg);
      spawnFromChat([
        // Twitch's own emotes (from the IRC `emotes` tag), 7TV/BTTV/FFZ words, then unicode emoji.
        ...extractTwitchEmoteUrls(msg.emotesTag).map((content) => ({ content, isImage: true })),
        ...findThirdPartyEmoteUrls(msg.message).map((content) => ({ content, isImage: true })),
        ...extractEmojis(msg.message).map((content) => ({ content, isImage: false })),
      ]);

      // Game commands (!c4 …) work for everyone in chat, independent of "respond to chat".
      if (streamCommandRef.current(msg.message, !!(msg.isMod || msg.isBroadcaster))) return;
      if (gameManager.handleChat(msg)) return;
      if (shoutoutRef.current(msg.message, !!(msg.isMod || msg.isBroadcaster))) return;

      if (!twitchConfig.respondToChat) return;

      const trimmed = msg.message.trim();
      if (trimmed.startsWith("!")) return;
      if (/^@\S+/.test(trimmed)) return;
      if (bannedTwitchUsersRef.current.has(msg.username.toLowerCase())) return;

      twitchQueueRef.current.push(msg);
      setTwitchQueueCount(twitchQueueRef.current.length);
      processTwitchQueue();
    });

    const cmdUnsub = twitchClient.onCommand((command, cmdMsg) => {
      if (command === "!reset") {
        // Mods and the channel owner only (the client already filters, this is a second check)
        if (!cmdMsg.isMod && !cmdMsg.isBroadcaster) return;
        handleResetCommand(cmdMsg.username);
      } else if (command === "!ad") {
        startAdCountdown();
      }
    });

    // Spambot bans/timeouts: drop any of their messages still waiting in the
    // queue, and immediately hide the on-screen box if it's theirs right now.
    const banUnsub = twitchClient.onBan((e) => {
      const uname = e.username.toLowerCase();
      bannedTwitchUsersRef.current.add(uname);

      twitchQueueRef.current = twitchQueueRef.current.filter(
        (m) => m.username.toLowerCase() !== uname
      );
      setTwitchQueueCount(twitchQueueRef.current.length);

      setActiveTwitchMessage((cur) =>
        cur && cur.username.toLowerCase() === uname ? null : cur
      );
    });

    twitchUnsubRef.current = unsub;
    twitchCmdUnsubRef.current = cmdUnsub;
    twitchBanUnsubRef.current = banUnsub;
    setTwitchConnected(true);

    // ── EventSub alerts (follow/raid/sub/resub/bits/streak) ──────────────────
    // Reuses the same OAuth token as chat, as long as it was generated with
    // the broader scopes EventSub needs (see Settings > Twitch).
    if (twitchConfig.alertsEnabled && twitchConfig.clientId && twitchConfig.oauthToken) {
      eventSubClient.connect({
        clientId: twitchConfig.clientId,
        accessToken: twitchConfig.oauthToken,
        channelLogin: twitchConfig.channel,
        handlers: {
          onFollow: (name) => fireFollowAlert(name, sendPromptStable),
          onRaid: (name, viewers, login) => raidSequenceRef.current(name, login, viewers),
          onSub: (name, tier) => fireSubAlert(name, tier, sendPromptStable),
          onGiftSub: (name, total, tier) => fireGiftSubAlert(name, total, tier, sendPromptStable),
          onAdBreakBegin: (seconds, startedAt) => handleAdBreakBegin(seconds, startedAt),
          onResub: (name, months, streak, message) => {
            if (streak !== null) {
              fireStreakAlert(name, streak, sendPromptStable, message);
            } else {
              fireResubAlert(name, months, sendPromptStable, message);
            }
          },
          onBits: (name, bits, message) => fireBitsAlert(name, bits, message, sendPromptStable),
          onStatus: (status, detail) => {
            setEventSubStatus(status === "disconnected" ? "disconnected" : status);
            setEventSubError(detail ?? null);
          },
          onBroadcasterId: (id) => {
            twitchBroadcasterIdRef.current = id;
            fetchChannelEmoteUrls(twitchConfig.clientId!, twitchConfig.oauthToken!, id).then(
              setChannelEmotes
            );
          },
          onPollBegin: (id, title, options) => {
            pollPredictionStore.setState({
              kind: "poll",
              id,
              title,
              options: options.map((o) => ({ title: o, votes: 0 })),
              status: "active",
            });
          },
          onPollProgress: (id, options) => {
            pollPredictionStore.update({ id, options, kind: "poll" } as any);
          },
          onPollEnd: (id, options) => {
            pollPredictionStore.update({ id, options, status: "ended", kind: "poll" } as any);
            const winner = [...options].sort((a, b) => b.votes - a.votes)[0];
            sendPromptStable(
              `[Poll Ended] The poll just ended. "${winner?.title}" won with ${winner?.votes} votes! Announce the winner briefly.`
            );
            pollPredictionStore.finish(60000);
          },
          onPredictionBegin: (id, title, outcomes) => {
            pollPredictionStore.setState({
              kind: "prediction",
              id,
              title,
              outcomes: outcomes.map((o) => ({ title: o, users: 0, points: 0 })),
              status: "active",
            });
          },
          onPredictionProgress: (id, outcomes) => {
            pollPredictionStore.update({ id, outcomes, kind: "prediction" } as any);
          },
          onPredictionLock: (id, outcomes) => {
            pollPredictionStore.update({
              id,
              outcomes,
              status: "locked",
              kind: "prediction",
            } as any);
          },
          onPredictionEnd: (id, outcomes, winningOutcome) => {
            pollPredictionStore.update({
              id,
              outcomes,
              status: "ended",
              kind: "prediction",
            } as any);
            sendPromptStable(
              winningOutcome
                ? `[Prediction Ended] The prediction just resolved. "${winningOutcome}" was correct! Announce the result briefly.`
                : `[Prediction Ended] The prediction was canceled. Briefly let viewers know.`
            );
            pollPredictionStore.finish(60000);
          },
        },
      });
    }
  }, [twitchConfig, processTwitchQueue, handleResetCommand, startAdCountdown, handleAdBreakBegin, sendPromptStable]);

  const handleTwitchDisconnect = useCallback(() => {
    twitchClient.disconnect();
    eventSubClient.disconnect();
    setEventSubStatus("idle");
    setEventSubError(null);
    pollPredictionStore.clear();
    setChannelEmotes([]);
    resetThirdPartyEmotes();
    twitchFeedStore.clear();
    setTwitchConnected(false);
    twitchQueueRef.current = [];
    twitchProcessingRef.current = false;
    bannedTwitchUsersRef.current = new Set();
    setActiveTwitchMessage(null);
    setTwitchQueueCount(0);
    twitchUnsubRef.current?.();
    twitchCmdUnsubRef.current?.();
    twitchBanUnsubRef.current?.();
    twitchUnsubRef.current = null;
    twitchCmdUnsubRef.current = null;
    twitchBanUnsubRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      twitchUnsubRef.current?.();
      twitchCmdUnsubRef.current?.();
      twitchBanUnsubRef.current?.();
      eventSubClient.disconnect();
    };
  }, []);

  // ── Minecraft ──────────────────────────────────────────────────────────────
  // In-game chat → AI → reply typed back into game chat, one message at a time.
  const minecraftConfigRef = useRef(minecraftConfig);
  useEffect(() => { minecraftConfigRef.current = minecraftConfig; }, [minecraftConfig]);
  const minecraftQueueRef = useRef<{ prompt: string; replyTo?: string }[]>([]);
  const minecraftProcessingRef = useRef(false);
  const minecraftUnsubsRef = useRef<(() => void)[]>([]);

  const processMinecraftQueue = useCallback(async () => {
    if (minecraftProcessingRef.current) return;
    minecraftProcessingRef.current = true;

    while (minecraftQueueRef.current.length > 0) {
      const next = minecraftQueueRef.current.shift()!;

      // Don't talk over the Twitch queue
      while (twitchProcessingRef.current) {
        await new Promise((r) => setTimeout(r, 300));
      }

      notifyActivity();
      lastAiReplyRef.current = "";
      await sendChatRef.current(next.prompt);

      const reply = lastAiReplyRef.current.replace(/\[([a-zA-Z_ ]*?)\]/g, "").trim();
      if (reply && minecraftConfigRef.current.sendRepliesToGame) {
        minecraftClient.say(next.replyTo ? `${next.replyTo}: ${reply}` : reply);
      }
    }

    minecraftProcessingRef.current = false;
  }, [notifyActivity]);

  const enqueueMinecraft = useCallback(
    (prompt: string, replyTo?: string) => {
      // Keep the backlog short — old chatter isn't worth answering late
      if (minecraftQueueRef.current.length >= 5) minecraftQueueRef.current.shift();
      minecraftQueueRef.current.push({ prompt, replyTo });
      processMinecraftQueue();
    },
    [processMinecraftQueue]
  );

  const handleMinecraftDisconnect = useCallback(() => {
    minecraftUnsubsRef.current.forEach((u) => u());
    minecraftUnsubsRef.current = [];
    minecraftQueueRef.current = [];
    minecraftClient.disconnect();
    setMinecraftStatus(DEFAULT_MINECRAFT_STATUS);
  }, []);

  const handleMinecraftConnect = useCallback(() => {
    minecraftUnsubsRef.current.forEach((u) => u());

    const statusUnsub = minecraftClient.onStatus(setMinecraftStatus);

    const chatUnsub = minecraftClient.onChat((m) => {
      const cfg = minecraftConfigRef.current;
      if (!cfg.respondToChat) return;
      const text = m.message.trim();
      if (!text || text.startsWith("/")) return;
      if (cfg.mentionOnly && !m.whisper) {
        const trigger = cfg.triggerWord.trim().toLowerCase();
        if (trigger && !text.toLowerCase().includes(trigger)) return;
      }
      enqueueMinecraft(`[Minecraft chat] ${m.username}: ${text}`, m.username);
    });

    const eventUnsub = minecraftClient.onEvent((ev) => {
      // The bridge's autonomous brain reports what the bot is doing (chopping, crafting, building...)
      if (ev.kind === "activity") {
        if (!minecraftConfigRef.current.narrateActivity) return;
        enqueueMinecraft(
          `[Minecraft activity] You are playing Minecraft on your own. What you are doing right now: "${ev.text}". Say one short sentence about it, in character.`
        );
        return;
      }
      if (!minecraftConfigRef.current.reactToEvents) return;
      if (ev.kind === "playerJoined")
        enqueueMinecraft(`[Minecraft event] The player ${ev.username} just joined the Minecraft server. Greet them briefly.`);
      else if (ev.kind === "playerLeft")
        enqueueMinecraft(`[Minecraft event] The player ${ev.username} just left the Minecraft server. Say a short goodbye.`);
      else if (ev.kind === "death")
        enqueueMinecraft(`[Minecraft event] You (the bot) just died in Minecraft. React briefly.`);
    });

    minecraftUnsubsRef.current = [statusUnsub, chatUnsub, eventUnsub];
    minecraftClient.connect(minecraftConfig);
  }, [minecraftConfig, enqueueMinecraft]);

  // Leave the game when the page goes away
  useEffect(() => {
    return () => {
      minecraftUnsubsRef.current.forEach((u) => u());
      minecraftClient.disconnect(true);
    };
  }, []);

  // ── Discord ────────────────────────────────────────────────────────────────
  const handleDiscordConnect = useCallback(() => {
    // Clean up previous subscriptions
    discordMsgUnsubRef.current?.();
    discordVoiceUnsubRef.current?.();
    discordStatusUnsubRef.current?.();

    setDiscordConnectionError(null);

    const statusUnsub = discordClient.onStatus((connected, error) => {
      setDiscordConnected(connected);
      if (error) setDiscordConnectionError(error);
      else setDiscordConnectionError(null);
    });

    const msgUnsub = discordClient.onMessage((msg) => {
      setDiscordMessages((prev) => [...prev.slice(-49), msg]);

      if (discordConfig.respondToMessages) {
        const prompt = `[Discord] ${msg.displayName}: ${msg.content}`;
        sendChatRef.current(prompt);
      }
    });

    const voiceUnsub = discordClient.onVoiceEvent((event) => {
      setDiscordVoiceEvents((prev) => [...prev.slice(-19), event]);
    });

    discordStatusUnsubRef.current = statusUnsub;
    discordMsgUnsubRef.current = msgUnsub;
    discordVoiceUnsubRef.current = voiceUnsub;

    discordClient.connect(discordConfig);
  }, [discordConfig]);

  const handleDiscordDisconnect = useCallback(() => {
    discordClient.disconnect();
    setDiscordConnected(false);
    setDiscordConnectionError(null);
    discordMsgUnsubRef.current?.();
    discordVoiceUnsubRef.current?.();
    discordStatusUnsubRef.current?.();
    discordMsgUnsubRef.current = null;
    discordVoiceUnsubRef.current = null;
    discordStatusUnsubRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      discordMsgUnsubRef.current?.();
      discordVoiceUnsubRef.current?.();
      discordStatusUnsubRef.current?.();
    };
  }, []);

  // ── Screen Share ───────────────────────────────────────────────────────────
  // Back to the cafe: doors close, the 3D cafe loads again, doors open.
  const handleScreenShareStop = useCallback(() => {
    const apply = () => {
      stopScreenShare();
      setScreenStream(null);
      setVdoninjaUrl("");
      setScreenShareConfig((prev) => ({ ...prev, active: false }));
    };
    if (gamingActiveRef.current) void runSceneSwitch(viewer, apply, false);
    else apply();
  }, [viewer]);

  const handleScreenShareStart = useCallback(async (devices?: MediaDevices) => {
    if (screenShareConfig.mode === "vdoninja") {
      const url = screenShareConfig.vdoninjaRoomId?.trim() || "";
      if (!url) return;
      const apply = () => {
        setVdoninjaUrl(url);
        setScreenShareConfig((prev) => ({ ...prev, active: true }));
      };
      if (gamingActiveRef.current) apply();
      else void runSceneSwitch(viewer, apply, true);
    } else {
      try {
        const stream = await startScreenShare(!!screenShareConfig.shareAudio, devices);
        const apply = () => {
          setScreenStream(stream);
          setScreenShareConfig((prev) => ({ ...prev, active: true }));
        };
        if (gamingActiveRef.current) apply();
        else void runSceneSwitch(viewer, apply, true);
        stream.getVideoTracks()[0].addEventListener("ended", () => {
          handleScreenShareStop();
        });
      } catch (e) {
        console.error("Screen share cancelled or failed", e);
      }
    }
  }, [screenShareConfig, handleScreenShareStop, viewer]);

  // Snap the character to the corner "facecam" box while screen share /
  // VDO.Ninja is active, and restore the original full-screen centered
  // framing the moment it stops (button click, browser's native "Stop
  // sharing", or the VDO.Ninja connection ending).
  useEffect(() => {
    viewer.setFullBodyView(screenShareConfig.fullBodyView);
    viewer.setScreenShareFraming(screenShareConfig.active);
    // Viewer now watches its container with a ResizeObserver, so the
    // renderer/camera aspect stays in sync automatically as the box
    // animates between full-screen and the corner "facecam" size — no
    // need to manually trigger a resize here.
  }, [screenShareConfig.active, screenShareConfig.fullBodyView, viewer]);

  // Zoom / camera height tweaks for the shared-screen framing.
  useEffect(() => {
    viewer.setScreenShareTuning(screenShareConfig.zoom, screenShareConfig.shiftY);
  }, [screenShareConfig.zoom, screenShareConfig.shiftY, viewer]);

  // ── One active tab at a time (streamer tab <-> normal tab) ─────────────────
  const twitchConnectedRef = useRef(false);
  const discordConnectedRef = useRef(false);
  useEffect(() => { twitchConnectedRef.current = twitchConnected; }, [twitchConnected]);
  useEffect(() => { discordConnectedRef.current = discordConnected; }, [discordConnected]);

  useEffect(() => {
    const link = createLink((msg) => {
      if (msg.type === "claim") {
        // Someone else is taking over: hand them our live connections, then step aside.
        link.post({
          type: "handoff",
          from: TAB_ID,
          to: msg.from,
          twitch: twitchConnectedRef.current,
          discord: discordConnectedRef.current,
        });
        window.sessionStorage.setItem(STANDBY_KEY, "1");
        setTimeout(() => window.location.reload(), 250);
      } else if (msg.type === "handoff" && msg.to === TAB_ID) {
        setPendingHandoff((prev) => ({
          twitch: !!(prev?.twitch || msg.twitch),
          discord: !!(prev?.discord || msg.discord),
        }));
      }
    });

    const shouldClaim = isStreamer || window.sessionStorage.getItem(CLAIM_ON_LOAD_KEY) === "1";
    window.sessionStorage.removeItem(CLAIM_ON_LOAD_KEY);
    if (shouldClaim) link.post({ type: "claim", from: TAB_ID, streamer: isStreamer });

    const onHide = () => {
      if (isStreamer) link.post({ type: "released", from: TAB_ID });
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      link.close();
    };
  }, [isStreamer]);

  // Re-establish the connections the previous tab had open.
  useEffect(() => {
    if (!pendingHandoff || !settingsLoaded) return;
    if (pendingHandoff.twitch && twitchConfig.channel) handleTwitchConnect();
    if (pendingHandoff.discord && discordConfig.channelId) handleDiscordConnect();
    setPendingHandoff(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingHandoff, settingsLoaded]);

  // ── Streamer mode: control window + RTMP ───────────────────────────────────
  useEffect(() => rtmpBroadcaster.subscribe(setBroadcast), []);

  const handleOpenControlWindow = useCallback(() => {
    // Must run directly inside the click → popup blockers allow it.
    const win = openControlWindow();
    if (win) setControlWin(win);
    else window.alert("The control window was blocked by your browser. Allow pop-ups for this site and try again.");
  }, []);

  const startBroadcast = useCallback(() => {
    setGoLivePrompt(false);
    const profile = resolveStreamProfile(streamerConfig, detectHardware().tier);
    // With a locked stage size, stream exactly that scene: crop the capture to the stage
    // (Chrome region capture) and output at the stage's resolution.
    const dims = parseStageSize(stageSize);
    rtmpBroadcaster.start(
      streamerConfig,
      dims ? { ...profile, width: dims.w, height: dims.h } : profile,
      { cropElement: dims ? document.getElementById(STAGE_ELEMENT_ID) : null }
    );
  }, [streamerConfig, stageSize]);

  // Screen capture needs a click in THIS window. If "Go Live" was pressed in the
  // pop-out, ask for one more click here instead of failing silently.
  const handleGoLive = useCallback(() => {
    if ((navigator as any).userActivation?.isActive) {
      startBroadcast();
    } else {
      setGoLivePrompt(true);
      window.focus();
    }
  }, [startBroadcast]);

  const [viewerFps, setViewerFps] = useState(0);
  useEffect(() => {
    if (!isStreamer) return;
    const id = setInterval(() => setViewerFps(viewer.getPerfStats().fps), 1000);
    return () => clearInterval(id);
  }, [isStreamer, viewer]);

  const handleChangeTtsConfig = useCallback((config: TTSConfig) => {
    setTtsConfig(config);
  }, []);

  return (
    <div className={"font-M_PLUS_2"}>
      <Meta />

      {isLoading && (
        <LoadingScreen onStartLoading={() => setLoadStarted(true)} onComplete={() => setIsLoading(false)} />
      )}
      <CafeTransitionOverlay />

      <BackgroundRenderer config={backgroundConfig} stageFixed={stageSize !== "free"} />

      <Introduction aiConfig={aiConfig} onChangeAiConfig={setAiConfig} />


      <Stage size={stageSize}>
      <ScreenShareBackground
        stream={screenStream}
        vdoninjaUrl={vdoninjaUrl}
        mode={screenShareConfig.mode}
        active={screenShareConfig.active}
        playAudio={screenShareConfig.shareAudio}
      />

      <VrmViewer
        cornerMode={screenShareConfig.active}
        cornerPosition={screenShareConfig.cornerPosition}
        boxWidth={screenShareConfig.boxWidth}
        boxHeightPct={screenShareConfig.boxHeightPct}
        offsetX={screenShareConfig.offsetX}
        offsetY={screenShareConfig.offsetY}
      />

      {!isStreamer && (
        <div
          className={`transition-opacity duration-500 ${
            uiVisible ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <MessageInputContainer
            isChatProcessing={chatProcessing}
            onChatProcessStart={handleLocalSendChat}
          />
        </div>
      )}

      <Menu
        cafeConfig={cafeConfig}
        onChangeCafeConfig={setCafeConfig}
        gamesConfig={gamesConfig}
        onChangeGamesConfig={setGamesConfig}
        projectorConfig={projectorConfig}
        onChangeProjectorConfig={setProjectorConfig}
        aikaCollabPanel={aikaPanel}
        aiConfig={aiConfig}
        characters={characters}
        theme={theme}
        onChangeTheme={handleChangeTheme}
        chatLog={chatLog}
        ttsConfig={ttsConfig}
        koeiroParam={koeiroParam}
        assistantMessage={assistantMessage}
        assistantSecondaryMessage={assistantSecondary}
        twitchConfig={twitchConfig}
        twitchConnected={twitchConnected}
        respondingTo={activeTwitchMessage?.username ?? null}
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
        onChangeMinecraftConfig={setMinecraftConfig}
        onMinecraftConnect={handleMinecraftConnect}
        onMinecraftDisconnect={handleMinecraftDisconnect}
        adBreakConfig={adBreakConfig}
        onChangeAdBreakConfig={setAdBreakConfig}
        onTestAdBreak={() => startAdCountdown({ leadSeconds: 12, breakSeconds: 15 })}
        autonomousConfig={autonomousConfig}
        onChangeAutonomousConfig={setAutonomousConfig}
        autonomousActive={autonomousActive}
        eventSubStatus={eventSubStatus}
        eventSubError={eventSubError}
        onTestFollow={handleTestFollow}
        onTestRaid={handleTestRaid}
        onTestSub={handleTestSub}
        onTestResub={handleTestResub}
        onTestStreak={handleTestStreak}
        onTestBits={handleTestBits}
        uiVisible={uiVisible}
        onChangeAiConfig={setAiConfig}
        onChangeChatLog={handleChangeChatLog}
        fallbackMessage={fallbackMessage}
        onChangeFallbackMessage={setFallbackMessage}
        onClickResetFallbackMessage={() => setFallbackMessage("")}
        onChangeTTSConfig={handleChangeTtsConfig}
        onChangeKoeiroParam={(x, y) => setKoeiroParam({ speakerX: x, speakerY: y })}
        handleClickResetChatLog={() => setChatLog([])}
        onChangeTwitchConfig={setTwitchConfig}
        onTwitchConnect={handleTwitchConnect}
        onTwitchDisconnect={handleTwitchDisconnect}
        onChangeScreenShareConfig={setScreenShareConfig}
        onScreenShareStart={(devices) => handleScreenShareStart(devices)}
        onScreenShareStop={handleScreenShareStop}
        onChangeBackgroundConfig={setBackgroundConfig}
        onChangeCaptionStyle={setCaptionStyle}
        onChangeVisionConfig={setVisionConfig}
        onVisionCaptureNow={visionCaptureNow}
        onChangeDiscordConfig={setDiscordConfig}
        onDiscordConnect={handleDiscordConnect}
        onDiscordDisconnect={handleDiscordDisconnect}
        onLoadSettings={handleLoadSettings}
        onSaveSettings={saveSettingsNow}
        graphicsConfig={graphicsConfig}
        onChangeGraphicsConfig={setGraphicsConfig}
        onOpenSettings={isStreamer ? handleOpenControlWindow : undefined}
        stageSize={stageSize}
        onChangeStageSize={setStageSize}
      />

      {twitchConfig.readChat && (
        <TwitchOverlay
          activeMessage={activeTwitchMessage}
          queuedCount={twitchQueueCount}
          isConnected={twitchConnected}
          captionStyle={captionStyle}
        />
      )}

      {discordConfig.showOverlay && (
        <DiscordOverlay
          messages={discordMessages}
          voiceEvents={discordVoiceEvents}
          isConnected={discordConnected}
          channelName={discordConfig.channelId}
          showOverlay={discordConfig.showOverlay}
        />
      )}

      {/* Top-right alert stack — ad countdown, Twitch alerts, polls, etc.
          all render here automatically by calling alertQueue.push(). */}
      <AlertOverlay />

      {/* Top banner captions: "WELCOME RAIDERS~!" / "CHECK OUT <NAME>~!" */}
      <TopCaptionOverlay captionStyle={captionStyle} />
      <ClipDialogOverlay characterSide={screenShareConfig.active ? screenShareConfig.cornerPosition : "center"} />
      {cafeConfig.showClock && <StreamClock timeZone={cafeConfig.timeZone} />}

      {/* Falling emotes/emojis — chat emoji, bits, and alert emote walls. */}
      <EmoteWallOverlay />

      {/* Connect 4 board + the "!c4" command hint (shown while Twitch is connected). */}
      {/* hidden in gaming mode so the Connect 4 card never covers the shared screen */}
      {!screenShareConfig.active && (
        <GamesOverlay config={gamesConfig} twitchConnected={twitchConnected} corner={gamesCorner} cafe3D={backgroundConfig.type === "cafe" && !screenShareConfig.active} />
      )}
      <ProjectorOverlay sourceAudio={projectorConfig.sourceAudio} />
      </Stage>

      {isStreamer && (
        <>
          <StreamerToolbar
            visible={uiVisible}
            broadcast={broadcast}
            fps={viewerFps}
            stageSize={stageSize}
            onChangeStageSize={setStageSize}
            onGoLive={handleGoLive}
            onStop={() => rtmpBroadcaster.stop()}
          />

          {goLivePrompt && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60">
              <div className="bg-white rounded-16 p-24 max-w-sm mx-16 text-center text-text-primary shadow-2xl">
                <div className="typography-20 font-bold mb-8">Ready to go live</div>
                <div className="text-sm text-text-primary/70 mb-16">
                  The browser needs one click in this window to start capturing. Choose{" "}
                  <b>This tab</b> and tick <b>Share tab audio</b>.
                </div>
                <div className="flex gap-8 justify-center">
                  <button onClick={() => setGoLivePrompt(false)} className="px-16 py-8 rounded-oval border-2 border-surface3 font-bold text-sm">
                    Cancel
                  </button>
                  <button onClick={startBroadcast} className="px-20 py-8 rounded-oval bg-red-500 hover:bg-red-600 text-white font-bold text-sm">
                    ● Start capture
                  </button>
                </div>
              </div>
            </div>
          )}

          {controlWin && (
            <StreamerControlWindow
              cafeConfig={cafeConfig}
              onChangeCafeConfig={setCafeConfig}
              gamesConfig={gamesConfig}
              onChangeGamesConfig={setGamesConfig}
              projectorConfig={projectorConfig}
              onChangeProjectorConfig={setProjectorConfig}
              aikaCollabPanel={aikaPanel}
              win={controlWin}
              onClosed={() => setControlWin(null)}
              chatLog={chatLog}
              chatProcessing={chatProcessing}
              onSend={handleStreamerSend}
              onOverride={handleOverrideSpeak}
              twitchConfig={twitchConfig}
              twitchConnected={twitchConnected}
              onChangeTwitchConfig={setTwitchConfig}
              onTwitchConnect={handleTwitchConnect}
              onTwitchDisconnect={handleTwitchDisconnect}
              ttsConfig={ttsConfig}
              onChangeTTSConfig={handleChangeTtsConfig}
              koeiroParam={koeiroParam}
              onChangeKoeiroParam={(x, y) => setKoeiroParam({ speakerX: x, speakerY: y })}
              aiConfig={aiConfig}
              onChangeAiConfig={setAiConfig}
              captionStyle={captionStyle}
              onChangeCaptionStyle={setCaptionStyle}
              backgroundConfig={backgroundConfig}
              onChangeBackgroundConfig={setBackgroundConfig}
              visionConfig={visionConfig}
              onChangeVisionConfig={setVisionConfig}
              visionStatus={visionStatus}
              visionLastDescription={visionLastDescription}
              visionLastCaptureTime={visionLastCaptureTime}
              visionSecondsUntilNext={visionSecondsUntilNext}
              visionError={visionError}
              onVisionCaptureNow={visionCaptureNow}
              screenShareConfig={screenShareConfig}
              graphicsConfig={graphicsConfig}
              onChangeGraphicsConfig={setGraphicsConfig}
              onChangeScreenShareConfig={setScreenShareConfig}
              // the picker must be opened from the window that got the click
              onScreenShareStart={() => handleScreenShareStart(controlWin.navigator.mediaDevices)}
              onScreenShareStop={handleScreenShareStop}
              stageSize={stageSize}
              onChangeStageSize={setStageSize}
              streamerConfig={streamerConfig}
              onChangeStreamerConfig={setStreamerConfig}
              broadcast={broadcast}
              goLivePending={goLivePrompt}
              onGoLive={handleGoLive}
              onStopBroadcast={() => rtmpBroadcaster.stop()}
            />
          )}
        </>
      )}
    </div>
  );
}

// ── Page: decides between the app and the "another tab is in charge" screen ──
export default function Page() {
  const [mode, setMode] = useState<"loading" | "standby" | "app">("loading");
  useEffect(() => {
    setMode(window.sessionStorage.getItem(STANDBY_KEY) === "1" ? "standby" : "app");
  }, []);
  if (mode === "loading") return null;
  if (mode === "standby") return <StandbyScreen />;
  return <Home />;
}
