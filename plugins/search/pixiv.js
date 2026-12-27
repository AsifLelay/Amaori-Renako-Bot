// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
import { pixivImageBuffer, pixivSearch } from "../../src/scraper/pixiv.js";
import { raraWrap } from "../../src/lib/rara-menu-style.js";
const pluginConfig = {
  name: "pixiv",
  alias: ["pixiv"],
  category: "search",
  description: "Cari artwork di Pixiv",
  usage: ".pixiv <query> [--jumlah 1-10]",
  example: ".pixiv rem --jumlah 3",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 5,
  energi: 2,
  isEnabled: true,
};

async function handler(m, { sock }) {
  try {
    const rawQuery = (m.args || []).join(" ").trim();
    const countMatch = rawQuery.match(/(?:^|\s)--jumlah(?:=|\s+)(\d+)(?=\s|$)/i);
    const requestedCount = countMatch ? Math.min(10, Math.max(1, Number(countMatch[1]))) : 1;
    const query = rawQuery.replace(/(?:^|\s)--jumlah(?:=|\s+)\d+(?=\s|$)/ig, " ").trim();

    if (!query) {
      return m.reply(raraWrap("Pixiv", `Masukkan kata kunci pencarian. Default 1 hasil; untuk lebih banyak gunakan:\n.pixiv rem --jumlah 3\nMaksimum 10 hasil.`), { commandName: "pixiv" });
    }
    const results = await pixivSearch(query, requestedCount);
    if (!results.length) {
      return m.reply(raraWrap("pixiv", `❌ *tidak ditemukan hasil untuk:* ${query}`));
    }

    for (const art of results) {
      if (!art.imageUrl) continue;
      try {
        const image = await pixivImageBuffer(art.imageUrl);
        await sock.sendMessage(
          m.chat,
          {
            image,
            caption: `🎨 *${art.title}*\n👤 ${art.userName}\n📐 ${art.width}×${art.height} · ${art.pageCount} halaman\n🔗 ${art.url}`,
          },
          { quoted: m },
        );
      } catch (imageError) {
        console.warn(`[Pixiv Search] Gambar ${art.id} gagal dikirim:`, imageError.message);
      }
    }
  } catch (error) {
    console.error("[Pixiv Search]", error.message);
    return m.reply(raraWrap("Pixiv", `Pencarian Pixiv gagal: ${String(error.message || "terjadi kesalahan").slice(0, 180)}`));
  }
}

export { pluginConfig as config, handler };
