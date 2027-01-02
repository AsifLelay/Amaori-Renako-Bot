// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
import { mediaResultCard, probeBuffer, probeMedia } from "../../src/lib/rara-media-result.js";
import { raraWrap } from "../../src/lib/rara-menu-style.js";
import { fetchAnimeReaction, downloadReaction } from "../../src/lib/rara-anime-reaction.js";

const REACTION_MAP = {
  animereact: "waifu", animehug: "hug", animekiss: "kiss", animecry: "cry",
  animeblush: "blush", animepat: "pat", animeslap: "slap", animewave: "wave",
  animehappy: "happy", animenom: "nom", animebite: "bite", animedance: "dance",
  animepoke: "poke", animehandhold: "handhold", animewink: "wink",
};

const REACTION_LABELS = {
  hug: "peluk", kiss: "cium", cry: "nangis", blush: "salting",
  pat: "belai", slap: " tampar", wave: "sapa", happy: "senang",
  nom: "nom", bite: "gigit", dance: "joget", poke: "colok",
  handhold: "genggam tangan", wink: "kedip", waifu: "waifu",
};

const pluginConfig = {
  name: "animereact",
  alias: ["animereact"],
  category: "anime",
  description: "Anime reaction GIF/image (hug, kiss, cry, blush, dll)",
  usage: ".animehug @tag (atau .animekiss, .animecry, dll)",
  example: ".animehug @628xxx",
  isOwner: false, isPremium: false, isGroup: false, isPrivate: false,
  cooldown: 5, energi: 1, isEnabled: true,
};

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

async function handler(m, { sock }) {
  try {
    const cmd = m.command || "animereact";
    const type = REACTION_MAP[cmd] || "waifu";
    const label = REACTION_LABELS[type] || type;

    await m.react("🕒");
    const fetched = await fetchAnimeReaction({ best: type });
    if (!fetched?.url) {
      await m.react("❌");
      return m.reply(raraWrap("animereact", "Gagal ambil anime reaction. Coba lagi.", "error"));
    }
    const { url, source } = fetched;

    const buffer = await downloadReaction(url, source);

    let target = "";
    let mentions = [];
    if (m.mentionedJid && m.mentionedJid.length > 0) {
      target = `@${m.mentionedJid[0].split("@")[0]}`;
      mentions = m.mentionedJid;
    } else {
      target = "seseorang";
    }

    await m.react("🐣");
    const senderName = m.pushName || "kamu";
    const caption = `${senderName} ${label} ${target} 💕`;
    const eng = source;
    const isGif = /\.gif(?:[?#]|$)/i.test(url);
    const card = await dlCard(isGif ? "gif" : "gambar", { buffer }, [["Aksi", String(label || "Reaction")], ["Target", target], ["Engine", eng]]);
    const fullCap = card ? `${caption}\n\n${card}` : caption;
    if (isGif) {
      return await sock.sendMessage(m.chat, { video: buffer, gifPlayback: true, caption: fullCap, mentions }, { quoted: m });
    }
    return await sock.sendMessage(m.chat, { image: buffer, caption: fullCap, mentions }, { quoted: m });
  } catch (err) {
    console.error("animereact error:", err);
    await m.react("❌");
    return m.reply(raraWrap("animereact", err.message || "Error", "error"));
  }
}

export { pluginConfig as config, handler };
