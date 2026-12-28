// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// ═════════════════════════════════════════════
// 🔹 Nonton Anime Hub — .nonton
// 🔹 Sumber zelapi.eu.cc/docs/anime (24 endpoint, 5 situs sumber).
// 🔹 FASE 1: ANIBIPLAY (reliable) + OTAKUDESU (subset ongoing/complete).
// 🔹 FASE 2 (14 Sep 2026): ANIMELOVERS dipasang dengan retry (~20-40%
//    sukses rate anti-bot upstream, retry 2x otomatis).
// 🔹 wotanim MASIH DITUNDA — 0/9 percobaan live sukses (403 konsisten).
// 🔹 animekompi DIKELUARKAN permanen — DNS mati (v6.animekompi.fun).
// 🔹 STRICT: error asli dari upstream ditampilkan, no fallback ngasal.
// ═════════════════════════════════════════════
import { zelAnimeGet, _setZelAnimeHttpForTest, _setZelAnimeKeyForTest, _setZelAnimeSleepForTest } from "../../src/scraper/zelanime.js";
import { raraWrap } from "../../src/lib/rara-menu-style.js";
import {
  renderAnibiplayHome,
  renderAnibiplaySearch,
  renderAnibiplayDetail,
  renderAnibiplayEpisode,
  renderAnibiplayExplore,
  renderOtakudesuList,
  renderAnimeloversList,
  renderAnimeloversDetail,
  renderAnimeloversStream,
} from "../../src/lib/rara-anime-render.js";

const pluginConfig = {
  name: "nonton",
  alias: ["anime2", "streamanime", "nontonanime"],
  category: "anime",
  description: "Cari & nonton info anime (anibiplay + animelovers + otakudesu) — episode, streaming, genre",
  usage: ".nonton <sumber> <aksi> [param]",
  example: ".nonton anibiplay cari one piece",
  isOwner: false, isPremium: false, isGroup: false, isPrivate: false,
  cooldown: 10, energi: 1, isEnabled: true,
};

const ANIMELOVERS_LIST_MODES = {
  ongoing: "Ongoing", baru: "Baru Upload", jadwal: "Jadwal", movie: "Movie", rekomendasi: "Rekomendasi",
};

function usageText() {
  return (
    `📺 *NONTON ANIME HUB*\n\n` +
    `📖 *CARA PAKAI:*\n` +
    `.nonton anibiplay home\n` +
    `.nonton anibiplay cari <judul>\n` +
    `.nonton anibiplay detail <slug>\n` +
    `.nonton anibiplay episode <slug> <nomor>\n` +
    `.nonton anibiplay explore [genre] [halaman]\n` +
    `.nonton otakudesu [ongoing|complete]\n` +
    `.nonton animelovers ongoing|baru|jadwal|movie|rekomendasi\n` +
    `.nonton animelovers cari <judul>\n` +
    `.nonton animelovers detail <slug>\n` +
    `.nonton animelovers nonton <slug>\n\n` +
    `Contoh:\n.nonton anibiplay cari one piece\n.nonton animelovers ongoing\n\n` +
    `_animelovers kadang diblokir upstream (anti-bot, ~20-40% sukses) — udah otomatis retry. wotanim masih ditunda, lagi diblokir total._`
  );
}

// Fallback KyioAPI (gratis tanpa key) buat sumber otakudesu saat zelapi mati / key kosong.
async function fetchKyioOtakudesu(action = "complete", q = "") {
  try {
    const usp = new URLSearchParams({ action });
    if (q) usp.set("q", q);
    const res = await fetch(`https://api.kyio.web.id/api/v2/anime/otakudesu?${usp.toString()}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36" },
      signal: AbortSignal.timeout(20000),
    });
    const json = await res.json().catch(() => null);
    return json?.status === true && Array.isArray(json.result) && json.result.length ? json.result : null;
  } catch { return null; }
}

async function handler(m) {
  try {
    const args = m.args || [];
    const source = (args[0] || "").toLowerCase();
    const action = (args[1] || "").toLowerCase();
    const rest = args.slice(2).join(" ").trim();

    if (!source || source === "list" || source === "help") {
      return m.reply(raraWrap("nonton", usageText(), "guide"));
    }

    if (source === "wotanim") {
      return m.reply(raraWrap("nonton",
        `⏳ Sumber *wotanim* belum dipasang — upstream-nya diblokir total (403) di semua percobaan.\nDitunda sampai sumbernya stabil.`, "info"));
    }
    if (source === "animekompi") {
      return m.reply(raraWrap("nonton", `❌ Sumber *animekompi* mati total (server down), gak dipasang.`, "error"));
    }

    if (!["anibiplay", "otakudesu", "animelovers"].includes(source)) {
      return m.reply(raraWrap("nonton", `Sumber gak dikenal. Pakai: anibiplay, animelovers, otakudesu.\n\n${usageText()}`, "guide"));
    }

    await m.react("🧠");

    // ── OTAKUDESU: satu-satunya action reliable = ongoing+complete list ──
    if (source === "otakudesu") {
      const otakAction = action === "ongoing" || action === "complete" ? action : "complete";
      const r = await zelAnimeGet("otakudesu", { action: otakAction });
      if (!r.ok) {
        const list = await fetchKyioOtakudesu(otakAction);
        if (list) {
          const lines = list.slice(0, 20).map((a, i) => {
            const meta = otakAction === "ongoing"
              ? `Ep ${a.episode ?? "?"} • ${a.jadwal_tayang || a.updated_at || "-"}`
              : `${a.total_episode ?? "?"} eps${a.rating ? ` • ⭐ ${a.rating}` : ""}`;
            return `${i + 1}. *${a.title || "?"}* — ${meta}`;
          });
          await m.react("🐣");
          return m.reply(raraWrap("nonton", `Anime *Otakudesu ${otakAction}* (sumber Kyio):\n\n${lines.join("\n")}\n\n_${list.length} anime (menampilkan ${Math.min(list.length, 20)})_`, "info"));
        }
        await m.react("❌");
        return m.reply(raraWrap("nonton", `❌ Otakudesu gagal: ${r.error}`, "error"));
      }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderOtakudesuList(r.data).join("\n"), "info"));
    }

    // ── ANIMELOVERS (retry 2x, anti-bot flaky) ──
    if (source === "animelovers") {
      if (!action) return m.reply(raraWrap("nonton", `Contoh: .nonton animelovers ongoing\n\n${usageText()}`, "guide"));

      if (ANIMELOVERS_LIST_MODES[action]) {
        const r = await zelAnimeGet(`animelovers/${action}`, {}, { retries: 3 });
        if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ AnimeLovers gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error")); }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversList(r.data, ANIMELOVERS_LIST_MODES[action]).join("\n"), "info"));
      }

      if (action === "cari" || action === "search") {
        if (!rest) return m.reply(raraWrap("nonton", "Contoh: .nonton animelovers cari one piece", "guide"));
        const r = await zelAnimeGet("animelovers/search", { q: rest }, { retries: 3 });
        if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Pencarian gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error")); }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversList(r.data, `Cari "${rest}"`).join("\n"), "info"));
      }

      if (action === "detail") {
        const slug = (args[2] || "").trim();
        if (!slug) return m.reply(raraWrap("nonton", "Contoh: .nonton animelovers detail <slug>", "guide"));
        const r = await zelAnimeGet("animelovers/detail", { slug }, { retries: 3 });
        if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Detail gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error")); }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversDetail(r.data).join("\n"), "info"));
      }

      if (action === "nonton" || action === "stream") {
        const slug = (args[2] || "").trim();
        if (!slug) return m.reply(raraWrap("nonton", "Contoh: .nonton animelovers nonton <slug>", "guide"));
        const r = await zelAnimeGet("animelovers/stream", { slug }, { retries: 3 });
        if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Streaming gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error")); }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversStream(r.data).join("\n"), "info"));
      }

      return m.reply(raraWrap("nonton", `Aksi *${action}* gak dikenal buat animelovers.\n\n${usageText()}`, "guide"));
    }

    // ── ANIBIPLAY ──
    if (action === "home" || !action) {
      const r = await zelAnimeGet("anibiplay/home");
      if (!r.ok) {
        // Key zelapi belum diisi → pakai fallback Kyio otakudesu ongoing.
        if (r.error === "API_KEY") {
          const list = await fetchKyioOtakudesu("ongoing");
          if (list) {
            const lines = list.slice(0, 20).map((a, i) => `${i + 1}. *${a.title || "?"}* — Ep ${a.episode ?? "?"} • ${a.jadwal_tayang || a.updated_at || "-"}`);
            await m.react("🐣");
            return m.reply(raraWrap("nonton", `Anime *Ongoing* (sumber Kyio):\n\n${lines.join("\n")}\n\n_${list.length} anime (menampilkan ${Math.min(list.length, 20)})_`, "info"));
          }
        }
        await m.react("❌");
        return m.reply(raraWrap("nonton", `❌ Gagal ambil home: ${r.error}`, "error"));
      }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplayHome(r.data).join("\n"), "info"));
    }

    if (action === "cari" || action === "search") {
      if (!rest) return m.reply(raraWrap("nonton", "Contoh: .nonton anibiplay cari one piece", "guide"));
      const r = await zelAnimeGet("anibiplay/search", { q: rest });
      if (!r.ok) {
        if (r.error === "API_KEY") {
          const list = await fetchKyioOtakudesu("search", rest);
          if (list) {
            const lines = list.slice(0, 20).map((a, i) => `${i + 1}. *${a.title || "?"}*${a.rating ? ` — ⭐ ${a.rating}` : ""}${a.status ? ` • ${a.status}` : ""}`);
            await m.react("🐣");
            return m.reply(raraWrap("nonton", `Hasil pencarian *"${rest}"* (sumber Kyio):\n\n${lines.join("\n")}`, "info"));
          }
        }
        await m.react("❌");
        return m.reply(raraWrap("nonton", `❌ Pencarian gagal: ${r.error}`, "error"));
      }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplaySearch(r.data).join("\n"), "info"));
    }

    if (action === "detail") {
      const slug = (args[2] || "").trim();
      if (!slug) return m.reply(raraWrap("nonton", "Contoh: .nonton anibiplay detail one-piece", "guide"));
      const r = await zelAnimeGet(`anibiplay/detail/${encodeURIComponent(slug)}`);
      if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Detail gagal: ${r.error}`, "error")); }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplayDetail(r.data).join("\n"), "info"));
    }

    if (action === "episode" || action === "ep") {
      const slug = (args[2] || "").trim();
      const ep = (args[3] || "").trim();
      if (!slug || !ep) return m.reply(raraWrap("nonton", "Contoh: .nonton anibiplay episode one-piece 1", "guide"));
      const r = await zelAnimeGet("anibiplay/episode", { slug, ep });
      if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Episode gagal: ${r.error}`, "error")); }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplayEpisode(r.data).join("\n"), "info"));
    }

    if (action === "explore" || action === "genre") {
      const genre = (args[2] || "").trim();
      const page = (args[3] || "1").trim();
      const r = await zelAnimeGet("anibiplay/explore", { genre, page });
      if (!r.ok) { await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Explore gagal: ${r.error}`, "error")); }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplayExplore(r.data).join("\n"), "info"));
    }

    return m.reply(raraWrap("nonton", `Aksi *${action}* gak dikenal buat anibiplay.\n\n${usageText()}`, "guide"));
  } catch (err) {
    await m.react("❌");
    console.error("[nonton]", err?.message);
    return m.reply(raraWrap("nonton", `❌ *GAGAL: ${err?.message || "error"}*`, "error"));
  }
}

export { pluginConfig as config, handler, _setZelAnimeHttpForTest, _setZelAnimeKeyForTest, _setZelAnimeSleepForTest };
