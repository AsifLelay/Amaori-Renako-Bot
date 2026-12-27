// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// autoorder.js — konfigurasi pembelian otomatis untuk produk digital.
import { config } from "../../config.js";
import { getDatabase } from "../../src/lib/rara-database.js";
import { raraWrap } from "../../src/lib/rara-menu-style.js";
import {
  ensureOrderCfg, fmtRupiah,
} from "../../src/lib/rara-auto-order.js";

const pluginConfig = {
  name: "autoorder",
  alias: ["autoorder"],
  category: "owner",
  description: "Konfigurasi order otomatis untuk produk digital",
  usage: ".autoorder status | on/off | pediatopup <api_id> <api_key> | markuptopup <jumlah> | pacific <api_key> | markupsmm <persen> | premku <api_key> | markupprem <jumlah> | nokos <api_token> | markupnokos <persen>",
  example: ".autoorder status",
  isOwner: true,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 3,
  energi: 0,
  isEnabled: true,
};

function statusText(cfg) {
  return raraWrap("Config Auto Order", [
    `Status: ${cfg.on ? "🟢 AKTIF" : "🔴 MATI"}`,
    `Pakasir: ${cfg.pakasir.slug ? `slug "${cfg.pakasir.slug}" tersimpan` : "BELUM di-set"}`,
    `PanelPedia TopUp: ${cfg.pediatopup.apiId ? `api id ${cfg.pediatopup.apiId} tersimpan · markup ${fmtRupiah(cfg.pediatopup.markup || 0)}` : "BELUM di-set"}`,
    `Pacific SMM: ${cfg.pacific.apiKey ? `apikey tersimpan · markup +${cfg.pacific.markupPct}%` : "BELUM di-set"}`,
    `Premku App Premium: ${cfg.premku.apiKey ? `apikey tersimpan · markup ${fmtRupiah(cfg.premku.markup || 0)}` : "BELUM di-set"}`,
    `Nokos 5SIM: ${cfg.nokos?.apiKey ? `token tersimpan · markup +${cfg.nokos.markupPct}%` : "BELUM di-set"}`,
    "",
    "Sub: on/off · pediatopup <api_id> <api_key> · markuptopup <jumlah> · pacific <api_key> · markupsmm <persen> · premku <api_key> · markupprem <jumlah> · nokos <api_token> · markupnokos <persen>",
  ]);
}

async function handler(m, { sock, db: _db }) {
  const db = _db || getDatabase();
  const cfg = ensureOrderCfg(db);
  const args = (m.args || []).map(String);
  const sub = (args[0] || "status").toLowerCase();

  if (sub === "on" || sub === "off") {
    cfg.on = sub === "on";
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Auto Order ${cfg.on ? "DIHIDUPKAN 🟢" : "DIMATIKAN 🔴"}`));
  }

  if (sub === "pakasir") {
    const slug = (args[1] || "").trim();
    const apikey = (args[2] || "").trim();
    if (!slug || !apikey || slug.length < 3 || apikey.length < 8) {
      return m.reply(raraWrap("Config Auto Order", "Format: .autoorder pakasir <slug-project> <apikey>\nAmbil di app.pakasir.com/projects", "error"));
    }
    cfg.pakasir.slug = slug;
    cfg.pakasir.apikey = apikey;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Pakasir tersimpan: slug "${slug}", apikey ${apikey.slice(0, 6)}…`));
  }

  if (sub === "pediatopup") {
    const apiId = (args[1] || "").trim();
    const apiKey = (args[2] || "").trim();
    if (!apiId || !apiKey || apiId.length < 4 || apiKey.length < 8) {
      return m.reply(raraWrap("Config Auto Order", "Format: .autoorder pediatopup <api_id> <api_key>\nAmbil di panelpediatopup.com (menu profil → API).", "error"));
    }
    cfg.pediatopup.apiId = apiId;
    cfg.pediatopup.apiKey = apiKey;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `PanelPedia TopUp tersimpan: api id ${apiId}, api key ${apiKey.slice(0, 6)}…\nTes koneksi: .topuplist`));
  }

  if (sub === "markuptopup") {
    const v = parseInt(args[1], 10);
    if (!Number.isFinite(v) || v < 0 || v > 100000) return m.reply(raraWrap("Config Auto Order", "Markup topup angka rupiah 0-100000 ya, contoh: .autoorder markuptopup 2000", "error"));
    cfg.pediatopup.markup = v;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Markup topup: ${fmtRupiah(v)} (ditambah ke harga modal PanelPedia tiap layanan)`));
  }

  if (sub === "pacific") {
    const apiKey = (args[1] || "").trim();
    if (!apiKey || apiKey.length < 8) {
      return m.reply(raraWrap("Config Auto Order", "Format: .autoorder pacific <api_key>\nAmbil di api.pacific-pedia.co.id (menu profil).", "error"));
    }
    cfg.pacific.apiKey = apiKey;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Pacific SMM tersimpan: apikey ${apiKey.slice(0, 6)}…\nTes koneksi: .smmlist`));
  }

  if (sub === "markupsmm") {
    const v = parseInt(args[1], 10);
    if (!Number.isFinite(v) || v < 0 || v > 100) return m.reply(raraWrap("Config Auto Order", "Markup SMM persen 0-100 ya, contoh: .autoorder markupsmm 25", "error"));
    cfg.pacific.markupPct = v;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Markup SMM: +${v}% di atas harga modal Pacific tiap layanan`));
  }

  if (sub === "premku") {
    const apiKey = (args[1] || "").trim();
    if (!apiKey || apiKey.length < 8) {
      return m.reply(raraWrap("Config Auto Order", "Format: .autoorder premku <api_key>\nAmbil di premku.com (menu profil/API).", "error"));
    }
    cfg.premku.apiKey = apiKey;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Premku tersimpan: apikey ${apiKey.slice(0, 6)}…\nTes koneksi: .premkulist`));
  }

  if (sub === "markupprem") {
    const v = parseInt(args[1], 10);
    if (!Number.isFinite(v) || v < 0 || v > 100000) return m.reply(raraWrap("Config Auto Order", "Markup prem angka rupiah 0-100000 ya, contoh: .autoorder markupprem 2000", "error"));
    cfg.premku.markup = v;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Markup app premium: ${fmtRupiah(v)} (ditambah ke harga produk Premku tiap pesanan)`));
  }

  if (sub === "nokos") {
    const apiKey = (args[1] || "").trim();
    if (!apiKey || apiKey.length < 8) {
      return m.reply(raraWrap("Config Auto Order", "Format: .autoorder nokos <api_token>\nAmbil di 5sim.net (login → menu Profile → API keys).", "error"));
    }
    cfg.nokos.apiKey = apiKey;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Nokos 5SIM tersimpan: token ${apiKey.slice(0, 6)}…\nTes koneksi: .nokoslist`));
  }

  if (sub === "markupnokos") {
    const v = parseInt(args[1], 10);
    if (!Number.isFinite(v) || v < 0 || v > 100) return m.reply(raraWrap("Config Auto Order", "Markup nokos persen 0-100 ya, contoh: .autoorder markupnokos 25", "error"));
    cfg.nokos.markupPct = v;
    db.save();
    return m.reply(raraWrap("Config Auto Order", `Markup nokos: +${v}% di atas harga modal 5SIM tiap nomor`));
  }

  return m.reply(statusText(cfg));
}

export { pluginConfig as config, handler };
