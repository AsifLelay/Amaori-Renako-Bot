// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// alldl-fallback.js — fallback chain antar versi (V1 → V2 → V3 → V4).
// Aturan:
//   - Pesan TANPA URL (pilihan format seperti ".alldl audio" / ".alldl" /
//     ".alldl4 platforms") TIDAK dirantai ke versi lain — hanya versi itu.
//   - Balasan menu / panduan / kartu info (bukan teks error) = SUKSES, stop chain.
//   - Chain lanjut HANYA kalau balasan berupa teks error nyata atau tidak ada balasan.

import { raraWrap } from "./rara-menu-style.js";

const VERSIONS = {
  v1: { label: ".alldl (V1)", file: "../../plugins/download/alldl.js" },
  v2: { label: ".alldownloader (V2)", file: "../../plugins/download/alldownloader.js" },
  v3: { label: ".morialldownloader (V3)", file: "../../plugins/download/morialldownloader.js" },
  v4: { label: ".alldl4 (V4)", file: "../../plugins/download/alldownloaderv4.js" },
};

const CHAINS = {
  v1: ["v1", "v2", "v3"],
  v2: ["v2", "v3"],
  v3: ["v3"],
};

const ATTEMPT_TIMEOUT = 180000; // guard biar satu versi gak nge-hang satu chain

const ERROR_PATTERNS = [
  /yah gagal kak/i,
  /yah fiturnya lagi gangguan/i,
  /semua link gagal/i,
  /semua engine.*gagal/i,
  /semua engine di chain/i,
  /gagal (mengunduh|ambil media|mendapatkan|memproses)/i,
  /file terlalu besar/i,
  /link-nya (tidak|gak) valid/i,
  /❌/,
  /^gagal\b/i,
  /^yah gagal\b/i,
];

export function isErrorText(text) {
  if (!text) return false;
  const t = String(text).trim();
  if (!t) return false;
  return ERROR_PATTERNS.some((re) => re.test(t));
}

function firstLine(t) {
  if (!t) return "gagal";
  const lines = String(t)
    .split("\n")
    .map((s) => s.replace(/[^\w\s.,:;!?()\-/]/g, "").trim())
    .filter((s) => s.length > 4);
  if (!lines.length) return "gagal";
  const reason =
    lines.find((s) =>
      /(gagal|error|down|timeout|tidak|server|api|gak|diproses|unduh|didukung|dikenal|private|unavailable|403|404|500)/i.test(s)
    ) || lines[0];
  return reason.slice(0, 90) || "gagal";
}

// Rekam satu attempt: media (sock.sendMessage) dikirim LIVE, teks (m.reply)
// DITAHAN. m.reply mengembalikan key dummy supaya plugin bisa "menghapus"
// pesan progress; delete key dummy = buang item held (gak ikut terkirim).
function makeRecorder(m, sock) {
  let mediaSent = false;
  let killed = false;
  let lastText = null;
  let seq = 0;
  const held = [];

  const wrappedSock = new Proxy(sock, {
    get(target, prop) {
      if (prop === "sendMessage") {
        return async (jid, content, opts) => {
          if (killed) return {};
          const c = content || {};
          if (c.delete) {
            const id = c.delete?.id;
            const idx = held.findIndex((h) => h.key?.id === id);
            if (idx >= 0) held.splice(idx, 1);
            return {};
          }
          if (c.video || c.audio || c.image || c.document || c.sticker) mediaSent = true;
          return target.sendMessage(jid, content, opts);
        };
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });

  const wrappedM = new Proxy(m, {
    get(target, prop) {
      if (prop === "reply") {
        return async (...a) => {
          if (killed) return {};
          if (typeof a[0] === "string") lastText = a[0];
          const id = `rara-held-${++seq}`;
          held.push({ key: { id, remoteJid: target.chat }, args: a });
          return { key: { id, remoteJid: target.chat } };
        };
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });

  return {
    sock: wrappedSock,
    m: wrappedM,
    mediaSent: () => mediaSent,
    lastText: () => lastText,
    hasReply: () => held.length > 0,
    kill: () => {
      killed = true;
    },
    flush: async () => {
      const items = held.splice(0, held.length);
      for (const it of items) {
        try {
          await m.reply(...it.args);
        } catch {}
      }
    },
    drop: () => {
      held.length = 0;
    },
  };
}

async function runAttempt(mod, m, ctx) {
  const rec = makeRecorder(m, ctx.sock || ctx.conn);
  const attemptCtx = {
    ...ctx,
    sock: rec.sock,
    conn: rec.sock,
    __novaAllDlAttempt: true,
  };
  let err = null;
  let timer = null;
  try {
    await Promise.race([
      mod.handler(rec.m, attemptCtx),
      new Promise((_, rej) => {
        timer = setTimeout(() => rej(new Error("attempt timeout")), ATTEMPT_TIMEOUT);
      }),
    ]);
  } catch (e) {
    err = e?.message || "error";
    if (err === "attempt timeout" && !rec.mediaSent()) rec.kill();
  } finally {
    clearTimeout(timer);
  }
  return { rec, err };
}

export async function runAllDlFallback(selfKey, m, ctx = {}) {
  const rawText = String(m.text || m.body || "");
  const hasUrl = /https?:\/\/\S+/i.test(rawText);
  const chain = hasUrl ? CHAINS[selfKey] || [selfKey] : [selfKey];
  const fails = [];

  for (const key of chain) {
    const mod = await import(new URL(VERSIONS[key].file, import.meta.url).href);
    const { rec, err } = await runAttempt(mod, m, ctx);

    if (rec.mediaSent()) {
      await rec.flush();
      if (fails.length) {
        try {
          await m.reply(
            raraWrap(
              "All Downloader",
              `Engine ${VERSIONS[selfKey].label} lagi down:\n` +
                fails.map((f) => `- ${f}`).join("\n") +
                `\n\nSukses via ${VERSIONS[key].label}.`
            )
          );
        } catch {}
      }
      return true;
    }

    const text = rec.lastText();
    // Balasan menu / panduan / kartu info = interaktif sukses → flush & stop
    if (text && !isErrorText(text)) {
      await rec.flush();
      return true;
    }

    // Tanpa URL: jangan lanjut ke versi lain; teruskan balasan apa adanya
    if (!hasUrl) {
      if (rec.hasReply()) await rec.flush();
      else if (!text) {
        try {
          await m.reply(
            raraWrap("All Downloader", fails.length ? fails.join("\n") : "Format tidak dikenali.")
          );
        } catch {}
      }
      return !!text;
    }

    rec.drop();
    fails.push(`${VERSIONS[key].label} — ${firstLine(text || err)}`);
  }

  if (fails.length) {
    try {
      await m.reply(
        raraWrap(
          "All Downloader",
          "Semua engine downloader gagal memproses link ini:\n\n" +
            fails.map((f) => `- ${f}`).join("\n") +
            "\n\nTiap versi punya engine berbeda — kalau semua gagal, biasanya link-nya privat/sudah dihapus. Coba lagi beberapa saat."
        )
      );
    } catch {}
  }
  return false;
}
