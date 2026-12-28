// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// rara-anime-reaction.js — pengambil reaction GIF/image anime.
// Sumber utama: nekos.best (wajib User-Agent bot, UA browser → 403) dan
// nekos.life untuk kategori gambar yang tidak ada di nekos.best.
// waifu.pics sudah mati (DNS ENOTFOUND), jadi tidak dipakai lagi.
import axios from "axios";

export const NEKOS_BEST_UA = "RaraBot/1.0 (https://github.com/AsifLelay)";
export const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

const BEST_VALID = new Set([
  "lurk", "shoot", "sleep", "clap", "shrug", "stare", "wave", "poke", "confused",
  "smile", "peck", "wink", "sip", "blush", "smug", "tickle", "yeet", "think",
  "highfive", "feed", "wag", "bite", "teehee", "shocked", "bleh", "bored", "nom",
  "nya", "yawn", "facepalm", "cuddle", "kick", "happy", "carry", "hug", "kabedon",
  "baka", "bonk", "pat", "angry", "spin", "shake", "run", "nod", "nope", "kiss",
  "dance", "punch", "handshake", "slap", "cry", "lappillow", "pout", "blowkiss",
  "handhold", "salute", "thumbsup", "laugh", "tableflip", "neko", "waifu",
  "husbando", "kitsune",
]);

// Kategori lama/waifu.pics yang tidak ada di nekos.best → padanan terdekat.
const BEST_ALIAS = {
  bully: "bonk",
  lick: "nom",
  cringe: "facepalm",
  glomp: "hug",
  kill: "shoot",
  awoo: "kitsune",
  megumin: "waifu",
  shinobu: "waifu",
  spank: "slap",
  foxgirl: "kitsune",
  fox_girl: "kitsune",
};

const LIFE_CATS = new Set([
  "feed", "fox_girl", "gecg", "goose", "lizard", "meow", "woof", "avatar",
  "wallpaper", "8ball", "waifu", "neko",
]);

/** Ambil satu URL dari nekos.best (butuh UA bot). */
export async function fetchNekosBest(category) {
  let cat = String(category || "").toLowerCase().trim();
  if (!BEST_VALID.has(cat)) cat = BEST_ALIAS[cat] || "";
  if (!cat || !BEST_VALID.has(cat)) return null;
  try {
    const res = await axios.get(`https://nekos.best/api/v2/${cat}`, {
      timeout: 12000,
      headers: { "User-Agent": NEKOS_BEST_UA, Accept: "application/json" },
    });
    const url = res.data?.results?.[0]?.url || res.data?.url || "";
    return url ? { url, source: "nekos.best" } : null;
  } catch {
    return null;
  }
}

/** Ambil satu URL dari nekos.life. */
export async function fetchNekosLife(category) {
  const cat = String(category || "").toLowerCase().trim();
  if (!LIFE_CATS.has(cat)) return null;
  try {
    const res = await axios.get(`https://nekos.life/api/v2/img/${cat}`, {
      timeout: 12000,
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
    });
    const url = res.data?.url || "";
    return url ? { url, source: "nekos.life" } : null;
  } catch {
    return null;
  }
}

/**
 * Cari reaction dari beberapa kandidat berurutan.
 * Contoh: fetchAnimeReaction({ best: "hug" })
 *         fetchAnimeReaction({ life: "fox_girl", fallbackBest: "kitsune" })
 */
export async function fetchAnimeReaction({ best, life, fallbackBest, fallbackLife } = {}) {
  const attempts = [];
  if (best) {
    const mapped = BEST_VALID.has(String(best).toLowerCase()) ? String(best).toLowerCase() : (BEST_ALIAS[String(best).toLowerCase()] || "");
    if (mapped && BEST_VALID.has(mapped)) attempts.push({ kind: "best", cat: mapped });
  }
  if (life && LIFE_CATS.has(String(life).toLowerCase())) attempts.push({ kind: "life", cat: String(life).toLowerCase() });
  if (fallbackBest) {
    const mapped = BEST_VALID.has(String(fallbackBest).toLowerCase()) ? String(fallbackBest).toLowerCase() : (BEST_ALIAS[String(fallbackBest).toLowerCase()] || "");
    if (mapped && BEST_VALID.has(mapped)) attempts.push({ kind: "best", cat: mapped });
  }
  if (fallbackLife && LIFE_CATS.has(String(fallbackLife).toLowerCase())) attempts.push({ kind: "life", cat: String(fallbackLife).toLowerCase() });

  const seen = new Set();
  for (const a of attempts) {
    const key = `${a.kind}:${a.cat}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const result = a.kind === "best" ? await fetchNekosBest(a.cat) : await fetchNekosLife(a.cat);
    if (result?.url) return result;
  }
  return null;
}

/** Download buffer reaction; UA dipilih sesuai host (nekos.best wajib UA bot). */
export async function downloadReaction(url, source = "") {
  const preferBot = source === "nekos.best" || /nekos\.best/i.test(String(url));
  const uas = preferBot ? [NEKOS_BEST_UA, BROWSER_UA] : [BROWSER_UA, NEKOS_BEST_UA];
  let lastErr;
  for (const ua of uas) {
    try {
      const res = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 25000,
        headers: { "User-Agent": ua },
      });
      if (res.data && res.data.byteLength > 0) return Buffer.from(res.data);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Gagal mengunduh reaction");
}
