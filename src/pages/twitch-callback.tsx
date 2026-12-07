import { useEffect, useState } from "react";
import { CLIENT_KEY, STATE_KEY } from "@/features/twitch/twitchAuth";
import { DEFAULT_TWITCH_CONFIG } from "@/features/twitch/twitchClient";

// Twitch sends the user back here with the token in the URL fragment (or an error in the query).
export default function TwitchCallback() {
  const [message, setMessage] = useState("Finishing Twitch login…");

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const token = hash.get("access_token");
    const state = window.sessionStorage.getItem(STATE_KEY);
    // drop the token from the address bar and history right away
    window.history.replaceState(null, "", window.location.pathname);

    if (query.get("error")) return setMessage(`Login cancelled: ${query.get("error_description") || query.get("error")}`);
    if (!token || !state || hash.get("state") !== state) return setMessage("Login failed. Please try again from Settings.");

    (async () => {
      const res = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: `OAuth ${token}` } });
      if (!res.ok) throw new Error();
      const user = await res.json();
      const params = JSON.parse(window.localStorage.getItem("chatVRMParams") || "{}");
      const prev = { ...DEFAULT_TWITCH_CONFIG, ...params.twitchConfig };
      params.twitchConfig = {
        ...prev,
        oauthToken: token,
        clientId: window.sessionStorage.getItem(CLIENT_KEY) || user.client_id,
        channel: prev.channel || user.login,
      };
      window.localStorage.setItem("chatVRMParams", JSON.stringify(params));
      window.sessionStorage.removeItem(STATE_KEY);
      window.location.replace(window.location.pathname.replace(/twitch-callback\/?$/, ""));
    })().catch(() => setMessage("Could not verify the token. Please try again."));
  }, []);

  return (
    <div style={{ padding: 32, fontFamily: "sans-serif" }}>
      <p>{message}</p>
      <a href="../">Back to Miko</a>
    </div>
  );
}
