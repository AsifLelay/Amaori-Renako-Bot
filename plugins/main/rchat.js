import { router9Chat, ROUTER9_DEFAULT_MODEL } from "../../src/lib/rara-9router-local.js";
import { getDatabase } from "../../src/lib/rara-database.js";
import { appendTurn, toMessages } from "../../src/lib/rara-ai-session.js";
import { raraBox } from "../../src/lib/rara-menu-style.js";

const pluginConfig = {
  name: "rchat",
  alias: ["routerchat", "9rchat"],
  category: "main",
  description: "Chat dengan AI melalui 9Router lokal",
  usage: ".rchat <pesan>",
  example: ".rchat halo, jelaskan fotosintesis",
  isOwner: false,
  isPremium: false,
  isGroup: true,
  isPrivate: true,
  cooldown: 5,
  energi: 0,
  isEnabled: true,
};

async function handler(m, { args = [] } = {}) {
  const prompt = args.map(String).join(" ").trim();
  if (!prompt) return m.reply(raraBox("9Router Chat", ["Kirim pesan setelah command.", "Contoh: .rchat halo"]));

  try {
    await m.react("⏳");
    const db = getDatabase();
    const model = db.data?.router9?.prefs?.[m.chat] || ROUTER9_DEFAULT_MODEL;
    const sessionKey = `satuan:${m.sender}`;
    const response = await router9Chat({
      model,
      user: prompt,
      history: toMessages(sessionKey),
    });
    appendTurn(sessionKey, prompt, response.text);
    await m.react("🐣");
    // __plain: lewati kartu interactive V1 yang bisa dibuang senyap WA
    return m.reply(`${response.text}\n\n— via 9Router Lokal • ${response.model} • ${response.latencyMs}ms`, { __plain: true });
  } catch (error) {
    console.error("[rchat]", error.message);
    await m.react("❌");
    return m.reply(raraBox("9Router Chat", [
      "Chat 9Router gagal.",
      String(error.message || "Kesalahan tidak diketahui").slice(0, 220),
      "Cek: .9router status",
    ]), { __noCard: true, __plain: true });
  }
}

export { pluginConfig as config, handler };
