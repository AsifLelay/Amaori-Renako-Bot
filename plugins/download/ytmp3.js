// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// ytmp3.js — Download audio YouTube
// Primary: IkyyXD /download/ytmp3 → resolver terpadu (dl-engine) + konversi MP3 via ffmpeg
import axios from "axios";
import { resolveDl, chooseMedia, fetchMediaBuffer } from "../../src/scraper/dl-engine.js";
import { raraGuide, raraSalah, raraBerhasil, raraGagal } from "../../src/lib/rara-menu-style.js";
import { sendUsageCard } from "../../src/lib/rara-menu-card.js";
import { tiktokCaption } from "../../src/lib/rara-tiktok-format.js";
import { mediaResultCard, probeBuffer, probeMedia } from "../../src/lib/rara-media-result.js";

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

const pluginConfig = {
  name: "ytmp3",
  alias: ["ytmp3"],
  category: "download",
  description: "Download audio YouTube",
  usage: ".ytmp3 <url>",
  example: ".ytmp3 https://youtube.com/watch?v=xxx",
  cooldown: 20, energi: 2, isEnabled: true,
};

const IKYY = "https://api.ikyyxd.my.id";

async function getAudioBuffer(url) {
  // Method 1: IkyyXD ytmp3
  try {
    const { data } = await axios.get(`${IKYY}/download/ytmp3`, {
      params: { url },
      timeout: 35000,
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36" },
    });
    if (data?.status && data?.result) {
      const r = data.result;
      const dl = r.audio?.url || r.download_url || r.url;
      if (dl) {
        try {
          const fetched = await fetchMediaBuffer(
            { url: dl, type: "audio", ext: "mp3", needsConvert: !/\.mp3(\?|$)/i.test(dl) },
            { maxBytes: 95 * 1024 * 1024 }
          );
          if (fetched?.buffer?.length) {
            return { buffer: fetched.buffer, title: r.title || "YouTube Audio", method: "IkyyXD", thumbnail: r.thumbnail, duration: r.duration };
          }
        } catch (e) {
          console.error("[ytmp3.js] IkyyXD fetch:", e.message);
        }
      }
    }
  } catch (e) { console.error("[ytmp3.js] IkyyXD:", e.message); }

  // Method 2: resolver terpadu (IkyyXD AIO → NixDL → yt-dlp)
  const resolved = await resolveDl(url);
  const picked = chooseMedia(resolved, { type: "audio", maxBytes: 95 * 1024 * 1024 });
  if (!picked) throw new Error("Audio tidak ditemukan");
  const fetched = await fetchMediaBuffer(picked, { maxBytes: 95 * 1024 * 1024 });
  if (!fetched?.buffer?.length) throw new Error("Buffer audio kosong");
  return {
    buffer: fetched.buffer,
    title: resolved.title || "YouTube Audio",
    method: resolved.source || "AIO",
    thumbnail: resolved.thumbnail,
    duration: resolved.duration,
  };
}

async function handler(m, { sock }) {
  const url = m.text?.trim();
  if (!url) {
    return m.reply(raraGuide("ytmp3", {
      kaomoji: "₍ᐢ. ̫ .ᐢ₎",
      sapaan: "konversi video youtube jadi mp3? gas! (◕ᴗ◕✿)",
      cara: "tempel link youtubenya sesudah command",
      contoh: `${m.prefix}${m.command || "ytmp3"} https://youtu.be/xxx`,
      note: "nanti bot unduh langsung audionya dari video tersebut",
      spec: ["⚡ energi 2", "⏱ 20dtk", "🎁 gratis"],
    }));
  }
  if (!url.includes("youtube.com") && !url.includes("youtu.be")) {
    return await sendUsageCard(sock, m, raraSalah("ytmp3", {
      kaomoji: "(｡•́︿•̀｡)",
      pesan: "linknya kok bukan dari youtube kak? ulangi yang bener ya~",
      contoh: `${m.prefix}${m.command || "ytmp3"} link youtube`,
    }), { name: "ytmp3" });
  }

  try {
    await m.react("🕒");
    const result = await getAudioBuffer(url);

    let ytMeta = {};
    try {
      const { data: oe } = await axios.get(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, { timeout: 8000 });
      ytMeta = { author: oe?.author_name, thumbnail: result.thumbnail || oe?.thumbnail_url };
    } catch {}

    const caption = tiktokCaption({
      header: "YouTube Downloader",
      title: result.title || "YouTube Audio",
      uploader: ytMeta.author || null,
      duration: result.duration || null,
      download: "MP3",
    });

    await m.react("🐣");
    await sock.sendMessage(m.chat, {
      audio: result.buffer, mimetype: "audio/mpeg", ptt: false,
      fileName: `${String(result.title || "audio").replace(/[^\w\s-]/g, "").trim().slice(0, 40) || "audio"}.mp3`,
      contextInfo: { externalAdReply: { title: result.title || "YouTube MP3", body: "Rara AI Downloader", thumbnailUrl: ytMeta.thumbnail, sourceUrl: url } },
    }, { quoted: m });
    const ytAudCard = await dlCard("audio", { buffer: result.buffer, mime: "audio/mpeg" }, [["Judul", (result.title || "audio").slice(0, 40)]]);
    if (ytAudCard) await m.reply(ytAudCard);
    await m.reply(caption);
  } catch (err) {
    console.error("[YTMP3]", err?.message || err);
    await m.react("❌");
    m.reply(raraGagal("YTmp3"));
  }
}

export { pluginConfig as config, handler };
