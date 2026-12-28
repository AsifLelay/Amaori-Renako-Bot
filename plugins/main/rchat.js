import {
  router9Chat,
  router9Models,
  ROUTER9_DEFAULT_MODEL,
} from "../../src/lib/rara-9router-local.js";
import { getDatabase } from "../../src/lib/rara-database.js";
import { appendTurn, toMessages } from "../../src/lib/rara-ai-session.js";
import { raraBox } from "../../src/lib/rara-menu-style.js";
import { searchWeb, fetchPagePreview } from "../../src/lib/rara-websearch.js";

const pluginConfig = {
  name: "rchat",
  alias: ["routerchat", "9rchat"],
  category: "main",
  description: "Chat dengan AI melalui 9Router lokal (browsing web + vision gambar)",
  usage: ".rchat [--web] <pesan> | reply/attach gambar + .rchat <pertanyaan>",
  example: ".rchat --web berita teknologi hari ini\n.rchat jelaskan gambar ini (reply foto)",
  isOwner: false,
  isPremium: false,
  isGroup: true,
  isPrivate: true,
  cooldown: 5,
  energi: 0,
  isEnabled: true,
};

const SEARCH_FLAGS = ["--web", "--search", "--cari", "--browsing", "--browse", "--internet"];
const AUTO_WEB_RE = /\b(berita|terbaru|terkini|hari ini|malam ini|kemarin|minggu ini|bulan ini|tahun ini|sekarang|saat ini|update|rilis|tren|viral|terpopuler|jadwal|skor|klasemen|kurs|harga|saham|kripto|bitcoin|cuaca|gempa|bencana|politik|pemilu|presiden|wakil presiden|menteri|gubernur|bupati|walikota|produk|review|ulasan|spesifikasi|sumber|link|referensi|website|internet|web|riset|penelitian|sejarah|profil|biografi|wisata|resep|obat|penyakit|gejala|film|anime|lagu|album|artis|selebriti|teknologi|aplikasi|software|rekomendasi|bandingkan|perbedaan|cara|tutorial|panduan|tips|trik|siapa|kapan|di mana|dimana|kemana|berapa|mengapa|kenapa|bagaimana|gimana|apa itu|apakah|jelaskan|terangkan|uraikan|rangkum|ringkas|ceritakan|carikan|cari|search|googling)\b/i;
const SKIP_AUTO_RE = /^(halo|hai|hi|hello|pagi|siang|sore|malam|assalamualaikum|permisi|makasih|terima kasih|thanks|ok(e|ay)?|sip|mantap|test|tes|siapa (kamu|anda|bot|ini)|nama (kamu|mu)|kamu (siapa|bisa apa))\b/i;

const MAX_WEB_ITEMS = 4;
const CAP_CONTEXT = 3200;

function cap(s, n) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    Promise.resolve(promise).then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

function extractUrls(text) {
  const found = String(text || "").match(/https?:\/\/[^\s<>"')]+/gi) || [];
  const out = [];
  for (const raw of found) {
    const url = raw.replace(/[.,;:!?]+$/, "");
    if (!out.includes(url)) out.push(url);
  }
  return out;
}

function parsePrompt(raw) {
  let query = String(raw || "").trim();
  let wantSearch = false;
  for (const flag of SEARCH_FLAGS) {
    const re = new RegExp(`(?:^|\\s)${flag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "gi");
    if (re.test(query)) {
      wantSearch = true;
      query = query.replace(re, " ").replace(/\s+/g, " ").trim();
    }
  }
  const urls = extractUrls(query);
  const searchQuery = query.replace(/https?:\/\/[^\s<>"')]+/gi, " ").replace(/\s+/g, " ").trim();
  return { query: query.replace(/\s+/g, " ").trim(), searchQuery, urls, wantSearch };
}

async function getPagePreview(url) {
  try {
    const p = await withTimeout(fetchPagePreview(url), 9000);
    if (p && !p.error) return p;
  } catch { /* halaman gagal dibuka → tetap pakai URL */ }
  return null;
}

async function buildWebContext(query, { urls = [], explicit = false } = {}) {
  const sources = [];
  const blocks = [];
  const seen = new Set();
  let error = "";

  if (urls.length) {
    const pages = await Promise.all(
      urls.slice(0, 3).map(async (u) => ({ u, page: await getPagePreview(u) })),
    );
    for (const { u, page } of pages) {
      if (seen.has(u)) continue;
      seen.add(u);
      const title = cap(page?.title || u, 100);
      const desc = cap(page?.description || "", 280);
      const text = cap(page?.text || "", 700);
      sources.push({ title, url: u });
      const lines = [`[${sources.length}] ${title}`, `URL: ${u}`];
      if (desc) lines.push(`Ringkasan: ${desc}`);
      if (text) lines.push(`Isi halaman: ${text}`);
      blocks.push(lines.join("\n"));
    }
  }

  let items = [];
  if (query && (!urls.length || explicit)) {
    try {
      const res = await withTimeout(searchWeb(query, { limit: MAX_WEB_ITEMS }), 25000);
      if (res?.items?.length) {
        items = res.items
          .filter((it) => it && /^https?:\/\//i.test(it.url || ""))
          .slice(0, MAX_WEB_ITEMS);
      } else if (res?.error) {
        error = res.error;
      }
    } catch (e) {
      error = e?.message || "timeout";
    }
  }

  if (items.length) {
    const previewTargets = items.slice(0, 2).filter((it) => !seen.has(it.url));
    const previews = await Promise.all(
      previewTargets.map(async (it) => ({ url: it.url, page: await getPagePreview(it.url) })),
    );
    const previewByUrl = new Map(previews.map((x) => [x.url, x.page]));

    for (const it of items) {
      if (seen.has(it.url)) continue;
      seen.add(it.url);
      const p = previewByUrl.get(it.url);
      const title = cap(it.title || p?.title || it.url, 100);
      const snippet = cap(it.snippet || p?.description || "", 300);
      const text = cap(p?.text || "", 550);
      sources.push({ title, url: it.url });
      const lines = [`[${sources.length}] ${title}`, `URL: ${it.url}`];
      if (snippet) lines.push(`Ringkasan: ${snippet}`);
      if (text) lines.push(`Isi halaman: ${text}`);
      blocks.push(lines.join("\n"));
      if (sources.length >= MAX_WEB_ITEMS) break;
    }
  }

  if (!blocks.length) return { context: "", sources: [], error };

  const context =
    "Hasil pencarian web untuk pertanyaan user di bawah. Gunakan informasi ini kalau relevan, jangan mengarang fakta atau sumber, dan sebutkan sumber yang dipakai (contoh [1]). Kalau hasil tidak relevan, jawab dengan pengetahuan sendiri.\n" +
    cap(blocks.join("\n\n"), CAP_CONTEXT);
  return { context, sources, error };
}

function detectImageMime(buf) {
  if (!buf || !Buffer.isBuffer(buf) || buf.length < 12) return "image/jpeg";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(0, 3).toString() === "GIF") return "image/gif";
  return "image/jpeg";
}

function buildReply(text, { sources = [], webError = "", webExplicit = false, meta = "" } = {}) {
  let out = String(text || "").trim();
  if (sources.length) {
    out += "\n\n📚 Sumber:\n" + sources.map((s, i) => `${i + 1}. ${s.title}\n${s.url}`).join("\n");
  } else if (webExplicit && webError) {
    out += `\n\n⚠️ Pencarian web gagal: ${cap(webError, 120)}`;
  }
  if (meta) out += `\n\n— ${meta}`;
  return out;
}

async function handleImage(m, { rawPrompt, parsed, sessionKey, modelPref }) {
  const quotedVisual = m.quoted && (m.quoted.isImage || m.quoted.isSticker);
  const source = quotedVisual ? m.quoted : m;
  let buffer;
  try {
    buffer = await source.download();
  } catch (e) {
    await m.react("❌").catch(() => {});
    return m.reply(raraBox("9Router Chat", ["Gagal download gambar — coba kirim ulang.", String(e?.message || "").slice(0, 160)]), { __plain: true });
  }
  if (!buffer?.length) {
    await m.react("❌").catch(() => {});
    return m.reply(raraBox("9Router Chat", ["Gagal download gambar — file kosong."]), { __plain: true });
  }

  const visionPrompt =
    parsed.query ||
    (m.quoted?.isSticker ? "Jelaskan stiker ini secara detail dalam bahasa Indonesia." : "Jelaskan gambar ini secara detail dalam bahasa Indonesia.");

  let web = { context: "", sources: [], error: "" };
  if (parsed.wantSearch || parsed.urls.length) {
    await m.react("🔎").catch(() => {});
    web = await buildWebContext(parsed.searchQuery, {
      urls: parsed.urls,
      explicit: parsed.wantSearch,
    });
  }

  const userText = web.context ? `${visionPrompt}\n\n${web.context}` : visionPrompt;
  const system =
    "Kamu adalah asisten AI vision yang membantu. Analisis gambar dengan detail, akurat, dan jawab dalam bahasa Indonesia. " +
    "Jika ada hasil pencarian web, gunakan sebagai referensi tambahan dan sebutkan nomor sumber yang dipakai seperti [1].";

  let result = null;
  let nativeErr = null;
  let nativeModel = modelPref;
  let nativeReady = true;
  try {
    const all = await router9Models();
    const cur = all.find((x) => x.id === modelPref);
    if (cur?.vision) {
      nativeModel = modelPref;
    } else {
      const vis = all.filter((x) => x.vision);
      if (vis.length) nativeModel = vis[0].id;
      else if (!cur) nativeModel = modelPref;
      else nativeReady = false;
    }
  } catch {
    // katalog gagal → coba model pref dulu, nanti fallback visionScan
  }

  if (nativeReady) {
    try {
      const b64 = buffer.toString("base64");
      const r = await router9Chat({
        model: nativeModel,
        system,
        user: [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: `data:${detectImageMime(buffer)};base64,${b64}` } },
        ],
        history: toMessages(sessionKey),
        maxTokens: 2048,
        timeoutMs: 90000,
      });
      result = {
        text: r.text,
        meta: `via 9Router Lokal • ${r.model} • ${r.latencyMs}ms`,
      };
    } catch (e) {
      nativeErr = e;
      console.error("[rchat-vision] native gagal, fallback visionScan:", e.message);
    }
  }

  if (!result) {
    try {
      const { visionScan } = await import("../../src/lib/rara-vision-chain.js");
      const t0 = Date.now();
      const v = await visionScan({
        imageBuffer: buffer,
        question: userText,
        sessionKey,
      });
      if (!v?.status || !v?.text) throw new Error("vision chain tidak membalas");
      const latency = Date.now() - t0;
      result = {
        text: v.text,
        meta: `via ${v.engine || "vision-chain"} • ${v.model || "-"} • ${latency}ms`,
      };
    } catch (e) {
      throw new Error(
        nativeErr
          ? `9Router vision gagal: ${nativeErr.message}; fallback gagal: ${e.message}`
          : `vision gagal: ${e.message}`,
      );
    }
  }

  appendTurn(sessionKey, visionPrompt, result.text);
  await m.react("✅").catch(() => {});
  return m.reply(
    buildReply(result.text, {
      sources: web.sources,
      webError: web.error,
      webExplicit: parsed.wantSearch,
      meta: result.meta,
    }),
    { __plain: true },
  );
}

async function handler(m, { args = [] } = {}) {
  const rawPrompt = args.map(String).join(" ").trim();
  const hasVisual = !!((m.quoted && (m.quoted.isImage || m.quoted.isSticker)) || m.isImage || m.isSticker);
  if (!rawPrompt && !hasVisual) {
    return m.reply(raraBox("9Router Chat", [
      "Kirim pesan setelah command.",
      "Contoh: .rchat halo",
      "Web: .rchat --web berita hari ini",
      "Gambar: reply/attach foto + .rchat jelaskan gambar ini",
    ]));
  }

  try {
    await m.react("⏳").catch(() => {});
    const db = getDatabase();
    const model = db.data?.router9?.prefs?.[m.chat] || ROUTER9_DEFAULT_MODEL;
    const sessionKey = `satuan:${m.sender}`;
    const parsed = parsePrompt(rawPrompt);

    if (hasVisual) {
      return await handleImage(m, { rawPrompt, parsed, sessionKey, modelPref: model });
    }

    const prompt = parsed.query;
    if (!prompt && !parsed.urls.length) {
      return m.reply(raraBox("9Router Chat", ["Pesan kosong setelah flag dibuang.", "Contoh: .rchat --web berita hari ini"]), { __plain: true });
    }

    const autoSearch =
      !SKIP_AUTO_RE.test(prompt) &&
      prompt.length >= 4 &&
      AUTO_WEB_RE.test(prompt);
    const wantWeb = parsed.wantSearch || parsed.urls.length > 0 || autoSearch;

    let web = { context: "", sources: [], error: "" };
    if (wantWeb) {
      await m.react("🔎").catch(() => {});
      web = await buildWebContext(parsed.searchQuery, {
        urls: parsed.urls,
        explicit: parsed.wantSearch,
      });
      await m.react("⏳").catch(() => {});
    }

    const userText = web.context ? `${prompt}\n\n${web.context}` : prompt;
    const system = web.context
      ? "Kamu adalah asisten AI yang membantu dan akurat. Gunakan hasil pencarian web di bawah untuk menjawab pertanyaan terkini, jangan mengarang fakta atau sumber, dan sebutkan nomor sumber yang dipakai seperti [1]. Jawab dalam bahasa Indonesia."
      : undefined;

    const response = await router9Chat({
      model,
      system,
      user: userText,
      history: toMessages(sessionKey),
      maxTokens: 2048,
    });
    appendTurn(sessionKey, prompt, response.text);
    await m.react("✅").catch(() => {});
    return m.reply(
      buildReply(response.text, {
        sources: web.sources,
        webError: web.error,
        webExplicit: parsed.wantSearch,
        meta: `via 9Router Lokal • ${response.model} • ${response.latencyMs}ms`,
      }),
      { __plain: true },
    );
  } catch (error) {
    console.error("[rchat]", error.message);
    await m.react("❌").catch(() => {});
    return m.reply(raraBox("9Router Chat", [
      "Chat 9Router gagal.",
      String(error.message || "Kesalahan tidak diketahui").slice(0, 220),
      "Cek: .9router status",
    ]), { __noCard: true, __plain: true });
  }
}

export { pluginConfig as config, handler };
