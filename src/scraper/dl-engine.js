// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// dl-engine.js — Resolver downloader terpadu berbasis engine yang HIDUP
// (IkyyXD all-in-one, NixDL, TikWM, fxtwitter, Mori scraper, SoundCloud API).
// Dipakai bareng oleh .alldl (V1), .alldownloader (V2), .morialldownloader (V3),
// .alldl4 (V4), .aio, .ytmp3, .ytmp4, dan scraper bersama.

import axios from "axios";
import { ikyyAio } from "./ikyydl.js";
import { moriScrape } from "./mori-bridge.js";
import { scdl } from "./soundclouddl.js";
import { toMp3Buffer, mergeVideoAudio } from "../lib/rara-ffmpeg.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
const NIXDL_BASE = "https://nixdl-5-1.vercel.app";
export const WA_MEDIA_LIMIT = 16 * 1024 * 1024;

// ── util ────────────────────────────────────────────────────────────────
function cleanUrl(u) {
  let s = String(u || "")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .trim();
  // Buang prefix ganda (mis. "https://www.tikwm.comhttps://cdn...")
  const dup = s.match(/^https?:\/\/[^/]+?(https?:\/\/.+)$/i);
  if (dup) s = dup[1];
  return s;
}

function extOf(u) {
  try {
    const p = new URL(cleanUrl(u)).pathname;
    const m = p.match(/\.([a-z0-9]{2,5})$/i);
    return m ? m[1].toLowerCase() : "";
  } catch {
    const m = String(u || "").split("?")[0].match(/\.([a-z0-9]{2,5})$/i);
    return m ? m[1].toLowerCase() : "";
  }
}

function parseQualityNum(q) {
  const m = String(q || "").match(/(\d{3,4})p/i);
  return m ? parseInt(m[1], 10) : 0;
}

function parseKbps(q) {
  const m = String(q || "").match(/(\d{2,4})\s*kbps/i);
  return m ? parseInt(m[1], 10) : 0;
}

function prettyQuality(q) {
  const s = String(q || "").trim();
  if (!s) return "Original";
  if (/^hd_no_watermark$/i.test(s)) return "HD No Watermark";
  if (/^no_watermark$/i.test(s)) return "No Watermark";
  if (/^hd$/i.test(s)) return "HD";
  if (/^sd$/i.test(s)) return "SD";
  if (/^audio$/i.test(s)) return "Audio";
  return s;
}

export function detectDlPlatform(url) {
  const u = String(url || "").toLowerCase();
  if (/youtube\.com|youtu\.be|music\.youtube\.com/.test(u)) return "youtube";
  if (/tiktok\.com|vt\.tiktok|vm\.tiktok/.test(u)) return "tiktok";
  if (/instagram\.com|instagr\.am/.test(u)) return "instagram";
  if (/facebook\.com|fb\.watch|fb\.com/.test(u)) return "facebook";
  if (/(?:twitter|x)\.com|t\.co\//.test(u)) return "twitter";
  if (/pinterest\.[a-z.]+|pin\.it/.test(u)) return "pinterest";
  if (/threads\.(?:net|com)/.test(u)) return "threads";
  if (/reddit\.com|redd\.it/.test(u)) return "reddit";
  if (/spotify\.com|spoti\.fi/.test(u)) return "spotify";
  if (/soundcloud\.com|snd\.sc/.test(u)) return "soundcloud";
  if (/music\.apple\.com/.test(u)) return "applemusic";
  if (/capcut\.com/.test(u)) return "capcut";
  if (/douyin\.com/.test(u)) return "douyin";
  if (/bilibili\.com|b23\.tv/.test(u)) return "bilibili";
  if (/vimeo\.com/.test(u)) return "vimeo";
  if (/dailymotion\.com|dai\.ly/.test(u)) return "dailymotion";
  if (/snackvideo\.com/.test(u)) return "snackvideo";
  if (/likee\.(?:video|in)/.test(u)) return "likee";
  if (/terabox|1024tera/.test(u)) return "terabox";
  return "generic";
}

// ── Engine: IkyyXD all-in-one ───────────────────────────────────────────
function normalizeIkyyYoutube(r) {
  const medias = [];
  const vids = r.medias.filter((m) => m.type === "video" && m.url);
  const auds = r.medias.filter((m) => m.type === "audio" && m.url);

  const combined = vids.filter((m) => m.hasAudio || Number(m.itag) === 18);
  const combinedQualities = new Set(combined.map((m) => parseQualityNum(m.quality)));

  for (const m of combined) {
    medias.push({
      url: m.url,
      type: "video",
      quality: prettyQuality(m.quality || (parseQualityNum(m.quality) ? `${parseQualityNum(m.quality)}p` : "360p")),
      ext: "mp4",
      hasAudio: true,
      estSize: m.contentLength || 0,
    });
  }

  // Video-only mp4 (H.264) dipasangkan audio m4a biar hasil merge punya suara
  const audioM4a =
    auds.find((a) => /mp4|m4a/i.test(`${a.ext} ${a.mimeType}`) || [139, 140].includes(Number(a.itag))) ||
    auds[0] ||
    null;
  const videoOnly = vids
    .filter(
      (m) =>
        !(m.hasAudio || Number(m.itag) === 18) &&
        /mp4/i.test(`${m.mimeType} ${m.ext}`) &&
        !/webm/i.test(`${m.mimeType} ${m.ext}`)
    )
    .map((m) => ({ m, q: parseQualityNum(m.quality) }))
    .filter(({ q }) => q >= 240 && q <= 1080 && !combinedQualities.has(q));

  // dedupe per kualitas: ambil yang ukurannya paling kecil (bitrate efisien)
  const byQuality = new Map();
  for (const item of videoOnly) {
    const prev = byQuality.get(item.q);
    if (!prev || (item.m.contentLength || Infinity) < (prev.m.contentLength || Infinity)) {
      byQuality.set(item.q, item);
    }
  }
  if (audioM4a) {
    for (const { m, q } of [...byQuality.values()].sort((a, b) => a.q - b.q)) {
      medias.push({
        url: m.url,
        type: "video",
        quality: `${q}p`,
        ext: "mp4",
        hasAudio: false,
        needsMerge: true,
        audioUrl: audioM4a.url,
        audioExt: /mp4|m4a/i.test(`${audioM4a.ext} ${audioM4a.mimeType}`) ? "m4a" : audioM4a.ext || "m4a",
        estSize: (m.contentLength || 0) + (audioM4a.contentLength || 0),
      });
    }
  }

  const bestAudio =
    auds
      .slice()
      .sort((a, b) => parseKbps(b.quality) - parseKbps(a.quality))[0] || null;
  if (bestAudio) {
    medias.push({
      url: bestAudio.url,
      type: "audio",
      quality: parseKbps(bestAudio.quality) ? `${parseKbps(bestAudio.quality)}kbps` : prettyQuality(bestAudio.quality),
      ext: "mp3",
      sourceExt: bestAudio.ext || "m4a",
      mimeType: bestAudio.mimeType || "audio/mp4",
      needsConvert: true,
      estSize: bestAudio.contentLength || 0,
    });
  }

  return {
    source: "IkyyXD",
    title: r.title || "YouTube",
    author: r.author || null,
    authorHandle: null,
    thumbnail: r.thumbnail || "",
    duration: r.duration || null,
    medias,
  };
}

function normalizeIkyyGeneral(r, platform) {
  const medias = [];
  for (const m of r.medias || []) {
    if (!m?.url) continue;
    const type = m.type === "audio" ? "audio" : m.type === "image" ? "image" : "video";
    const extRaw = String(m.ext || extOf(m.url) || "").toLowerCase();
    const isHls = /m3u8/i.test(extRaw) || /\.m3u8(\?|$)/i.test(m.url);
    let entry;
    if (type === "audio") {
      const needsConvert =
        !isHls && !/^mp3$/.test(extRaw) && /m4a|mp4|webm|opus|aac|wav|ogg|unknown|^$/.test(`${extRaw} ${m.mimeType || ""}`.toLowerCase());
      entry = {
        url: m.url,
        type: "audio",
        quality: prettyQuality(m.quality),
        ext: "mp3",
        hls: isHls,
        needsConvert,
        estSize: m.contentLength || 0,
      };
    } else if (type === "image") {
      entry = {
        url: m.url,
        type: "image",
        quality: prettyQuality(m.quality),
        ext: extRaw && !/unknown/.test(extRaw) ? extRaw : "jpg",
        estSize: m.contentLength || 0,
      };
    } else {
      entry = {
        url: m.url,
        type: "video",
        quality: prettyQuality(m.quality),
        ext: "mp4",
        hasAudio: true,
        estSize: m.contentLength || 0,
      };
    }
    medias.push(entry);
  }
  return {
    source: "IkyyXD",
    title: r.title || "Media",
    author: r.author || null,
    authorHandle: null,
    thumbnail: r.thumbnail || "",
    duration: r.duration || null,
    medias,
  };
}

async function engineIkyy(url, platform) {
  const r = await ikyyAio(url);
  if (!r?.medias?.length) throw new Error("IkyyXD tidak mengembalikan media");
  if (platform === "youtube") return normalizeIkyyYoutube(r);
  return normalizeIkyyGeneral(r, platform);
}

// ── Engine: NixDL (validasi jenis media dari URL/type) ──────────────────
function nixFormatKind(f) {
  const u = cleanUrl(f?.url);
  let mimeParam = "";
  try {
    const uo = new URL(u);
    mimeParam = (uo.searchParams.get("mime_type") || uo.searchParams.get("mime") || "").toLowerCase();
  } catch {}
  const typeStr = `${f?.type || ""} ${f?.mime || ""}`.toLowerCase();
  const ext = extOf(u);
  if (/audio/.test(mimeParam) || /audio|mp3|m4a|opus|flac/.test(typeStr)) return "audio";
  if (/\.(jpg|jpeg|png|webp|gif)$/.test(`.${ext}`) || /image|photo/.test(typeStr)) return "image";
  if (/video/.test(mimeParam) || /video|mp4/.test(typeStr) || ["mp4", "mov", "webm", "mkv"].includes(ext)) return "video";
  if (["mp3", "m4a", "opus", "flac", "wav"].includes(ext)) return "audio";
  return "video";
}

async function nixdlResolve(provider, url, timeout = 35000) {
  const res = await axios.get(`${NIXDL_BASE}/api/download`, {
    params: { provider, url },
    timeout,
    validateStatus: () => true,
    headers: { "User-Agent": UA },
  });
  const data = res.data;
  if (!data || data.ok !== true || !Array.isArray(data.formats) || !data.formats.length) {
    throw new Error(data?.error || "NixDL tidak menemukan media");
  }
  return data;
}

async function engineNixdl(url, platform, provider = platform) {
  const data = await nixdlResolve(provider, url);
  const medias = [];
  for (const f of data.formats) {
    if (!f?.url) continue;
    const type = nixFormatKind(f);
    const ext = type === "audio" ? "mp3" : type === "image" ? extOf(f.url) || "jpg" : "mp4";
    medias.push({
      url: cleanUrl(f.url),
      type,
      quality: prettyQuality(f.quality || f.label || (type === "audio" ? "Audio MP3" : type === "image" ? "Original" : "HD")),
      ext,
      hasAudio: type === "video" ? true : undefined,
      needsConvert: type === "audio" && ext !== "mp3",
    });
  }
  const usable = medias.filter((m) => {
    if (platform === "instagram" || platform === "facebook") return m.type === "video" || m.type === "image";
    if (platform === "spotify") return m.type === "audio";
    return true;
  });
  if (!usable.length) throw new Error("NixDL tidak mengembalikan media yang valid");
  return {
    source: "NixDL",
    title: /^NixDL Media$/i.test(String(data.title || "")) ? "Media" : data.title || "Media",
    author: data.author && !/@nexray/i.test(data.author) ? data.author : null,
    thumbnail: data.thumbnail || "",
    medias: usable,
  };
}

// ── Engine: TikWM (TikTok) ──────────────────────────────────────────────
async function engineTikwm(url) {
  const { data } = await axios.post(
    "https://www.tikwm.com/api/",
    {},
    {
      timeout: 25000,
      headers: {
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Origin: "https://www.tikwm.com",
        Referer: "https://www.tikwm.com/",
        "User-Agent": UA,
        "X-Requested-With": "XMLHttpRequest",
      },
      params: { url, hd: 1 },
    }
  );
  const d = data?.data;
  if (!d) throw new Error(data?.msg || "TikWM gagal");
  // TikWM kadang mengembalikan URL absolut penuh atau path relatif
  const twUrl = (u) => {
    const s = cleanUrl(u);
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) return s;
    return `https://www.tikwm.com${s.startsWith("/") ? "" : "/"}${s}`;
  };
  const medias = [];
  if (d.images?.length && !d.play) {
    for (const img of d.images.slice(0, 10)) {
      medias.push({ url: twUrl(img), type: "image", quality: "Original", ext: "jpg" });
    }
  } else {
    if (d.hdplay) medias.push({ url: twUrl(d.hdplay), type: "video", quality: "HD No Watermark", ext: "mp4", hasAudio: true });
    if (d.play) medias.push({ url: twUrl(d.play), type: "video", quality: "No Watermark", ext: "mp4", hasAudio: true });
    if (d.music) medias.push({ url: twUrl(d.music), type: "audio", quality: "MP3", ext: "mp3" });
  }
  if (!medias.length) throw new Error("TikWM tidak mengembalikan media");
  return {
    source: "TikWM",
    title: d.title || "TikTok",
    author: d.author?.nickname || null,
    authorHandle: d.author?.unique_id || null,
    thumbnail: d.cover ? twUrl(d.cover) : "",
    duration: d.duration || null,
    medias,
  };
}

// ── Engine: fxtwitter (Twitter/X) ───────────────────────────────────────
async function engineFxTwitter(url) {
  const m = String(url).match(/status\/(\d+)/i) || String(url).match(/\/(\d{8,25})(?:$|\?)/);
  if (!m) throw new Error("URL tweet tidak valid");
  const { data } = await axios.get(`https://api.fxtwitter.com/status/${m[1]}`, {
    timeout: 15000,
    headers: { "User-Agent": UA, Accept: "application/json" },
  });
  const tw = data?.tweet;
  if (!tw) throw new Error("Tweet tidak ditemukan");
  const media = tw.media || {};
  const medias = [];
  for (const v of media.videos || []) {
    const u = cleanUrl(v.url || v.variants?.[0]?.url);
    if (u) medias.push({ url: u, type: "video", quality: "HD", ext: "mp4", hasAudio: true, thumbnail: v.thumbnail_url || "" });
  }
  for (const p of media.photos || []) {
    const u = cleanUrl(p.url);
    if (u) medias.push({ url: u, type: "image", quality: "Original", ext: extOf(u) || "jpg" });
  }
  if (!medias.length && media.all?.length) {
    for (const item of media.all) {
      if (item.type === "video" && item.url) medias.push({ url: cleanUrl(item.url), type: "video", quality: "HD", ext: "mp4", hasAudio: true });
      else if (item.url) medias.push({ url: cleanUrl(item.url), type: "image", quality: "Original", ext: extOf(item.url) || "jpg" });
    }
  }
  if (!medias.length) throw new Error("Tweet ini tidak berisi media");
  return {
    source: "fxtwitter",
    title: tw.text || "Twitter Media",
    author: tw.author?.name || tw.author?.screen_name || null,
    authorHandle: tw.author?.screen_name || null,
    thumbnail: media.photos?.[0]?.url || media.videos?.[0]?.thumbnail_url || "",
    medias,
  };
}

// ── Engine: Mori scraper (IG, TikTok, FB, Spotify, Pinterest) ───────────
function normMoriKind(raw, url) {
  const t = String(raw || "").toLowerCase();
  if (/mp3|audio|music|song|m4a|flac|opus/.test(t)) return "audio";
  if (/cover|image|photo|thumb|jpg|jpeg|png|webp/.test(t)) return "image";
  if (/mp4|video|reel|clip|hd|normal/.test(t)) return "video";
  const ext = extOf(url);
  if (/mp3|m4a|opus|flac|wav/.test(ext)) return "audio";
  if (/jpg|jpeg|png|webp/.test(ext)) return "image";
  return "video";
}

async function engineMori(url, platform, methods) {
  let lastErr = null;
  for (const [method, label] of methods) {
    try {
      const r = await moriScrape(platform, method, url);
      const medias = (r.downloads || [])
        .map((d) => ({ url: cleanUrl(d.url), rawType: d.type, quality: d.quality }))
        .filter((d) => /^https?:\/\//i.test(d.url))
        .map((d) => {
          const type = normMoriKind(d.rawType, d.url);
          const ext = extOf(d.url);
          const entry = {
            url: d.url,
            type,
            quality: prettyQuality(d.quality || (type === "audio" ? "Audio MP3" : type === "image" ? "Original" : "Original")),
            ext: type === "video" ? "mp4" : type === "audio" ? "mp3" : ext || "jpg",
          };
          if (type === "video") entry.hasAudio = true;
          if (type === "audio") {
            entry.hls = /\.m3u8(\?|$)/i.test(d.url);
            entry.needsConvert = !entry.hls && ext !== "mp3";
          }
          return entry;
        });
      if (!medias.length) throw new Error("hasil kosong");
      return {
        source: `Mori ${label}`,
        title: r.title || "Media",
        author: null,
        thumbnail: r.thumbnail || "",
        medias,
      };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error(`Mori ${platform} gagal`);
}

// ── Engine: SoundCloud API (fallback HLS→MP3) ───────────────────────────
async function engineScdl(url) {
  const r = await scdl(url);
  const u = r.download_url || r.url;
  if (!u) throw new Error("SoundCloud stream kosong");
  const isHls = Boolean(r.isHls) || /\.m3u8(\?|$)/i.test(u);
  return {
    source: "SoundCloud",
    title: r.title || "SoundCloud",
    author: r.uploader || r.author || null,
    thumbnail: r.thumbnail || r.thumb || "",
    duration: r.duration || null,
    medias: [
      {
        url: u,
        type: "audio",
        quality: "MP3",
        ext: "mp3",
        hls: isHls,
        needsConvert: !isHls && r.format !== "mp3",
      },
    ],
  };
}

// ── Chain per platform ──────────────────────────────────────────────────
const MORI_CHAINS = {
  instagram: [
    ["direct", "IG Direct"],
    ["snapsave", "SnapSaveIG"],
    ["indown", "InDown"],
  ],
  facebook: [["snapsave", "SnapSave"]],
  tiktok: [
    ["snaptik", "SnapTik"],
    ["ssstik", "SSSTik"],
  ],
  spotify: [
    ["soundloaders", "SoundLoaders"],
    ["spotmate", "SpotMate"],
    ["spotisaver", "SpotiSaver"],
  ],
  pinterest: [
    ["direct", "PinterestDirect"],
    ["pindown", "PinDown"],
  ],
  douyin: [["direct", "DouyinDirect"]],
  applemusic: [["aplmate", "AplMate"]],
  reddit: [["rapidsave", "RapidSave"]],
  threads: [["threadster", "Threadster"]],
};

function chainFor(platform, url) {
  const mori = (p) => (u) => engineMori(u, p, MORI_CHAINS[p] || []);
  switch (platform) {
    case "youtube":
      return [["IkyyXD", (u) => engineIkyy(u, "youtube")]];
    case "tiktok":
      return [
        ["TikWM", engineTikwm],
        ["IkyyXD", (u) => engineIkyy(u, "tiktok")],
        ["Mori", mori("tiktok")],
      ];
    case "instagram":
      return [
        ["Mori", mori("instagram")],
        ["NixDL", (u) => engineNixdl(u, "instagram", "instagram")],
      ];
    case "facebook":
      return [
        ["IkyyXD", (u) => engineIkyy(u, "facebook")],
        ["Mori", mori("facebook")],
        ["NixDL", (u) => engineNixdl(u, "facebook", "facebook")],
      ];
    case "twitter":
      return [["fxtwitter", engineFxTwitter]];
    case "spotify":
      return [
        ["Mori", mori("spotify")],
        ["IkyyXD", (u) => engineIkyy(u, "spotify")],
        ["NixDL", (u) => engineNixdl(u, "spotify", "spotify")],
      ];
    case "soundcloud":
      return [
        ["IkyyXD", (u) => engineIkyy(u, "soundcloud")],
        ["SoundCloud", engineScdl],
      ];
    case "pinterest":
      return [["Mori", mori("pinterest")]];
    case "douyin":
      return [["Mori", mori("douyin")]];
    case "applemusic":
      return [["Mori", mori("applemusic")]];
    case "reddit":
      return [["Mori", mori("reddit")]];
    case "threads":
      return [["Mori", mori("threads")]];
    default:
      return [["IkyyXD", (u) => engineIkyy(u, platform)]];
  }
}

/**
 * Resolve URL jadi daftar media siap unduh (semua engine sehat dicoba berurutan).
 */
export async function resolveDl(url) {
  if (!/^https?:\/\//i.test(String(url || ""))) throw new Error("URL tidak valid");
  const platform = detectDlPlatform(url);
  if (platform === "spotify" && /\/(playlist|album|episode|show)\//i.test(url)) {
    throw new Error("Playlist Spotify — gunakan .morialldownloader untuk playlist");
  }
  const chain = chainFor(platform, url);
  const errors = [];
  for (const [name, fn] of chain) {
    try {
      const r = await fn(url);
      const medias = (r?.medias || []).filter((m) => m?.url);
      if (!medias.length) throw new Error("media kosong");
      return {
        platform,
        source: r.source || name,
        title: r.title || "Media",
        author: r.author || null,
        authorHandle: r.authorHandle || null,
        thumbnail: r.thumbnail || "",
        duration: r.duration || null,
        views: r.views || null,
        likes: r.likes || null,
        comments: r.comments || null,
        shares: r.shares || null,
        description: r.description || null,
        medias,
      };
    } catch (e) {
      errors.push(`${name}: ${String(e?.message || e).slice(0, 80)}`);
    }
  }
  throw new Error(errors.join(" | ") || "Semua engine gagal");
}

// ── Pemilihan media ─────────────────────────────────────────────────────
function qualityScore(m) {
  if (m.type === "audio") return parseKbps(m.quality) || (/hq|320/i.test(m.quality) ? 320 : 128);
  return parseQualityNum(m.quality);
}

/**
 * Pilih media paling cocok.
 * @param {object} result hasil resolveDl
 * @param {{ type?: "video"|"audio"|"image", quality?: string|number, maxBytes?: number }} opts
 */
export function chooseMedia(result, { type = "video", quality = null, maxBytes = 80 * 1024 * 1024 } = {}) {
  const medias = result?.medias || [];
  if (type === "audio") {
    const auds = medias.filter((m) => m.type === "audio").sort((a, b) => qualityScore(b) - qualityScore(a));
    if (auds.length) return auds[0];
    // fallback: ambil video yang ada audionya lalu konversi ke MP3
    const vid = medias.find((m) => m.type === "video" && (m.hasAudio || m.needsMerge));
    if (vid) return { ...vid, type: "audio", toAudio: true, quality: "MP3" };
    return null;
  }
  if (type === "image") {
    return medias.find((m) => m.type === "image") || null;
  }
  // video: yang punya audio (combined) atau bisa di-merge (needsMerge)
  const videos = medias
    .filter((m) => m.type === "video" && (m.hasAudio !== false || m.needsMerge))
    .filter((m) => !m.estSize || m.estSize <= maxBytes)
    .sort((a, b) => qualityScore(b) - qualityScore(a));
  if (!videos.length) {
    // coba video apa pun yang muat
    const anyVid = medias.filter((m) => m.type === "video" && (!m.estSize || m.estSize <= maxBytes)).sort((a, b) => qualityScore(b) - qualityScore(a));
    if (anyVid.length) return anyVid[0];
    return medias.find((m) => m.type === "image") || null;
  }
  const target = quality ? parseInt(String(quality).replace(/p$/i, ""), 10) : 1080;
  const within = videos.filter((m) => !qualityScore(m) || qualityScore(m) <= target);
  return within[0] || videos[videos.length - 1];
}

// ── Download buffer (support merge / HLS→MP3 / konversi) ───────────────
function parseTotalFromContentRange(cr) {
  const m = String(cr || "").match(/\/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : 0;
}

function validateMediaBuffer(buf) {
  if (!buf?.length) throw new Error("File kosong");
  const head = buf.subarray(0, 200).toString("utf8").trim().toLowerCase();
  if (head.startsWith("<!doctype") || head.startsWith("<html")) throw new Error("Server mengembalikan halaman HTML, bukan media");
  return buf;
}

async function probeRangeTotal(url, headers) {
  try {
    const probe = await axios.get(url, {
      responseType: "arraybuffer",
      headers: { ...headers, Range: "bytes=0-0" },
      timeout: 20000,
      maxContentLength: 2048,
      validateStatus: () => true,
    });
    if (probe.status !== 206) return 0;
    return parseTotalFromContentRange(probe.headers?.["content-range"]);
  } catch {
    return 0;
  }
}

// Download chunked Range paralel (4 koneksi x 512KB) — bypass throttle per-koneksi
// googlevideo dll yang bikin 1 koneksi penuh cuma ~130KB/s.
async function downloadChunked(url, total, headers, maxBytes) {
  if (total > maxBytes) {
    throw new Error(`File terlalu besar untuk dikirim (${(total / 1048576).toFixed(1)} MB > ${(maxBytes / 1048576).toFixed(0)} MB)`);
  }
  const CHUNK = 512 * 1024;
  const CONCURRENCY = 4;
  const ATTEMPTS = 4;
  const count = Math.ceil(total / CHUNK);
  const parts = new Array(count);
  let next = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= count) return;
      const a = i * CHUNK;
      const b = Math.min(a + CHUNK - 1, total - 1);
      const want = b - a + 1;
      let lastErr = null;
      for (let att = 0; att < ATTEMPTS; att++) {
        try {
          const res = await axios.get(url, {
            responseType: "arraybuffer",
            headers: { ...headers, Range: `bytes=${a}-${b}` },
            timeout: 45000,
            maxContentLength: CHUNK * 2,
            maxBodyLength: CHUNK * 2,
            validateStatus: () => true,
          });
          if (res.status !== 206 && res.status !== 200) throw new Error(`HTTP ${res.status}`);
          const buf = Buffer.from(res.data);
          if (buf.length !== want) throw new Error(`chunk ${buf.length}/${want}`);
          parts[i] = buf;
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (att < ATTEMPTS - 1) await new Promise((r) => setTimeout(r, 700 * (att + 1)));
        }
      }
      if (lastErr) throw lastErr;
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, count) }, worker));
  return validateMediaBuffer(Buffer.concat(parts, total));
}

async function downloadBuf(url, maxBytes, headers = {}) {
  const baseHeaders = { "User-Agent": UA, ...headers };
  const total = await probeRangeTotal(url, baseHeaders);
  if (total > 256 * 1024) {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await downloadChunked(url, total, baseHeaders, maxBytes);
      } catch (e) {
        if (/terlalu besar/i.test(String(e.message || ""))) throw e;
        lastErr = e;
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    throw lastErr;
  }
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 120000,
        maxContentLength: maxBytes,
        maxBodyLength: maxBytes,
        headers: baseHeaders,
        validateStatus: (s) => s < 400,
      });
      return validateMediaBuffer(Buffer.from(res.data));
    } catch (e) {
      lastErr = e;
      if (/terlalu besar/i.test(String(e.message || ""))) throw e;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr || new Error("Download gagal");
}

// Download HLS (m3u8) manual via Node lalu konversi lokal ke MP3.
// Binary ffmpeg lama (mis. @ffmpeg-installer linux 2018) tidak selalu bisa HTTPS,
// jadi playlist + segmen diunduh sendiri (dukung fMP4 EXT-X-MAP & TS).
async function downloadHlsBuffer(m3u8Url, maxBytes, headers, depth = 0) {
  const baseHeaders = { "User-Agent": UA, ...headers };
  const res = await axios.get(m3u8Url, {
    responseType: "text",
    timeout: 30000,
    headers: baseHeaders,
    validateStatus: (s) => s < 400,
    transformResponse: [(d) => d],
  });
  const text = String(res.data || "");
  if (!text.includes("#EXTM3U")) throw new Error("Bukan playlist HLS");

  // Master playlist → pilih varian dengan bandwidth tertinggi
  if (/#EXT-X-STREAM-INF/i.test(text)) {
    if (depth > 2) throw new Error("Master playlist HLS terlalu dalam");
    const lines = text.split(/\r?\n/).map((l) => l.trim());
    let best = null;
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith("#EXT-X-STREAM-INF")) continue;
      const bw = parseInt((lines[i].match(/BANDWIDTH=(\d+)/i) || [])[1] || "0", 10);
      let uri = "";
      for (let j = i + 1; j < lines.length; j++) {
        if (!lines[j] || lines[j].startsWith("#")) continue;
        uri = lines[j];
        break;
      }
      if (!uri) continue;
      const abs = new URL(uri, m3u8Url).href;
      if (!best || bw > best.bw) best = { bw, url: abs };
    }
    if (!best) throw new Error("Varian HLS tidak ditemukan");
    return downloadHlsBuffer(best.url, maxBytes, headers, depth + 1);
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const uris = [];
  let initUrl = null;
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith("#EXT-X-MAP")) {
      const m = line.match(/URI="([^"]+)"/i);
      if (m) initUrl = new URL(m[1], m3u8Url).href;
      continue;
    }
    if (line.startsWith("#")) {
      if (/^#EXT-X-KEY:.*METHOD=(?!NONE)/i.test(line)) {
        throw new Error("HLS terenkripsi tidak didukung untuk unduhan langsung");
      }
      continue;
    }
    uris.push(new URL(line, m3u8Url).href);
  }
  if (!uris.length) throw new Error("Segmen HLS tidak ditemukan");

  const CONCURRENCY = 4;
  const segs = new Array(uris.length);
  let next = 0;
  let totalBytes = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= uris.length) return;
      let lastErr = null;
      for (let att = 0; att < 3; att++) {
        try {
          const r = await axios.get(uris[i], {
            responseType: "arraybuffer",
            timeout: 60000,
            headers: baseHeaders,
            validateStatus: (s) => s < 400,
            maxContentLength: maxBytes,
            maxBodyLength: maxBytes,
          });
          const buf = Buffer.from(r.data);
          totalBytes += buf.length;
          if (totalBytes > maxBytes) throw new Error(`File terlalu besar untuk dikirim (${(totalBytes / 1048576).toFixed(1)} MB > ${(maxBytes / 1048576).toFixed(0)} MB)`);
          segs[i] = buf;
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (/terlalu besar/i.test(String(e.message || ""))) throw e;
          if (att < 2) await new Promise((r) => setTimeout(r, 700 * (att + 1)));
        }
      }
      if (lastErr) throw lastErr;
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, uris.length) }, worker));

  let initBuf = null;
  if (initUrl) {
    const r = await axios.get(initUrl, {
      responseType: "arraybuffer",
      timeout: 30000,
      headers: baseHeaders,
      validateStatus: (s) => s < 400,
      maxContentLength: 16 * 1024 * 1024,
    });
    initBuf = Buffer.from(r.data);
  }
  const joined = Buffer.concat([...(initBuf ? [initBuf] : []), ...segs]);
  if (!joined.length) throw new Error("Segmen HLS kosong");
  return joined;
}

/**
 * Unduh buffer media (handle merge video+audio, HLS→MP3, konversi audio).
 * @returns {Promise<{buffer: Buffer, type: string, ext: string}>}
 */
export async function fetchMediaBuffer(media, { maxBytes = 100 * 1024 * 1024, headers = {} } = {}) {
  if (!media?.url) throw new Error("Media URL kosong");

  if (media.hls || /\.m3u8(\?|$)/i.test(media.url)) {
    try {
      const raw = await downloadHlsBuffer(media.url, maxBytes, headers);
      const buffer = await toMp3Buffer(raw);
      return { buffer, type: "audio", ext: "mp3" };
    } catch (e) {
      console.error("[dl-engine] HLS direct gagal:", String(e.message || e).slice(0, 160));
      const buffer = await toMp3Buffer(media.url, { isUrl: true });
      return { buffer, type: "audio", ext: "mp3" };
    }
  }

  if (media.needsMerge && media.audioUrl) {
    const [vBuf, aBuf] = await Promise.all([
      downloadBuf(media.url, maxBytes, headers),
      downloadBuf(media.audioUrl, 40 * 1024 * 1024, headers),
    ]);
    const buffer = await mergeVideoAudio(vBuf, aBuf, {
      videoExt: media.ext || "mp4",
      audioExt: media.audioExt || "m4a",
    });
    if (media.toAudio) {
      const mp3 = await toMp3Buffer(buffer);
      return { buffer: mp3, type: "audio", ext: "mp3" };
    }
    return { buffer, type: "video", ext: "mp4" };
  }

  const buf = await downloadBuf(media.url, maxBytes, headers);

  if (media.toAudio || (media.type === "audio" && media.needsConvert)) {
    const mp3 = await toMp3Buffer(buf);
    return { buffer: mp3, type: "audio", ext: "mp3" };
  }

  return {
    buffer: buf,
    type: media.type || "video",
    ext: media.ext || (media.type === "audio" ? "mp3" : media.type === "image" ? "jpg" : "mp4"),
  };
}

export default {
  resolveDl,
  chooseMedia,
  fetchMediaBuffer,
  detectDlPlatform,
  WA_MEDIA_LIMIT,
};
