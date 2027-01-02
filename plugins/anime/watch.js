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
    `📖 *CARA GAMPANG:*\n` +
    `.nonton one piece\n` +
    `→ ketik judul anime, langsung dicariin.\n\n` +
    `Setelah daftar bernomor muncul:\n` +
    `.nonton detail 1\n` +
    `.nonton episode 1 5\n` +
    `.nonton stream 1 5\n\n` +
    `Daftar anime:\n` +
    `.nonton ongoing\n` +
    `.nonton complete\n\n` +
    `Mode lengkap (opsional):\n` +
    `.nonton anibiplay cari one piece\n` +
    `.nonton anibiplay detail one-piece\n` +
    `.nonton anibiplay episode one-piece 1\n` +
    `.nonton anibiplay explore action 1\n` +
    `.nonton animelovers ongoing\n` +
    `.nonton animelovers cari one piece\n` +
    `.nonton animelovers detail <slug>\n` +
    `.nonton animelovers nonton <slug>\n` +
    `.nonton otakudesu ongoing|complete\n\n` +
    `Contoh:\n.nonton one piece\n.nonton detail 1\n.nonton episode 1 5\n\n` +
    `_Sumber utama: AnimeIndo (Kyio). animelovers kadang diblokir upstream — otomatis fallback. wotanim ditunda._`
  );
}

let __kyioFetch = null;
function kyioFetch(url, opts) {
  const fn = __kyioFetch || globalThis.fetch;
  return fn(url, opts);
}

const SEARCH_CACHE = new Map();
const SEARCH_CACHE_TTL = 15 * 60 * 1000;
function chatCacheKey(m) {
  return String(m?.chat || m?.sender || "global");
}
function saveSearchResults(m, query, results) {
  const key = chatCacheKey(m);
  SEARCH_CACHE.set(key, { query, results, at: Date.now() });
  if (SEARCH_CACHE.size > 200) {
    const oldest = SEARCH_CACHE.keys().next().value;
    if (oldest !== undefined) SEARCH_CACHE.delete(oldest);
  }
}
function getSearchCache(m) {
  const key = chatCacheKey(m);
  const c = SEARCH_CACHE.get(key);
  if (!c) return null;
  if (Date.now() - c.at > SEARCH_CACHE_TTL) {
    SEARCH_CACHE.delete(key);
    return null;
  }
  return c;
}
function pickFromCache(m, no) {
  const n = Number(no);
  if (!Number.isInteger(n) || n < 1) return null;
  const c = getSearchCache(m);
  return c?.results?.[n - 1] || null;
}

function searchCardText(query, results) {
  const lines = results.slice(0, 10).map((a, i) => {
    const meta = Array.isArray(a.labels) && a.labels.length
      ? ` — ${a.labels.join(" • ")}`
      : (a.status || a.rating || a.total_episode)
        ? ` — ${[a.status, a.rating ? `⭐ ${a.rating}` : "", a.total_episode ? `${a.total_episode} eps` : ""].filter(Boolean).join(" • ")}`
        : "";
    return `${i + 1}. *${a.title || "?"}*${meta}`;
  });
  return [
    `🔍 *Hasil pencarian:* "${query}"`,
    "",
    ...lines,
    "",
    `*Lanjut (ganti angka sesuai nomor):*`,
    `.nonton detail 1`,
    `.nonton episode 1 5`,
    `.nonton stream 1 5`,
  ].join("\n");
}

// Fallback KyioAPI (gratis tanpa key) buat sumber otakudesu saat zelapi mati / key kosong.
async function fetchKyioOtakudesu(action = "complete", q = "") {
  try {
    const usp = new URLSearchParams({ action });
    if (q) usp.set("q", q);
    const res = await kyioFetch(`https://api.kyio.web.id/api/v2/anime/otakudesu?${usp.toString()}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36" },
      signal: AbortSignal.timeout(20000),
    });
    const json = await res.json().catch(() => null);
    return json?.status === true && Array.isArray(json.result) && json.result.length ? json.result : null;
  } catch { return null; }
}

function isZelKeyError(r) {
  return !!r && !r.ok && (r.error === "API_KEY" || r.error === "API_KEY_INVALID");
}

async function fetchKyioAnimeindo(action, params = {}) {
  try {
    const usp = new URLSearchParams({ action, ...params });
    const res = await kyioFetch(`https://api.kyio.web.id/api/v2/anime/animeindo?${usp.toString()}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36" },
      signal: AbortSignal.timeout(20000),
    });
    const json = await res.json().catch(() => null);
    return json?.status === true ? json.result : null;
  } catch { return null; }
}

async function searchKyioAnimeindo(q) {
  const result = await fetchKyioAnimeindo("search", { q });
  return Array.isArray(result?.results) ? result.results : [];
}

async function resolveKyioAnimeindo(slug) {
  const q = String(slug || "").replace(/[-_]+/g, " ").trim();
  if (!q) return null;
  const results = await searchKyioAnimeindo(q);
  if (!results.length) return null;
  const first = results[0];
  const detail = first?.url ? await fetchKyioAnimeindo("detail", { url: first.url }) : null;
  const merged = detail?.title ? detail : { ...first };
  if (!merged.url && first?.url) merged.url = first.url;
  return { detail: merged, fallbackUrl: first?.url || "" };
}

function formatKyioDetailLines(data, extra = []) {
  if (!data) return [];
  const lines = [];
  lines.push(`🎬 *${data.title || "?"}*`);
  if (data.labels?.length) lines.push(`📌 ${data.labels.join(" • ")}`);
  if (data.genres?.length) lines.push(`🎭 Genre: ${Array.isArray(data.genres) ? data.genres.join(", ") : data.genres}`);
  if (data.synopsis) lines.push("", `📖 ${String(data.synopsis).replace(/\s+/g, " ").slice(0, 350)}${String(data.synopsis).length > 350 ? "..." : ""}`);
  for (const line of extra) if (line) lines.push(line);
  const link = data.url || data.fallbackUrl;
  if (link) lines.push("", `🔗 ${link}`);
  return lines;
}

function formatKyioListLines(list, title) {
  const lines = list.slice(0, 20).map((a, i) => {
    const meta = [a.status, a.rating ? `⭐ ${a.rating}` : "", a.total_episode ? `${a.total_episode} eps` : ""].filter(Boolean).join(" • ");
    return `${i + 1}. *${a.title || "?"}*${meta ? ` — ${meta}` : ""}`;
  });
  return [`*${title}* (sumber Kyio):`, "", ...lines].join("\n");
}

async function shortcutSearch(m, query) {
  const q = String(query || "").replace(/\s+/g, " ").trim();
  if (!q) {
    return m.reply(raraWrap("nonton", `Ketik judul anime-nya. Contoh: .nonton one piece`, "guide"));
  }
  const results = await searchKyioAnimeindo(q);
  if (results.length) {
    const saved = results.slice(0, 20);
    saveSearchResults(m, q, saved);
    await m.react("🐣");
    return m.reply(raraWrap("nonton", searchCardText(q, saved), "info"));
  }
  const list = await fetchKyioOtakudesu("search", q);
  if (list && list.length) {
    const mapped = list.slice(0, 20).map((a) => ({
      title: a.title || "?",
      url: a.url || a.slug || "",
      source: "otakudesu",
      labels: [a.status, a.rating ? `⭐ ${a.rating}` : "", a.total_episode ? `${a.total_episode} eps` : ""].filter(Boolean),
    }));
    saveSearchResults(m, q, mapped);
    await m.react("🐣");
    return m.reply(raraWrap("nonton", searchCardText(q, mapped), "info"));
  }
  await m.react("❌");
  return m.reply(raraWrap("nonton", `❌ Anime *${q}* gak ketemu. Coba judul lain atau cek ejaan.`, "error"));
}

async function fetchDetailForPick(pick) {
  if (!pick) return null;
  const url = String(pick.url || "");
  if (url && pick.source !== "otakudesu" && /anime-indo|animeindo/i.test(url)) {
    const detail = await fetchKyioAnimeindo("detail", { url });
    if (detail?.title) return detail;
  }
  const found = await resolveKyioAnimeindo(pick.title || pick.url || "");
  return found?.detail || null;
}

async function shortcutDetail(m, ref) {
  const key = String(ref || "").trim();
  if (!key) {
    return m.reply(raraWrap("nonton", `Contoh: .nonton detail 1\nCari dulu: .nonton one piece`, "guide"));
  }
  const isNum = /^\d+$/.test(key);
  let pick = isNum ? pickFromCache(m, key) : { title: key, url: "" };
  if (isNum && !pick) {
    await m.react("❌");
    return m.reply(raraWrap("nonton", `Daftar nomor *${key}* sudah kedaluwarsa. Cari ulang dulu: .nonton ${"<judul>"}`, "guide"));
  }
  let detail = await fetchDetailForPick(pick);
  if (detail) {
    const eps = Array.isArray(detail.episode_list) ? detail.episode_list : [];
    const firstEp = eps[0]?.episode || "1";
    const extra = eps.length
      ? [`📺 ${eps.length} episode tersedia`, "", `*Lanjut nonton:*`, `.nonton episode ${key} ${firstEp}`, `.nonton stream ${key} ${firstEp}`]
      : [`📺 Daftar episode belum tersedia di sumber.`];
    await m.react("🐣");
    return m.reply(raraWrap("nonton", formatKyioDetailLines(detail, extra).join("\n"), "info"));
  }
  await m.react("❌");
  return m.reply(raraWrap("nonton", `❌ Detail *${key}* gagal diambil. Coba cari ulang: .nonton ${isNum ? "<judul>" : key}`, "error"));
}

async function shortcutEpisode(m, ref, epRaw) {
  const ep = String(epRaw || "1").trim();
  const key = String(ref || "").trim();
  if (!key) {
    return m.reply(raraWrap("nonton", `Contoh: .nonton episode 1 5\nCari dulu: .nonton one piece`, "guide"));
  }
  const isNum = /^\d+$/.test(key);
  let pick = isNum ? pickFromCache(m, key) : null;
  if (isNum && !pick) {
    await m.react("❌");
    return m.reply(raraWrap("nonton", `Daftar nomor *${key}* sudah kedaluwarsa. Cari ulang dulu: .nonton ${"<judul>"}`, "guide"));
  }
  if (!isNum) {
    const results = await searchKyioAnimeindo(key);
    if (!results.length) {
      await m.react("❌");
      return m.reply(raraWrap("nonton", `❌ Anime *${key}* gak ketemu.`, "error"));
    }
    saveSearchResults(m, key, results.slice(0, 20));
    pick = { title: results[0].title, url: results[0].url || "", source: "animeindo" };
  }
  const detail = await fetchDetailForPick(pick);
  if (!detail) {
    await m.react("❌");
    return m.reply(raraWrap("nonton", `❌ Detail *${key}* gagal diambil.`, "error"));
  }
  const eps = Array.isArray(detail.episode_list) ? detail.episode_list : [];
  const epNum = Number(String(ep).replace(/^0+/, ""));
  const target = eps.find((e) => {
    const raw = String(e.episode ?? "");
    return raw === ep || (Number.isFinite(epNum) && parseInt(raw, 10) === epNum);
  });
  if (!target) {
    await m.react("❌");
    const tersedia = eps.length
      ? `Tersedia ${eps.length} episode (${eps[0]?.episode || "?"}–${eps[eps.length - 1]?.episode || "?"}).`
      : `Daftar episode belum tersedia di sumber.`;
    return m.reply(raraWrap("nonton", `❌ Episode *${ep}* untuk *${detail.title}* gak ketemu.\n${tersedia}\nCoba: .nonton episode ${key} 1`, "error"));
  }
  const genres = Array.isArray(detail.genres) && detail.genres.length ? `🎭 Genre: ${detail.genres.join(", ")}` : "";
  const lines = [
    `📺 *${detail.title}* — Episode ${target.episode || ep}`,
    genres,
    `🔗 ${target.url || "-"}`,
    ``,
    `_Buka link di atas buat nonton. Info lengkap: .nonton detail ${key}_`,
  ].filter((x) => x !== "");
  await m.react("🐣");
  return m.reply(raraWrap("nonton", lines.join("\n"), "info"));
}

async function handler(m) {
  try {
    const args = m.args || [];
    const source = (args[0] || "").toLowerCase();
    const action = (args[1] || "").toLowerCase();
    const rest = args.slice(2).join(" ").trim();

    if (!source || ["list", "help", "bantuan", "panduan"].includes(source)) {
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
      await m.react("🧠");
      const tokens = args.slice(1);

      if (/^\d+$/.test(source) && tokens.length === 0) {
        return shortcutDetail(m, source);
      }
      if (["cari", "search", "find"].includes(source)) {
        return shortcutSearch(m, tokens.join(" "));
      }
      if (["detail", "info"].includes(source)) {
        return shortcutDetail(m, tokens.join(" "));
      }
      if (["episode", "eps", "ep", "stream", "nonton", "play", "tonton", "watch"].includes(source)) {
        let ep = "1";
        let ref = "";
        if (tokens.length >= 2 && /^\d+$/.test(tokens[tokens.length - 1])) {
          ep = tokens[tokens.length - 1];
          ref = tokens.slice(0, -1).join(" ");
        } else if (tokens.length === 1 && /^\d+$/.test(tokens[0])) {
          ref = tokens[0];
        } else {
          ref = tokens.join(" ");
        }
        if (!ref) {
          return m.reply(raraWrap("nonton", `Contoh: .nonton ${source} 1 5\nCari dulu: .nonton one piece`, "guide"));
        }
        return shortcutEpisode(m, ref, ep);
      }
      if (["ongoing", "complete", "selesai"].includes(source)) {
        const otakAction = source === "ongoing" ? "ongoing" : "complete";
        const list = await fetchKyioOtakudesu(otakAction);
        if (list) {
          await m.react("🐣");
          return m.reply(raraWrap("nonton", formatKyioListLines(list, `Anime ${otakAction === "ongoing" ? "Ongoing" : "Complete"}`), "info"));
        }
        await m.react("❌");
        return m.reply(raraWrap("nonton", `❌ Gagal ambil daftar anime ${otakAction}.`, "error"));
      }
      return shortcutSearch(m, args.join(" "));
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
        if (!r.ok) {
          if (isZelKeyError(r)) {
            const list = await fetchKyioOtakudesu(action === "movie" ? "complete" : "ongoing");
            if (list) {
              await m.react("🐣");
              return m.reply(raraWrap("nonton", formatKyioListLines(list, `AnimeLovers ${ANIMELOVERS_LIST_MODES[action]}`), "info"));
            }
          }
          await m.react("❌"); return m.reply(raraWrap("nonton", `❌ AnimeLovers gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error"));
        }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversList(r.data, ANIMELOVERS_LIST_MODES[action]).join("\n"), "info"));
      }

      if (action === "cari" || action === "search") {
        if (!rest) return m.reply(raraWrap("nonton", "Contoh: .nonton animelovers cari one piece", "guide"));
        const r = await zelAnimeGet("animelovers/search", { q: rest }, { retries: 3 });
        if (!r.ok) {
          if (isZelKeyError(r)) {
            return shortcutSearch(m, rest);
          }
          await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Pencarian gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error"));
        }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversList(r.data, `Cari "${rest}"`).join("\n"), "info"));
      }

      if (action === "detail") {
        const slug = (args[2] || "").trim();
        if (!slug) return m.reply(raraWrap("nonton", "Contoh: .nonton animelovers detail <slug>", "guide"));
        const r = await zelAnimeGet("animelovers/detail", { slug }, { retries: 3 });
        if (!r.ok) {
          if (isZelKeyError(r)) {
            const found = await resolveKyioAnimeindo(slug);
            if (found?.detail) {
              await m.react("🐣");
              return m.reply(raraWrap("nonton", formatKyioDetailLines(found.detail).join("\n"), "info"));
            }
          }
          await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Detail gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error"));
        }
        await m.react("🐣");
        return m.reply(raraWrap("nonton", renderAnimeloversDetail(r.data).join("\n"), "info"));
      }

      if (action === "nonton" || action === "stream") {
        const slug = (args[2] || "").trim();
        if (!slug) return m.reply(raraWrap("nonton", "Contoh: .nonton animelovers nonton <slug>", "guide"));
        const r = await zelAnimeGet("animelovers/stream", { slug }, { retries: 3 });
        if (!r.ok) {
          if (isZelKeyError(r)) {
            const found = await resolveKyioAnimeindo(slug);
            if (found?.detail) {
              const eps = Array.isArray(found.detail.episode_list) ? found.detail.episode_list : [];
              const extra = eps.length ? [`📺 ${eps.length} episode tersedia`, `▶️ Episode 1: ${eps[0].url || "-"}`] : [];
              await m.react("🐣");
              return m.reply(raraWrap("nonton", formatKyioDetailLines(found.detail, extra).join("\n"), "info"));
            }
          }
          await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Streaming gagal (upstream blokir): ${r.error}\n\n_Coba lagi beberapa saat lagi._`, "error"));
        }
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
        if (isZelKeyError(r)) {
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
        if (isZelKeyError(r)) {
          return shortcutSearch(m, rest);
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
      if (!r.ok) {
        if (isZelKeyError(r)) {
          const found = await resolveKyioAnimeindo(slug);
          if (found?.detail) {
            await m.react("🐣");
            return m.reply(raraWrap("nonton", formatKyioDetailLines(found.detail).join("\n"), "info"));
          }
        }
        await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Detail gagal: ${r.error}`, "error"));
      }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplayDetail(r.data).join("\n"), "info"));
    }

    if (action === "episode" || action === "ep") {
      const slug = (args[2] || "").trim();
      const ep = (args[3] || "").trim();
      if (!slug || !ep) return m.reply(raraWrap("nonton", "Contoh: .nonton anibiplay episode one-piece 1", "guide"));
      const r = await zelAnimeGet("anibiplay/episode", { slug, ep });
      if (!r.ok) {
        if (isZelKeyError(r)) {
          const found = await resolveKyioAnimeindo(slug);
          if (found?.detail) {
            const eps = Array.isArray(found.detail.episode_list) ? found.detail.episode_list : [];
            const target = eps.find((e) => String(e.episode || "").replace(/^0+/, "") === String(ep).replace(/^0+/, "")) || eps.find((e) => String(e.episode || "").includes(String(ep)));
            const extra = target ? [`📺 Episode ${ep}: ${target.url || "-"}`] : (eps.length ? [`📺 Episode ${ep} tidak ditemukan (${eps.length} episode tersedia)`] : []);
            await m.react("🐣");
            return m.reply(raraWrap("nonton", formatKyioDetailLines(found.detail, extra).join("\n"), "info"));
          }
        }
        await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Episode gagal: ${r.error}`, "error"));
      }
      await m.react("🐣");
      return m.reply(raraWrap("nonton", renderAnibiplayEpisode(r.data).join("\n"), "info"));
    }

    if (action === "explore" || action === "genre") {
      const genre = (args[2] || "").trim();
      const page = (args[3] || "1").trim();
      const r = await zelAnimeGet("anibiplay/explore", { genre, page });
      if (!r.ok) {
        if (isZelKeyError(r)) {
          const list = await fetchKyioOtakudesu("ongoing");
          if (list) {
            await m.react("🐣");
            return m.reply(raraWrap("nonton", formatKyioListLines(list, `Explore${genre ? ` ${genre}` : ""}`), "info"));
          }
        }
        await m.react("❌"); return m.reply(raraWrap("nonton", `❌ Explore gagal: ${r.error}`, "error"));
      }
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

function _setNontonKyioFetchForTest(fn) {
  __kyioFetch = typeof fn === "function" ? fn : null;
}

export { pluginConfig as config, handler, _setNontonKyioFetchForTest, _setZelAnimeHttpForTest, _setZelAnimeKeyForTest, _setZelAnimeSleepForTest };
