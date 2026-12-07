// "Login with Twitch" (OAuth implicit grant): no client secret and no third-party token generator.
export const TWITCH_SCOPES = [
  "chat:read",
  "chat:edit",
  "moderator:read:followers", // follow alerts
  "channel:read:subscriptions", // sub / resub alerts
  "bits:read", // cheer alerts
  "channel:manage:polls",
  "channel:manage:predictions",
  "channel:read:ads", // ad break card (reads your dashboard ad schedule + ad break events)
];

export const STATE_KEY = "twitchAuthState";
export const CLIENT_KEY = "twitchAuthClientId";

// Trailing slash matters: next.config has `trailingSlash: true`, and Twitch wants an exact match.
export const twitchRedirectUri = () => new URL("twitch-callback/", window.location.origin + window.location.pathname).href;

export function startTwitchLogin(clientId: string) {
  const state = Array.from(window.crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join("");
  window.sessionStorage.setItem(STATE_KEY, state);
  window.sessionStorage.setItem(CLIENT_KEY, clientId);
  const q = new URLSearchParams({
    response_type: "token",
    client_id: clientId,
    redirect_uri: twitchRedirectUri(),
    scope: TWITCH_SCOPES.join(" "),
    state,
  });
  window.location.assign(`https://id.twitch.tv/oauth2/authorize?${q}`);
}
