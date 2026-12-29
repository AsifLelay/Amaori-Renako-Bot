// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// Command: .alldl4 (alias: alldownloader4, allv4, adl4, all4)
// All Downloader V4 — engine NixDL (nixdl-5-1.vercel.app, resolver publik
// 22 platform dengan fallback chain upstream ala v3, tapi satu pintu API).
// V1/V2/V3 gak disentuh sama sekali.

import axios from "axios";
import { resolveDl, chooseMedia, fetchMediaBuffer } from "../../src/scraper/dl-engine.js";
import { raraWrap, raraGuide, toSC } from "../../src/lib/rara-menu-style.js";
import { mediaResultCard, probeBuffer, probeMedia } from "../../src/lib/rara-media-result.js";
// kartu info media (batch download) — helper ringkas, best-effort tak pernah ganggu kirim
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


// Caption builder LOKAL (bukan shared lib — owner: tiap fitur punya sendiri, 14 Sep 2026)
function mediaCaption({
  platformIcon = "📥",
  platformName = "Download",
  title, author, authorHandle, duration, uploadDate,
  views, likes, comments, shares, downloads, subscribers,
  description, format, method,
} = {}) {
  const lines = [];
  if (title) lines.push(`Title: ${String(title).slice(0, 80)}`);
  let authorStr = "";
  if (author && authorHandle) authorStr = `${author} (@${authorHandle})`;
  else if (author) authorStr = String(author);
  else if (authorHandle) authorStr = `@${authorHandle}`;
  if (authorStr) lines.push(`Author: ${authorStr}`);
  if (duration) lines.push(`Duration: ${String(duration)}`);
  if (uploadDate) lines.push(`Upload: ${String(uploadDate)}`);
  if (views) lines.push(`Views: ${String(views)}`);
  if (likes) lines.push(`Likes: ${String(likes)}`);
  if (comments) lines.push(`Comments: ${String(comments)}`);
  if (shares) lines.push(`Shares: ${String(shares)}`);
  if (downloads) lines.push(`Downloads: ${String(downloads)}`);
  if (subscribers) lines.push(`Subs: ${String(subscribers)}`);
  if (description && String(description).trim()) {
    lines.push(`Desc: ${String(description).trim().slice(0, 120)}`);
  }
  if (format) lines.push(`Format: ${format}`);
  if (method) lines.push(`Source: ${method}`);
  return lines.join("\n");
}


const NIXDL_BASE = "https://nixdl-5-1.vercel.app";

const pluginConfig = {
  name: "alldownloaderv4",
  alias: ["alldl4", "alldownloader4", "allv4", "adl4", "all4"],
  category: "download",
  description: "Universal downloader v4 engine NixDL — 22 platform (YouTube, TikTok, IG, FB, X, Spotify, SoundCloud, Douyin, dll), batch multi-link",
  usage: ".alldl4 <url> — download otomatis\n.alldl4 <url1> <url2> ... — batch (max 5)\n.alldl4 platforms — daftar 22 platform",
  example: ".alldl4 https://www.tiktok.com/@xxx/video/xxx\n.alldl4 https://youtu.be/xxx\n.alldl4 https://open.spotify.com/track/xxx",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 10,
  energi: 2,
  isEnabled: true,
};

// ── 22 platform NixDL + deteksi dari hostname ──
const PLATFORMS = [
  { id: "youtube",    name: "YouTube",     icon: "▶️", host: /(?:^|\.)(?:youtube\.com|youtu\.be|music\.youtube\.com)/ },
  { id: "tiktok",     name: "TikTok",      icon: "🎵", host: /(?:^|\.)(?:tiktok\.com)$/ },
  { id: "instagram",  name: "Instagram",   icon: "📸", host: /(?:^|\.)(?:instagram\.com|instagr\.am|ddinstagram\.com)/ },
  { id: "facebook",   name: "Facebook",    icon: "👥", host: /(?:^|\.)(?:facebook\.com|fb\.watch|fb\.com)/ },
  { id: "twitter",    name: "X / Twitter", icon: "🐦", host: /(?:^|\.)(?:twitter\.com|x\.com)/ },
  { id: "pinterest",  name: "Pinterest",   icon: "📌", host: /(?:^|\.)(?:pinterest\.[a-z.]+|pin\.it)/ },
  { id: "reddit",     name: "Reddit",      icon: "👽", host: /(?:^|\.)(?:reddit\.com|redd\.it)/ },
  { id: "snapchat",   name: "Snapchat",    icon: "👻", host: /(?:^|\.)snapchat\.com/ },
  { id: "vimeo",      name: "Vimeo",       icon: "🎬", host: /(?:^|\.)vimeo\.com/ },
  { id: "streamable", name: "Streamable",  icon: "📼", host: /(?:^|\.)streamable\.com/ },
  { id: "threads",    name: "Threads",     icon: "🧵", host: /(?:^|\.)(?:threads\.net|threads\.com)/ },
  { id: "soundcloud", name: "SoundCloud",  icon: "☁️", host: /(?:^|\.)(?:soundcloud\.com|snd\.sc)/ },
  { id: "spotify",    name: "Spotify",     icon: "🟢", host: /(?:^|\.)(?:spotify\.com|spoto\.link)/ },
  { id: "bilibili",   name: "Bilibili",    icon: "📺", host: /(?:^|\.)(?:bilibili\.com|b23\.tv)/ },
  { id: "capcut",     name: "CapCut",      icon: "✂️", host: /(?:^|\.)capcut\.com/ },
  { id: "douyin",     name: "Douyin",      icon: "🎵", host: /(?:^|\.)douyin\.com/ },
  { id: "likee",      name: "Likee",       icon: "👍", host: /(?:^|\.)likee\.(?:video|in)/ },
  { id: "snackvideo", name: "SnackVideo",  icon: "🍿", host: /(?:^|\.)snackvideo\.com/ },
  { id: "rednote",    name: "RedNote / XHS", icon: "📕", host: /(?:^|\.)(?:xiaohongshu\.com|xhslink\.com)/ },
  { id: "videy",      name: "Videy",       icon: "🎥", host: /(?:^|\.)videy\.tv/ },
  { id: "cocofun",    name: "CocoFun",     icon: "🥳", host: /(?:^|\.)cocofun\.com/ },
];

function detectPlatform(url) {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return PLATFORMS.find((p) => p.host.test(host)) || null;
}

function safeName(title, ext) {
  const base = (title || "nixdl-media")
    .replace(/[\\/:*?"<>|\n\r]/g, "")
    .trim()
    .slice(0, 60) || "nixdl-media";
  return `${base}.${ext}`;
}

// ── panggil resolver NixDL ──
async function nixdlResolve(providerId, url) {
  const res = await axios.get(`${NIXDL_BASE}/api/download`, {
    params: { provider: providerId, url },
    timeout: 55000, // resolver publik lambat pas cold start
    validateStatus: () => true,
  });
  const data = res.data;
  if (!data || data.ok !== true || !Array.isArray(data.formats) || !data.formats.length) {
    throw new Error(data?.error || "NixDL gak nemu media yang bisa diunduh");
  }
  return data;
}

// pilih format terbaik: video dulu (urutan API = kualitas tertinggi duluan), sisanya audio
function pickFormat(formats) {
  const video = formats.find((f) => f?.url && /video|mp4/i.test(`${f.type} ${f.mime} ${f.url}`));
  const audio = formats.find((f) => f?.url && /audio|mp3|m4a|opus|flac/i.test(`${f.type} ${f.mime} ${f.url}`));
  return video || audio || formats.find((f) => f?.url);
}

// type media buat dikirim ke WA
function mediaType(format) {
  const t = `${format?.type || ""} ${format?.mime || ""} ${format?.url || ""}`.toLowerCase();
  if (/audio|mp3|m4a|opus|flac|wav/.test(t)) return "audio";
  if (/image|jpg|jpeg|png|webp/.test(t)) return "image";
  return "video";
}

// download file lewat proxy NixDL (/api/file) — biar link yang IP-locked
// (googlevideo dll) atau ada hotlink-protection tetap bisa diambil.
async function nixdlFetchFile(mediaUrl, filename, type) {
  const res = await axios.get(`${NIXDL_BASE}/api/file`, {
    params: { url: mediaUrl, filename, ...(type ? { type } : {}) },
    responseType: "arraybuffer",
    timeout: 120000,
    validateStatus: () => true,
  });
  if (res.status !== 200) {
    throw new Error(`Proxy file NixDL HTTP ${res.status}`);
  }
  return Buffer.from(res.data);
}

async function sendMedia(sock, m, { buffer, type, filename, title, caption }) {
  // kartu info media (batch download)
  const card = await dlCard(type === "audio" ? "audio" : type === "image" ? "gambar" : "video", { buffer: buffer }, [["Judul", String(title || "media").slice(0, 40)]]);
  if (type === "audio") {
    await sock.sendMessage(m.chat, {
      audio: buffer, mimetype: "audio/mpeg", ptt: false,
      fileName: filename || `${safeName(title, "mp3")}`,
    }, { quoted: m });
    // kartu teks setelah audio (audio gak bisa caption)
    if (card) await m.reply(card);
  } else if (type === "image") {
    await sock.sendMessage(m.chat, { image: buffer, caption: card || caption || undefined }, { quoted: m });
  } else if (buffer.length > 16 * 1024 * 1024) {
    await sock.sendMessage(m.chat, { document: buffer, mimetype: "video/mp4", fileName: filename || `${safeName(title, "mp4")}`, caption: card || caption || undefined }, { quoted: m });
  } else {
    await sock.sendMessage(m.chat, { video: buffer, caption: card || caption || undefined, mimetype: "video/mp4" }, { quoted: m });
  }
}

async function handler(m, { sock, args }) {
  const first = (args[0] || "").toLowerCase();

  // guide
  if (!args.length) {
    return m.reply(
      raraGuide(
        "alldl4",
        "Universal downloader v4 — engine NixDL, 22 platform, auto-detect dari link",
        `${m.command || ".alldl4"} https://vt.tiktok.com/xxx\n${m.command || ".alldl4"} link1 link2 (batch max 5)\n${m.command || ".alldl4"} platforms`,
        "V1 .alldl / V2 .alldownloader / V3 .morialldownloader tetep ada, gak diganti."
      )
    );
  }

  // daftar platform
  if (first === "platforms" || first === "list" || first === "site") {
    const lines = PLATFORMS.map((p) => `${p.icon} ${p.name} — ${p.id}`).join("\n");
    return m.reply(raraWrap("All Downloader V4 — NixDL", `22 platform didukung:\n\n${lines}`));
  }

  // kumpulin semua URL dari args (batch)
  const urls = args.filter((a) => /^https?:\/\//i.test(a)).slice(0, 5);
  if (!urls.length) {
    await m.react("❗");
    return m.reply(raraGuide("alldl4", "Link-nya gak kebaca — masukkan URL lengkap diawali http:// atau https://", `${m.command || ".alldl4"} https://vt.tiktok.com/xxx`));
  }

  await m.react("🕒");

  let ok = 0, fail = 0;
  const errors = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const progress = urls.length > 1 ? `[${i + 1}/${urls.length}] ` : "";

    try {
      const platform = detectPlatform(url) || { id: "generic", name: "Media", icon: "📦" };

      // resolve via engine terpadu (IkyyXD / NixDL / TikWM / fxtwitter / Mori / SoundCloud / yt-dlp)
      const resolved = await resolveDl(url);
      const hasVideo = resolved.medias.some((x) => x.type === "video");
      const hasAudio = resolved.medias.some((x) => x.type === "audio");
      const hasImage = resolved.medias.some((x) => x.type === "image");
      const cleanText = String(m.text || "").replace(/https?:\/\/\S+/gi, " ");
      const wantType = /\b(audio|mp3|musik|music|lagu)\b/i.test(cleanText)
        ? "audio"
        : /\b(image|img|foto|gambar|photo)\b/i.test(cleanText)
          ? "image"
          : hasVideo ? "video" : hasAudio ? "audio" : hasImage ? "image" : "video";
      const picked = chooseMedia(resolved, { type: wantType, quality: 1080, maxBytes: 90 * 1024 * 1024 });
      if (!picked) throw new Error("gak ada format media yang bisa diunduh");
      const fetched = await fetchMediaBuffer(picked, { maxBytes: 95 * 1024 * 1024 });
      const buffer = fetched.buffer;
      if (!buffer?.length || buffer.length < 1024) throw new Error("file yang diunduh gak valid");
      const type = fetched.type === "image" ? "image" : fetched.type === "audio" ? "audio" : "video";
      const ext = type === "audio" ? "mp3" : type === "image" ? "jpg" : "mp4";
      const filename = safeName(resolved.title, ext);

      const cap = mediaCaption({
        platformIcon: platform.icon,
        platformName: platform.name,
        title: resolved.title,
        author: resolved.author || "",
        format: `${(picked.quality || "Media").toString().slice(0, 30)}`,
        method: resolved.source || "v4",
      });

      await sendMedia(sock, m, { buffer, type, filename, title: resolved.title, caption: cap });
      ok++;
    } catch (e) {
      fail++;
      errors.push(`${progress}${(e?.message || "gagal").slice(0, 120)}`);
    }
  }

  if (urls.length > 1 && fail) {
    await m.react(fail && !ok ? "❌" : "🐣");
    return m.reply(
      raraWrap(
        "All Downloader V4",
        `Berhasil ${ok}/${urls.length} link.` + (errors.length ? `\n\nGagal:\n${errors.join("\n")}` : "")
      )
    );
  }

  if (!ok) {
    await m.react("❌");
    return m.reply(raraWrap("All Downloader V4", `Gagal: ${errors[0] || "link gak bisa diproses"}\n\nCoba ulang beberapa detik lagi (resolver publik kadang cold start), atau pakai .alldl / .alldownloader / .morialldl sebagai alternatif.`));
  }

  await m.react("🐣");
}

export { pluginConfig as config, handler };
