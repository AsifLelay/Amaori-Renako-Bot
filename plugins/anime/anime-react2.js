// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
import { mediaResultCard, probeBuffer, probeMedia } from "../../src/lib/rara-media-result.js";
import { raraWrap } from "../../src/lib/rara-menu-style.js";
import te from "../../src/lib/rara-error.js";
import { fetchAnimeReaction, downloadReaction } from "../../src/lib/rara-anime-reaction.js";

// Reactions V2: kategori reaction GIF + gambar anime (lewat helper reaction)
const RX_MAP = {
  animeawoo: { best: "kitsune", fallbackLife: "fox_girl", label: "Awoo~" },
  animebonk: { best: "bonk", label: "Bonk!" },
  animebully: { best: "bonk", label: "Bully" },
  animecringe: { best: "facepalm", label: "Cringe" },
  animeglomp: { best: "hug", label: "Glomp!" },
  animekill: { best: "shoot", label: "Kill" },
  animelick: { best: "nom", label: "Lick" },
  animemegumin: { best: "waifu", label: "Megumin!" },
  animeshinobu: { best: "waifu", label: "Shinobu~" },
  animesmug: { best: "smug", label: "Smug" },
  animesmug2: { best: "smug", label: "Smug" },
  animespank: { best: "slap", label: "Spank!" },
  animetickle: { best: "tickle", label: "Tickle!" },
  animetickle2: { best: "tickle", label: "Tickle!" },
  animeyeet: { best: "yeet", label: "Yeet!" },
  animecuddle: { best: "cuddle", label: "Cuddle~" },
  animewaifu2: { best: "waifu", life: "waifu", label: "Waifu~" },
  animesmile: { best: "smile", label: "Smile~" },
  animefeed: { best: "feed", life: "feed", label: "Feed~" },
  animefoxgirl: { life: "fox_girl", fallbackBest: "kitsune", label: "Fox Girl~" },
  animegecg: { life: "gecg", fallbackBest: "waifu", label: "GECG" },
  animegoose: { life: "goose", label: "Goose!" },
  animelizard: { life: "lizard", label: "Random lizard" },
  animemeow: { life: "meow", fallbackBest: "neko", label: "Meow~" },
  animewoof: { life: "woof", fallbackBest: "neko", label: "Woof!" },
  animeavatar: { life: "avatar", label: "Anime Avatar" },
  animewallpaper2: { life: "wallpaper", label: "Anime Wallpaper" },
  anime8ball: { life: "8ball", label: "8ball" },
};

// Command yang sudah punya plugin reaction sendiri — biarkan plugin individual menang.
const DUPLICATE_INDIVIDUAL = new Set([
  "animebonk", "animebully", "animecringe", "animecuddle", "animefeed",
  "animeglomp", "animekill", "animelick", "animesmile", "animesmug",
  "animetickle", "animeyeet",
]);

const pluginConfig = {
  name: "animeawoo",
  alias: Object.keys(RX_MAP).filter((k) => !DUPLICATE_INDIVIDUAL.has(k)),
  category: "anime",
  description: "Anime reaction GIF V2 (awoo, bonk, bully, cringe, glomp, kill, lick, megumin, shinobu, smug, spank, tickle, yeet, cuddle, smile, feed, foxgirl, gecg, goose, lizard, meow, woof, avatar, wallpaper, 8ball)",
  usage: ".animeawoo @tag (atau .animebonk, .animekill, .animelick, dll)",
  example: ".animebonk @628xxx",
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
    const cmd = m.command || "animeawoo";
    const rx = RX_MAP[cmd] || RX_MAP["animeawoo"];
    const from = m.key.remoteJid;

    await sock.sendMessage(from, { react: { text: "🕒", key: m.key } });

    const fetched = await fetchAnimeReaction(rx);
    const url = fetched?.url || "";
    const source = fetched?.source || "";

    if (!url) {
      await sock.sendMessage(from, { react: { text: "❌", key: m.key } });
      return m.reply(raraWrap(cmd, te(m.prefix, m.command, m.pushName), "error"));
    }

    // Cek jika disebut seseorang
    const mentioned = m.quoted?.sender || (m.mentionedJid?.length ? m.mentionedJid[0] : null);
    let caption = rx.label;
    if (mentioned && mentioned !== m.sender) {
      const targetName = mentioned.split("@")[0];
      caption = `@${m.sender.split("@")[0]} ${rx.label} @${targetName}`;
    }
    const mentions = mentioned ? [mentioned, m.sender] : [];

    const targetLabel = mentioned && mentioned !== m.sender ? "@" + mentioned.split("@")[0] : m.pushName || m.sender;
    const eng = source;
    let buffer = null;
    try { buffer = await downloadReaction(url, source); } catch { buffer = null; }

    if (buffer) {
      const isGif = /\.gif(?:[?#]|$)/i.test(url);
      const card = await dlCard(isGif ? "gif" : "gambar", { buffer }, [["Aksi", String(rx.label || "Reaction")], ["Target", targetLabel], ["Engine", eng]]);
      const fullCap = card ? `${caption}\n\n${card}` : caption;
      if (isGif) {
        await sock.sendMessage(from, { video: buffer, gifPlayback: true, caption: fullCap, mentions }, { quoted: m });
      } else {
        await sock.sendMessage(from, { image: buffer, caption: fullCap, mentions }, { quoted: m });
      }
    } else {
      const card = await dlCard("gambar", { url }, [["Aksi", String(rx.label || "Reaction")], ["Target", targetLabel], ["Engine", eng]]);
      const fullCap = card ? `${caption}\n\n${card}` : caption;
      await sock.sendMessage(from, { image: { url }, caption: fullCap, mentions }, { quoted: m });
    }

    await sock.sendMessage(from, { react: { text: "🐣", key: m.key } });
  } catch (err) {
    const from = m.key.remoteJid;
    console.error("anime-react2 error:", err);
    await sock.sendMessage(from, { react: { text: "❌", key: m.key } });
    return m.reply(raraWrap(m.command, te(m.prefix, m.command, m.pushName), "error"));
  }
}

export { pluginConfig as config, handler };
