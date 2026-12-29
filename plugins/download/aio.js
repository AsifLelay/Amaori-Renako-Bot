// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// aio — All in one downloader
// Primary: IkyyXD all-in-one | Fallback: builtin aiodl scraper
import { resolveDl, chooseMedia, fetchMediaBuffer } from "../../src/scraper/dl-engine.js";
import { saluranCtx } from "../../src/lib/rara-context.js";
import { raraError, raraSalah, raraEmpty, raraGuide, raraNoInput, raraBerhasil, raraGagal, raraGangguan } from "../../src/lib/rara-menu-style.js";
import { sendUsageCard } from "../../src/lib/rara-menu-card.js";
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
  name: "aio",
  alias: ["aio"],
  category: "download",
  description: "All in one downloader (IG, TikTok, FB, Twitter, YouTube, Pinterest, CapCut, dll)",
  usage: ".aio <url>",
  example: ".aio https://instagram.com/p/xxx",
  isOwner: false, isPremium: false, isGroup: false, isPrivate: false,
  cooldown: 10, energi: 1, isEnabled: true,
};

async function handler(m, { sock }) {
  const url = m.text?.trim();

  if (!url) {
    return m.reply(raraGuide("aio", {
 kaomoji: "(◕ᴗ◕)",
 sapaan: "download semua platform! tinggal kasih linknya! (≧∇≦)ﾉ",
      cara: "tempel linknya sesudah command",
      contoh: `${m.prefix}aio https://instagram.com/p/xxx`,
      note: "bot otomatis deteksi platformnya dan langsung kasih hasilnya",
      spec: ["⚡ energi 1", "⏱ 10dtk", "💸 gratis"],
    }));
  }

  if (!url.startsWith("http")) {
    return await sendUsageCard(sock, m, raraSalah("aio", {
 kaomoji: "(;ω;)",
      pesan: "linknya gak valid nih kak, harus diawali http atau https~",
      contoh: `${m.prefix}aio link`,
    }), { name: "aio" });
  }

  try {
    await m.react("🕒");

    // Resolve via engine terpadu (IkyyXD / NixDL / TikWM / fxtwitter / Mori / SoundCloud)
    const resolved = await resolveDl(url);
    const hasVideo = resolved.medias.some((x) => x.type === "video");
    const hasAudio = resolved.medias.some((x) => x.type === "audio");
    const wantType = hasVideo ? "video" : hasAudio ? "audio" : "image";
    const picked = chooseMedia(resolved, { type: wantType, quality: 720, maxBytes: 90 * 1024 * 1024 });
    if (!picked) throw new Error("Media tidak ditemukan");
    const fetched = await fetchMediaBuffer(picked, { maxBytes: 95 * 1024 * 1024 });
    const buffer = fetched.buffer;
    if (!buffer?.length) throw new Error("Buffer kosong");
    const outType = fetched.type === "image" ? "image" : fetched.type === "audio" ? "audio" : "video";
    const title = resolved.title || "Media";
    const ctxInfo = saluranCtx();
    const itemCard = await dlCard(outType === "audio" ? "audio" : outType === "image" ? "gambar" : "video", { buffer }, [["Judul", String(title).slice(0, 40)]]);
    if (outType === "video") {
      if (buffer.length > 16 * 1024 * 1024) {
        await sock.sendMessage(m.chat, {
          document: buffer,
          mimetype: "video/mp4",
          fileName: title.replace(/[^\w\s-]/g, "").trim().slice(0, 40) + ".mp4",
          caption: (itemCard || title),
          contextInfo: ctxInfo,
        }, { quoted: m });
      } else {
        await sock.sendMessage(m.chat, {
          video: buffer,
          caption: (itemCard || title),
          contextInfo: ctxInfo,
        }, { quoted: m });
      }
    } else if (outType === "audio") {
      await sock.sendMessage(m.chat, {
        audio: buffer,
        mimetype: "audio/mpeg",
        fileName: title.replace(/[^\w\s-]/g, "").trim().slice(0, 40) + ".mp3",
        contextInfo: ctxInfo,
      }, { quoted: m });
      // kartu teks setelah audio (audio gak bisa caption)
      if (itemCard) await m.reply(itemCard);
    } else {
      await sock.sendMessage(m.chat, {
        image: buffer,
        caption: (itemCard || title),
        contextInfo: ctxInfo,
      }, { quoted: m });
    }

    await m.react("🐣");
    await m.reply(raraBerhasil("aio"));
  } catch (error) {
    console.error("[aio.js]:", error.message);
    await m.react("❌");
    m.reply(raraError('AIO', 'Ada error nih, coba lagi ya'));
  }
}

export { pluginConfig as config, handler };
