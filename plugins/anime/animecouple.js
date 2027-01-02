// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// Anime Couple PP — Random anime couple profile pictures via Andaraz API
import { raraError, raraEmpty, raraGuide, raraNoInput, raraWrap } from "../../src/lib/rara-menu-style.js";
import { mediaResultCard, probeBuffer, probeMedia } from "../../src/lib/rara-media-result.js";
import { fetchAnimeReaction, downloadReaction } from "../../src/lib/rara-anime-reaction.js";

const pluginConfig = {
  name: "animecouple",
  alias: ["animecouple"],
  category: "anime",
  description: "Anime Couple PP — random gambar pp couple anime via Andaraz API",
  usage: ".animecouple",
  example: ".animecouple",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 10,
  energi: 0,
  isEnabled: true,
};

import fs from "node:fs";
import { getAndarazConfig } from "../../src/lib/config/env-loader.js";
const andarazConfig = getAndarazConfig();
const API_KEY = andarazConfig.apikey;
const API_URL = "https://api.andaraz.com/api/randomanime/couples";

async function fetchCouplePP() {
  // 1) Sumber utama: Andaraz API (kalau key ada & server bisa diakses).
  if (API_KEY) {
    try {
      const url = API_URL + "?apikey=" + encodeURIComponent(API_KEY);
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (res.ok) {
        const data = await res.json();
        if (data?.status === "OK" && data.result?.male && data.result?.female) {
          const male = data.result.male;
          const female = data.result.female;
          const [maleRes, femaleRes] = await Promise.all([
            fetch(male, { signal: AbortSignal.timeout(15000) }),
            fetch(female, { signal: AbortSignal.timeout(15000) }),
          ]);
          if (maleRes.ok && femaleRes.ok) {
            const maleBuf = Buffer.from(await maleRes.arrayBuffer());
            const femaleBuf = Buffer.from(await femaleRes.arrayBuffer());
            return { male: maleBuf, female: femaleBuf, maleUrl: male, femaleUrl: female, source: "Andaraz API" };
          }
        }
      }
    } catch (e) {
      console.warn("[AnimeCouple] Andaraz gagal, pakai fallback:", e.message);
    }
  }

  // 2) Fallback: pasangan husbando (cowok) + waifu (cewek) dari Nekos.best.
  try {
    const [maleFetched, femaleFetched] = await Promise.all([
      fetchAnimeReaction({ best: "husbando" }),
      fetchAnimeReaction({ best: "waifu" }),
    ]);
    if (!maleFetched?.url || !femaleFetched?.url) throw new Error("Nekos.best tidak mengembalikan gambar");
    const [maleBuf, femaleBuf] = await Promise.all([
      downloadReaction(maleFetched.url, maleFetched.source),
      downloadReaction(femaleFetched.url, femaleFetched.source),
    ]);
    return {
      male: maleBuf,
      female: femaleBuf,
      maleUrl: maleFetched.url,
      femaleUrl: femaleFetched.url,
      source: "Nekos.best (fallback Andaraz API)",
    };
  } catch (fallbackErr) {
    throw new Error("Andaraz API tidak tersedia & fallback gagal: " + (fallbackErr?.message || fallbackErr));
  }
}


async function dlCard(type, probe, request) {
  try {
    const info = probe.buffer != null ? await probeBuffer(probe.buffer, { mime: probe.mime }) : await probeMedia(probe.url);
    return mediaResultCard({
      header: Array.isArray(pluginConfig.name) ? pluginConfig.name[0] : pluginConfig.name,
      type, request,
      size: info?.size, mime: info?.mime, width: info?.width, height: info?.height, duration: info?.duration,
    });
  } catch { return null; }
}

async function handler(m, { conn, text, args, usedPrefix, command }) {
  try {
    await m.react("🕒");

    const result = await fetchCouplePP();
    const sourceLabel = result.source || "Andaraz API";

    const chat = m.chat || m.key?.remoteJid;
    const maleInfo = raraWrap("Anime Couple PP", [
      "COUPLE ANIME (COWOK)",
      "",
      "Source: " + sourceLabel,
      "Gambar ini untuk PP cowok",
    ], "info");
    const femaleInfo = raraWrap("Anime Couple PP", [
      "COUPLE ANIME (CEWEK)",
      "",
      "Source: " + sourceLabel,
      "Gambar ini untuk PP cewek",
    ], "info");

    // Send male PP
    try {
      const card = await dlCard("gambar", { buffer: result.male }, [["Jenis", "PP Cowok"], ["Pasangan", "Couple Anime"], ["Sumber", sourceLabel]]);
      await conn.sendMessage(chat, {
        image: result.male,
        caption: card ? `${maleInfo}\n\n${card}` : maleInfo,
      }, { quoted: m });
    } catch (e) {
      console.error("[AnimeCouple] male send:", e.message);
    }

    // Small delay to avoid rate limit
    await new Promise((r) => setTimeout(r, 1000));

    // Send female PP
    try {
      const card = await dlCard("gambar", { buffer: result.female }, [["Jenis", "PP Cewek"], ["Pasangan", "Couple Anime"], ["Sumber", sourceLabel]]);
      await conn.sendMessage(chat, {
        image: result.female,
        caption: card ? `${femaleInfo}\n\n${card}` : femaleInfo,
      }, { quoted: m });
    } catch (e) {
      console.error("[AnimeCouple] female send:", e.message);
      // Fallback: send URLs
      return m.reply(raraWrap("Anime Couple PP", [
        "Gagal kirim gambar, ini link-nya:",
        "",
        "Cowok: " + result.maleUrl,
        "Cewek: " + result.femaleUrl,
      ], "warn"));
    }
  } catch (e) {
    console.error("[AnimeCouple]", e);
    m.reply(raraWrap("Anime Couple PP", [
      "Error: " + e.message,
      "",
      "Kemungkinan penyebab:",
      "1. API Andaraz sedang maintenance",
      "2. Koneksi timeout",
      "3. Gambar gagal didownload",
    ], "warn"));
  }
}

export { pluginConfig as config, handler };
