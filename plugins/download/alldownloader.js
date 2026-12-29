// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
/**
 * Nama Plugin: AllDownloader (Omnify AIO) — keluarga v2 dari .alldl
 *           (cmd beda: .alldownloader / .alldl2 — .alldl lama TETAP ada)
 * Pembuat Code: Aizat
 * Fitur: Universal downloader — 1 fitur support SEMUA platform downloader.
 *        Rantai resolve: Omnify AIO (30+ platform, multi-format + ukuran)
 *        → Valore DL (dl.valore.web.id — TikTok multi-kualitas hidup di
 *        sini, extractor Omnify utk TikTok lagi mati; ditambah 2026-09-06
 *        request owner "multi downloader masih ada") → rantai internal
 *        bot (IkyyXD → builtin AIO → Haidar) buat sisanya (X/Pinterest/dll).
 *
 * Flow:
 *   1. User: .alldownloader <url>
 *   2. Bot: resolve link → tampilin daftar format beneran (nomor + label + ukuran)
 *   3. User: .alldownloader <nomor> (atau keyword hd/video/audio/foto)
 *   4. Bot: download & kirim media sesuai pilihan
 *   Langsung: .alldownloader <url> <nomor/keyword> → tanpa nanya
 *
 * Support: YouTube, TikTok, Instagram, Facebook, Spotify, SoundCloud,
 *   CapCut, Threads, Vimeo, Dailymotion, dll — TikTok via Valore DL,
 *   X/Pinterest/dll via rantai internal.
 */

import { runAllDlFallback } from "../../src/lib/alldl-fallback.js";
import axios from "axios";
import { resolveDl, fetchMediaBuffer } from "../../src/scraper/dl-engine.js";
import { mediaPreviewCard } from "../../src/lib/rara-media-card.js";
import { tiktokCaption } from "../../src/lib/rara-tiktok-format.js";
import { offerConvert } from "../../src/lib/rara-convert.js";
import {
  raraError, raraGuide, raraBerhasil, raraGagal, raraGangguan,
  toSC, bracketBox, tipText,
} from "../../src/lib/rara-menu-style.js";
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

const pluginConfig = {
  name: "alldownloader",
  // Alias dibedain biar gak kecampur sama .alldl/.dl/.download yang udah ada
  // (request owner 2026-09-06: jgn hapus yg lama, cukup bedain nama/alias)
  alias: ["alldownloader", "alldl2"],
  category: "download",
  description: "Universal downloader semua platform — 1 link, daftar format asli (Omnify AIO) + fallback rantai internal",
  usage: ".alldownloader <url> — lalu pilih nomor format\n.alldownloader <url> <nomor/keyword> — langsung proses\n.alldownloader health — cek server backend",
  example: ".alldownloader https://youtu.be/xxx\n.alldownloader https://open.spotify.com/track/xxx audio",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 10,
  energi: 2,
  isEnabled: true,
};

// === Session: simpan hasil resolve user sementara ===
const adlSessions = new Map();
const SESSION_TIMEOUT = 3 * 60 * 1000; // 3 menit

// === Tampilan platform ===
const PLATFORM_STYLE = {
  youtube:    { name: "YouTube",    icon: "▶️" },
  tiktok:     { name: "TikTok",     icon: "🎵" },
  douyin:     { name: "Douyin",     icon: "🎵" },
  instagram:  { name: "Instagram",  icon: "📸" },
  facebook:   { name: "Facebook",   icon: "👥" },
  twitter:    { name: "Twitter/X",  icon: "🐦" },
  x:          { name: "Twitter/X",  icon: "🐦" },
  pinterest:  { name: "Pinterest",  icon: "📌" },
  threads:    { name: "Threads",    icon: "🧵" },
  reddit:     { name: "Reddit",     icon: "🤖" },
  capcut:     { name: "CapCut",     icon: "✂️" },
  soundcloud: { name: "SoundCloud", icon: "☁️" },
  spotify:    { name: "Spotify",    icon: "🟢" },
  vimeo:      { name: "Vimeo",      icon: "🎥" },
  dailymotion:{ name: "Dailymotion",icon: "🎬" },
  snackvideo: { name: "SnackVideo", icon: "🍿" },
  likee:      { name: "Likee",      icon: "💫" },
  generic:     { name: "Media",      icon: "🌐" },
};

function platformStyle(key) {
  return PLATFORM_STYLE[String(key || "").toLowerCase()] || PLATFORM_STYLE.generic;
}

// === Keyword shortcut → tipe pilihan ===
const KEYWORD_MAP = {
  hd: "video", video: "video", vid: "video", vidio: "video", mp4: "video",
  audio: "audio", mp3: "audio", musik: "audio", music: "audio", lagu: "audio",
  image: "image", img: "image", foto: "image", gambar: "image",
};

// === Builder daftar opsi dari hasil Omnify ===
function buildOmnifyOptions(data) {
  const options = [];
  const fmts = Array.isArray(data?.formats) ? data.formats : [];

  // Video formats — urut resolusi kecil→besar biar nomor 1 = paling ringan,
  // tapi label tetap jelas. Skip format watermark kalau ada versi no-wm.
  const noWm = fmts.filter((f) => f.type === "video" && !f.hasWatermark);
  const videoFmts = (noWm.length ? noWm : fmts.filter((f) => f.type === "video"))
    .slice()
    .sort((a, b) => (a.sizeBytes || 0) - (b.sizeBytes || 0));

  for (const f of videoFmts.slice(0, 6)) {
    options.push({
      type: "video",
      label: `${f.label || f.quality || "Video"}${f.size ? ` — ${f.size}` : ""}`,
      url: f.url,
      ext: (f.ext || "mp4").toLowerCase(),
    });
  }
  if (!options.length && data?.videoUrl) {
    options.push({ type: "video", label: "Video" + (data.hdVideoUrl ? " SD" : ""), url: data.videoUrl, ext: "mp4" });
    if (data.hdVideoUrl) options.push({ type: "video", label: "Video HD", url: data.hdVideoUrl, ext: "mp4" });
  }

  // Audio
  const audioFmt = fmts.find((f) => f.type === "audio");
  if (audioFmt?.url) {
    options.push({ type: "audio", label: audioFmt.label || "Audio MP3", url: audioFmt.url, ext: (audioFmt.ext || "mp3").toLowerCase() });
  } else if (data?.audioUrl) {
    options.push({ type: "audio", label: "Audio MP3", url: data.audioUrl, ext: "mp3" });
  } else if (data?.music?.playUrl) {
    options.push({ type: "audio", label: `Audio — ${data.music.title || "MP3"}`, url: data.music.playUrl, ext: "mp3" });
  }

  // Images (kumpulan foto / thumbnail)
  if (Array.isArray(data?.images) && data.images.length > 0) {
    options.push({
      type: "image",
      label: `Semua Foto (${data.images.length} gambar)`,
      urls: data.images.slice(0, 10),
      ext: "jpg",
    });
  } else if (data?.type === "image") {
    const coverFmt = fmts.find((f) => f.type === "image");
    if (coverFmt?.url) {
      options.push({ type: "image", label: coverFmt.label || "Foto", urls: [coverFmt.url], ext: (coverFmt.ext || "jpg").toLowerCase() });
    }
  }

  return options;
}

// === Builder daftar opsi dari resolver terpadu (dl-engine) ===
function fmtBytes(n) {
  const v = Number(n) || 0;
  if (!v) return "";
  if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(v / 1024))} KB`;
}

async function internalResolve(url) {
  const r = await resolveDl(url);
  const qnum = (m) => {
    const mm = String(m.quality || "").match(/(\d{3,4})p/i);
    return mm ? parseInt(mm[1], 10) : 0;
  };
  const options = [];
  const videos = r.medias.filter((m) => m.type === "video").sort((a, b) => qnum(b) - qnum(a));
  const audios = r.medias.filter((m) => m.type === "audio");
  const images = r.medias.filter((m) => m.type === "image");
  const seen = new Set();
  for (const m of videos) {
    const key = `v|${m.quality}|${m.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({
      type: "video",
      label: `Video ${m.quality || "HD"}${m.estSize ? ` — ${fmtBytes(m.estSize)}` : ""}`,
      url: m.url,
      ext: "mp4",
      media: m,
    });
  }
  for (const m of audios) {
    const key = `a|${m.quality}|${m.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const qLabel = m.quality && !/^audio(\s+mp3)?$/i.test(String(m.quality).trim()) ? `Audio ${m.quality}` : "Audio MP3";
    options.push({
      type: "audio",
      label: `${qLabel}${m.estSize ? ` — ${fmtBytes(m.estSize)}` : ""}`,
      url: m.url,
      ext: "mp3",
      media: m,
    });
  }
  if (!audios.length && videos.length) {
    const v0 = videos.find((v) => v.hasAudio || v.needsMerge) || videos[0];
    options.push({
      type: "audio",
      label: "Audio MP3 (dari video)",
      url: v0.url,
      ext: "mp3",
      media: { ...v0, type: "audio", toAudio: true },
    });
  }
  if (images.length > 1) {
    options.push({
      type: "image",
      label: `Semua Foto (${images.length} gambar)`,
      urls: images.map((m) => m.url),
      ext: "jpg",
    });
  } else if (images.length === 1) {
    options.push({ type: "image", label: "Foto", url: images[0].url, urls: [images[0].url], ext: "jpg", media: images[0] });
  }
  if (!options.length) return null;
  return {
    source: r.source || "AIO",
    platform: r.platform || "generic",
    options,
    meta: {
      title: r.title || "",
      thumbnail: r.thumbnail || "",
      cover: r.thumbnail || "",
      author: r.author || null,
      authorHandle: r.authorHandle || null,
      duration: r.duration || null,
      views: r.views || null,
      likes: r.likes || null,
      description: r.description || null,
    },
  };
}

// === Download buffer ===
async function downloadBuffer(url, maxSizeMB = 100) {
  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 120000,
    maxContentLength: maxSizeMB * 1024 * 1024,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
    },
  });
  return Buffer.from(response.data);
}

// === Kirim media sesuai pilihan ===
async function sendMedia(sock, m, session, opt, meta) {
  const style = platformStyle(session.platform);
  const title = meta.title || session.title || "Downloaded";
  const ctxInfo = mediaPreviewCard({
    title,
    body: `${style.name} • ${opt.type === "audio" ? "Audio" : opt.type === "image" ? "Image" : "Video"}`,
    sourceUrl: session.url,
    thumbnailUrl: meta.cover || meta.thumbnail || "",
  });
  // format owner 19 Sep — disamakan ke semua downloader
  const caption = tiktokCaption({
    header: `${style.name} Downloader`,
    title,
    uploader: meta.author || null,
    username: meta.authorHandle || null,
    duration: meta.duration || null,
    views: meta.views || null,
    likes: meta.likes || null,
    download: opt.label,
  });

  // kartu info media (batch download)
  const card = await dlCard(opt.type === "audio" ? "audio" : opt.type === "image" ? "gambar" : "video", opt.buffer ? { buffer: opt.buffer } : { url: opt.url }, [["Judul", String(title).slice(0, 40)], ["Kualitas", opt.label || "-"]]);
  if (opt.type === "audio") {
    await sock.sendMessage(
      m.chat,
      {
        audio: opt.buffer,
        mimetype: "audio/mpeg",
        fileName: String(title).replace(/[^\w\s-]/g, "").trim().slice(0, 40) + ".mp3",
        contextInfo: ctxInfo,
      },
      { quoted: m }
    );
    // kartu teks setelah audio (audio gak bisa caption)
    if (card) await m.reply(card);
  } else if (opt.type === "image") {
    const urls = opt.urls?.length ? opt.urls : [opt.url];
    for (let i = 0; i < urls.length; i++) {
      try {
        const buf = await downloadBuffer(urls[i], 30);
        await sock.sendMessage(
          m.chat,
          {
            image: buf,
            caption: i === 0 ? (card || caption) : undefined,
            contextInfo: ctxInfo,
          },
          { quoted: m }
        );
      } catch {}
    }
  } else {
    if (opt.buffer.length > 16 * 1024 * 1024) {
      await sock.sendMessage(
        m.chat,
        {
          document: opt.buffer,
          mimetype: "video/mp4",
          fileName: (String(title).replace(/[^\w\s-]/g, "").trim().slice(0, 40) || "video") + ".mp4",
          caption: (card || caption),
          contextInfo: ctxInfo,
        },
        { quoted: m }
      );
    } else {
      await sock.sendMessage(
        m.chat,
        {
          video: opt.buffer,
          caption: (card || caption),
          contextInfo: ctxInfo,
        },
        { quoted: m }
      );
    }
    await offerConvert(sock, m, {
      buffer: opt.buffer,
      type: "video",
      platform: style.name,
      title,
      sourceUrl: session.url,
    });
  }
}

// === Proses download + kirim dari session aktif ===
async function runDownload(sock, m, session, opt) {
  const style = platformStyle(session.platform);
  await m.react("⏬");

  const progressMsg = await m.reply(
    bracketBox(style.icon, `${toSC("Downloading")} — ${toSC(style.name)}`, [
      `${toSC("Format")}: ${opt.label}`,
      `🕒 ${toSC("Sedang diproses...")}`,
    ])
  );

  // Image multi-foto ditangani langsung di sendMedia (tanpa buffer awal)
  if (opt.type !== "image" || opt.media) {
    try {
      if (opt.media) {
        const fetched = await fetchMediaBuffer(opt.media, { maxBytes: 95 * 1024 * 1024 });
        opt.buffer = fetched.buffer;
        if (fetched.type && fetched.type !== "image") opt.type = fetched.type;
      } else {
        opt.buffer = await downloadBuffer(opt.url, opt.type === "audio" ? 50 : 100);
      }
      if (!opt.buffer?.length) throw new Error("buffer kosong");
    } catch (err) {
      console.error("[alldownloader] download error:", err.message);
      if (progressMsg?.key) {
        try { await sock.sendMessage(m.chat, { delete: progressMsg.key }); } catch {}
      }
      adlSessions.delete(m.sender);
      const tooBig = /maxContentLength|too large|ukuran|exceed/i.test(String(err.message || ""));
      return m.reply(
        raraError(
          "AllDownloader",
          tooBig
            ? `File terlalu besar untuk dikirim langsung. Download manual di:\n${opt.url}`
            : "Gagal mengunduh file dari server. Coba lagi beberapa saat ya."
        )
      );
    }
  }

  if (progressMsg?.key) {
    try { await sock.sendMessage(m.chat, { delete: progressMsg.key }); } catch {}
  }

  try {
    await m.react("🐣");
    await sendMedia(sock, m, session, opt, session.meta || {});
    await m.reply(raraBerhasil("AllDownloader"));
  } catch (err) {
    console.error("[alldownloader] send error:", err.message);
    await m.reply(raraGangguan("AllDownloader"));
  }

  adlSessions.delete(m.sender);
  return;
}

// === Main handler ===
async function handlerCore(m, { sock }) {
  const prefix = m.prefix || ".";
  const body = m.body?.trim() || "";
  const command = m.command?.toLowerCase() || "";

  // ── Health check backend ──
  const firstArg = (m.args?.[0] || "").toLowerCase();
  if (firstArg === "health" || firstArg === "status") {
    try {
      await m.react("🕒");
      const ping = async (u) => {
        try {
          const r = await axios.get(u, { timeout: 8000, validateStatus: () => true });
          return r.status < 500 ? `ok (${r.status})` : `error (${r.status})`;
        } catch {
          return "❌ tidak terjangkau";
        }
      };
      const [ikyy, nix] = await Promise.all([
        ping("https://api.ikyyxd.my.id/"),
        ping("https://nixdl-5-1.vercel.app/"),
      ]);
      await m.react("🐣");
      return m.reply(
        bracketBox("🌐", toSC("All Downloader Server"), [
          `${toSC("IkyyXD AIO")}: ${ikyy}`,
          `${toSC("NixDL")}: ${nix}`,
          `${toSC("TikWM / Mori / fxtwitter")}: aktif`,
        ])
      );
    } catch (err) {
      await m.react("❗");
      return m.reply(raraGangguan("AllDownloader"));
    }
  }

  // ── MODE 1: Pilih format dari session aktif (tanpa URL) ──
  // Cuma intercept kalau token-nya nomor/keyword format — kalau bukan
  // (misal user typo ".alldownloader hlo"), jatuh ke guide utama biar gak
  // nyas sesi dengan pesan "sesi kedaluwarsa" yang nyaru.
  const textRaw = (m.text || "").trim();
  const hasUrl = /https?:\/\//.test(textRaw);
  const pickToken = (m.args?.[0] || "").toLowerCase();
  const isPickToken = /^\d+$/.test(pickToken) || !!KEYWORD_MAP[pickToken];

  if (!hasUrl && (command === "alldownloader" || command === "alldl2") && isPickToken) {
    const session = adlSessions.get(m.sender);
    if (!session) {
      await m.react("❗");
      return m.reply(
        raraGuide(
          "AllDownloader",
          "Sesi download sudah kedaluwarsa nih! Kirim ulang linknya ya.",
          `${prefix}alldownloader <url>`
        )
      );
    }

    let opt = null;
    const num = parseInt(pickToken, 10);
    if (!isNaN(num) && num >= 1 && num <= session.options.length) {
      opt = session.options[num - 1];
    } else {
      // Keyword: hd/video → video pertama, audio → audio, foto → image
      const want = KEYWORD_MAP[pickToken];
      if (want) {
        opt =
          session.options.find((o) => o.type === want) ||
          session.options.find((o) =>
            want === "video" ? o.type === "audio" : o.type === "video"
          );
      }
    }

    if (!opt) {
      await m.react("❗");
      const list = session.options
        .map((o, i) => `${prefix}alldownloader ${i + 1} — ${toSC(o.label)}`)
        .join("\n");
      return m.reply(
        bracketBox("🌐", toSC("All Downloader"), [
          toSC("Pilihan gak valid! Yang tersedia:"),
          "",
          list,
        ])
      );
    }
    return runDownload(sock, m, session, opt);
  }

  // ── MODE 2: Command utama dengan URL ──
  const url = textRaw.split(/\s+/).find((p) => p.startsWith("http"));
  if (!url) {
    await m.react("❗");
    return m.reply(
      raraGuide(
        "AllDownloader",
        "Kirim link media dari platform mana aja — YouTube, TikTok, IG, FB, Spotify, SoundCloud, Pinterest, CapCut, dll. Bot kasih daftar format, kamu tinggal pilih nomor!",
        `${prefix}alldownloader https://youtu.be/xxx`
      )
    );
  }

  await m.react("🕒");
  await m.react("🔍");

  // Resolve via engine terpadu (IkyyXD / NixDL / TikWM / fxtwitter / Mori / SoundCloud)
  let session = null;
  try {
    const internal = await internalResolve(url);
    if (internal?.options?.length) {
      let platformKey = internal.platform || "generic";
      if (!PLATFORM_STYLE[platformKey]) {
        platformKey = "generic";
        const lower = url.toLowerCase();
        for (const key of Object.keys(PLATFORM_STYLE)) {
          if (key !== "generic" && lower.includes(key)) { platformKey = key; break; }
        }
      }
      session = {
        url,
        platform: platformKey,
        source: internal.source,
        title: internal.meta.title || "",
        options: internal.options,
        meta: internal.meta,
        startedAt: Date.now(),
      };
    }
  } catch (err) {
    console.error("[alldownloader] resolve failed:", err.message);
  }

  // Gagal semua
  if (!session) {
    await m.react("❗");
    return m.reply(raraGagal("AllDownloader"));
  }

  adlSessions.set(m.sender, session);
  setTimeout(() => adlSessions.delete(m.sender), SESSION_TIMEOUT);

  // Pilihan langsung sekalian: ".alldownloader <url> <nomor/keyword>"
  const extraWords = textRaw
    .split(/\s+/)
    .filter((w) => !w.startsWith("http") && w.toLowerCase() !== "alldownloader" && w.toLowerCase() !== "alldl2");
  const pick = (extraWords[0] || "").toLowerCase();
  if (pick) {
    const num = parseInt(pick, 10);
    let opt = null;
    if (!isNaN(num) && num >= 1 && num <= session.options.length) {
      opt = session.options[num - 1];
    } else if (KEYWORD_MAP[pick]) {
      const want = KEYWORD_MAP[pick];
      opt =
        session.options.find((o) => o.type === want) ||
        session.options.find((o) => (want === "video" ? o.type === "audio" : o.type === "video"));
    }
    if (opt) return runDownload(sock, m, session, opt);
  }

  // Tampilkan daftar format
  const style = platformStyle(session.platform);
  const optionLines = session.options
    .map((o, i) => `${prefix}alldownloader ${i + 1} — ${toSC(o.label)}`)
    .join("\n");
  await m.react("🐣");
  const box = bracketBox(style.icon, `${toSC("All Downloader")} — ${toSC(style.name)}`, [
    `${toSC("Link terdeteksi!")}`,
    "",
    `${toSC("Judul")}: ${String(session.title || "Tanpa judul").slice(0, 60)}`,
    "",
    `${toSC("Pilih format — ketik nomor atau keyword (hd/video/audio/foto):")}`,
    optionLines,
  ]);
  return m.reply(`${box}\n\n${tipText(`Sesi 3 menit — atau langsung sekalian: ${prefix}alldownloader <url> <nomor>`)}`);
}

async function handler(m, ctx = {}) {
  // dipanggil langsung dari chain fallback — jangan wrap lagi
  if (ctx.__novaAllDlAttempt) return handlerCore(m, ctx);
  return runAllDlFallback("v2", m, ctx);
}

export { pluginConfig as config, handler };
