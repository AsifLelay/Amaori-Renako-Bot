// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// Engine pembayaran QRIS untuk order produk digital otomatis.
import { getDatabase } from "./rara-database.js";

export function fmtRupiah(n) {
  return "Rp" + Number(n || 0).toLocaleString("id-ID");
}

// ── konfigurasi persisten (db.data.autoorder) ──
export function ensureOrderCfg(db) {
  db = db || getDatabase();
  if (!db.data.autoorder || typeof db.data.autoorder !== "object") db.data.autoorder = {};
  const c = db.data.autoorder;
  if (typeof c.on !== "boolean") c.on = false;
  if (!c.pakasir || typeof c.pakasir !== "object") c.pakasir = {};
  if (typeof c.pakasir.slug !== "string") c.pakasir.slug = "";
  if (typeof c.pakasir.apikey !== "string") c.pakasir.apikey = "";
  // PanelPedia TopUp (21 Sep 2026): auto order layanan topup panelpediatopup.com
  if (!c.pediatopup || typeof c.pediatopup !== "object") c.pediatopup = {};
  if (typeof c.pediatopup.apiId !== "string") c.pediatopup.apiId = "";
  if (typeof c.pediatopup.apiKey !== "string") c.pediatopup.apiKey = "";
  if (!Number.isFinite(c.pediatopup.markup)) c.pediatopup.markup = 0;
  if (!c.topupOrders || typeof c.topupOrders !== "object") c.topupOrders = {};
  // Pacific Pedia SMM (23 Sep 2026): auto order layanan sosmed api.pacific-pedia.co.id
  if (!c.pacific || typeof c.pacific !== "object") c.pacific = {};
  if (typeof c.pacific.apiKey !== "string") c.pacific.apiKey = "";
  if (!Number.isFinite(c.pacific.markupPct)) c.pacific.markupPct = 20;
  if (!c.smmOrders || typeof c.smmOrders !== "object") c.smmOrders = {};
  // Premku (23 Sep 2026): auto order app premium premku.com
  if (!c.premku || typeof c.premku !== "object") c.premku = {};
  if (typeof c.premku.apiKey !== "string") c.premku.apiKey = "";
  if (!Number.isFinite(c.premku.markup)) c.premku.markup = 0;
  if (!c.premOrders || typeof c.premOrders !== "object") c.premOrders = {};
  // 5SIM nokos (28 Sep 2026): auto order nomor kosong 5sim.net
  if (!c.nokos || typeof c.nokos !== "object") c.nokos = {};
  if (typeof c.nokos.apiKey !== "string") c.nokos.apiKey = "";
  if (!Number.isFinite(c.nokos.markupPct)) c.nokos.markupPct = 20;
  if (!c.nokos.orders || typeof c.nokos.orders !== "object") c.nokos.orders = {};
  return c;
}

// ── pakasir SDK wrapper (seam buat test) ──
let _pakasirFactory = null;
export function _setPakasirFactoryForTest(fn) { _pakasirFactory = fn; }
export function _resetPakasirFactoryForTest() { _pakasirFactory = null; }
export async function buildPakasir(cfg) {
  if (_pakasirFactory) return _pakasirFactory(cfg);
  const { Pakasir } = await import("pakasir-sdk");
  return new Pakasir({ slug: cfg.pakasir.slug, apikey: cfg.pakasir.apikey });
}

// ── timing seam (polling) ──
let _poll = { intervalMs: 5000, timeoutMs: 15 * 60 * 1000 };
export function _setOrderTimingsForTest(intervalMs, timeoutMs) { _poll = { intervalMs, timeoutMs }; }
export function _resetOrderTimingsForTest() { _poll = { intervalMs: 5000, timeoutMs: 15 * 60 * 1000 }; }
export function getOrderTimings() { return { ..._poll }; }
