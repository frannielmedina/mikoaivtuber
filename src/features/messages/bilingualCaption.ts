// ─────────────────────────────────────────────────────────────────────────────
// Bilingual captions
//
// When Miko speaks a language other than English:
//   • TTS receives ONLY the spoken-language text (unchanged pipeline)
//   • the caption's main line shows the ENGLISH translation
//   • a smaller line underneath shows what she is actually saying
//
// When she speaks English, the caption is English only (no second line).
//
// The LLM provides the translation itself through a trailing <EN>…</EN> tag
// (see BILINGUAL_INSTRUCTIONS). If it forgets the tag but the reply is clearly
// not English, `resolveCaptionPair` falls back to a separate translation call.
// ─────────────────────────────────────────────────────────────────────────────

/** Appended to the system prompt on every chat request. */
export const BILINGUAL_INSTRUCTIONS = `

## Translation tag (internal, never spoken)
Normally you reply in English. If you ever reply in a language OTHER than English
(for example because the user asked you to speak Japanese, Spanish, etc.), write your
reply normally in that language, then add ONE English translation of the whole reply
at the very END, wrapped like this: <EN>English translation here</EN>
Rules:
- Only add <EN>…</EN> when your reply is not in English. For English replies, never add it.
- Put it once, at the very end, after everything else. Never in the middle.
- Keep the emotion/pose tags at the start of the reply as usual; do not repeat them inside <EN>.
- Example: "[happy] こんにちは！会えて嬉しいよ！ <EN>Hello! I'm so happy to see you!</EN>"`;

export type CaptionPair = {
  /** Exactly what is spoken (goes to TTS / chat log). Tags like [happy] are kept. */
  spoken: string;
  /** Main caption line (English). */
  captionMain: string;
  /** Smaller line under it: the spoken-language text. "" when she speaks English. */
  captionSub: string;
};

const EN_TAG_FULL = /<\s*en\s*>([\s\S]*?)<\s*\/\s*en\s*>/gi;
// Model started the tag but never closed it (truncated output).
const EN_TAG_OPEN = /<\s*en\s*>([\s\S]*)$/i;
// Stray closing tag / leftovers
const EN_TAG_STRAY = /<\s*\/?\s*en\s*>/gi;

/** Splits "<spoken> <EN>translation</EN>" into its two parts. */
export function extractTranslationTag(text: string): {
  spoken: string;
  translation: string;
} {
  let translation = "";
  let spoken = text;

  const full = [...text.matchAll(EN_TAG_FULL)];
  if (full.length > 0) {
    translation = full.map((m) => m[1].trim()).filter(Boolean).join(" ");
    spoken = text.replace(EN_TAG_FULL, " ");
  } else {
    const open = EN_TAG_OPEN.exec(text);
    if (open) {
      translation = open[1].trim();
      spoken = text.slice(0, open.index);
    }
  }

  spoken = spoken.replace(EN_TAG_STRAY, " ").replace(/[ \t]{2,}/g, " ").trim();
  // The translation must never carry control tags into the caption.
  translation = translation.replace(/\[[a-zA-Z_ ]*?\]/g, "").trim();
  return { spoken, translation };
}

// ── Language heuristic (used only for the fallback path) ────────────────────
const NON_LATIN_LETTER =
  /[\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u1100-\u11FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;
const ANY_LETTER = /\p{L}/gu;

const STOPWORDS: Record<string, string[]> = {
  en: "the a an and is are was were i you he she it we they to of in on for with that this my your me do not have be so but just what how can will".split(" "),
  es: "el la los las un una y es son que de en por con para mi tu me te no lo se su al como pero muy más hola gracias estoy está".split(" "),
  fr: "le la les un une et est sont que de des du en pour avec mon ton je tu il elle nous vous ne pas ce se très mais bonjour merci suis".split(" "),
  pt: "o a os as um uma e é são que de em para com meu seu eu você ele ela nós não se muito mas olá obrigado obrigada estou está".split(" "),
  de: "der die das ein eine und ist sind dass von in für mit mein dein ich du er sie wir nicht sich sehr aber hallo danke bin".split(" "),
  it: "il lo la gli le un una e è sono che di in per con mio tuo io tu lui lei noi non si molto ma ciao grazie sono sto".split(" "),
  id: "yang dan di ke dari ini itu aku kamu dia kami kita tidak sangat tapi halo terima kasih saya adalah untuk dengan".split(" "),
};

/** Best-effort check. Returns true for empty / ambiguous text (so we never over-translate). */
export function isLikelyEnglish(text: string): boolean {
  const plain = text
    .replace(/\[[a-zA-Z_ ]*?\]/g, " ")
    .replace(/\p{Extended_Pictographic}/gu, " ");
  const letters = plain.match(ANY_LETTER);
  if (!letters || letters.length < 2) return true;

  const nonLatin = plain.match(NON_LATIN_LETTER)?.length ?? 0;
  if (nonLatin / letters.length > 0.25) return false;

  const words = plain
    .toLowerCase()
    .split(/[^\p{L}']+/u)
    .filter(Boolean);
  if (words.length < 3) return true;

  const score = (lang: string) =>
    words.reduce((n, w) => n + (STOPWORDS[lang].includes(w) ? 1 : 0), 0);
  const en = score("en");
  let bestOther = 0;
  for (const lang of Object.keys(STOPWORDS)) {
    if (lang !== "en") bestOther = Math.max(bestOther, score(lang));
  }
  return en >= bestOther;
}

/**
 * Builds the caption pair for a finished reply.
 *  - tag present + reply not English  → English on top, spoken text below
 *  - no tag + reply not English       → translate via `translate` (fallback)
 *  - reply is English                 → English only, no second line
 * `translate` may throw/return ""; the caption then just shows the spoken text.
 */
export async function resolveCaptionPair(
  rawReply: string,
  translate?: (text: string) => Promise<string>
): Promise<CaptionPair> {
  const { spoken, translation } = extractTranslationTag(rawReply);

  const norm = (t: string) =>
    t.replace(/\[[a-zA-Z_ ]*?\]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

  // The model's own tag is trusted unless it merely repeats the spoken text
  // (which is what it does when it wrongly tags an English reply).
  const tagIsRealTranslation = !!translation && norm(translation) !== norm(spoken);

  if (!tagIsRealTranslation && isLikelyEnglish(spoken)) {
    return { spoken, captionMain: spoken, captionSub: "" };
  }

  let english = tagIsRealTranslation ? translation : "";
  if (!english && translate) {
    try {
      english = (await translate(spoken.replace(/\[[a-zA-Z_ ]*?\]/g, "").trim())).trim();
    } catch (e) {
      console.error("[bilingualCaption] fallback translation failed", e);
    }
  }

  if (!english) {
    // No translation available: show what she said, nothing underneath.
    return { spoken, captionMain: spoken, captionSub: "" };
  }

  return { spoken, captionMain: english, captionSub: spoken };
}
