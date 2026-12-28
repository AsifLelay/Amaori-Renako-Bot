// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// removebg-v2.js — hapus background pakai @imgly/background-removal-node di proses terpisah.
// Kenapa child process? @imgly butuh onnxruntime-node 1.17.3, sedangkan
// @huggingface/transformers (dipakai .remini) membawa onnxruntime-node 1.30.0.
// Kalau dua native binding dimuat di proses yang sama, Windows gagal load DLL
// ("The operating system cannot run %1"). Isolasi di child process bikin
// keduanya aman dan plugin removebgv2 tetap bisa di-load saat boot.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(__dirname, "removebg-v2-worker.mjs");

/**
 * Remove background menggunakan @imgly/background-removal-node
 * ML model ONNX Runtime — jalan lokal, gratis, hasil bersih
 *
 * @param {Buffer} imageBuffer — Buffer gambar input
 * @param {Object} opts — Konfigurasi opsional
 * @param {string} opts.outputFormat — "image/png" (default) atau "image/jpeg"
 * @param {number} opts.quality — 0-1 untuk JPEG (default 1.0)
 * @returns {Promise<Buffer>} — Buffer PNG dengan background transparan
 */
async function removeBgLocal(imageBuffer, opts = {}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new Error("Buffer gambar tidak valid");
  }
  const outputFormat = opts.outputFormat || "image/png";
  const quality = opts.quality ?? 1.0;
  const timeoutMs = opts.timeoutMs || 180000;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rara-removebg-"));
  const outPath = path.join(tmpDir, outputFormat === "image/jpeg" ? "out.jpg" : "out.png");

  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [WORKER, outputFormat, String(quality), outPath], {
        cwd: process.cwd(),
        stdio: ["pipe", "ignore", "pipe"],
        windowsHide: true,
      });
      const errChunks = [];
      let settled = false;
      const finish = (fn, val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn(val);
      };
      const timer = setTimeout(() => {
        try { child.kill(); } catch {}
        finish(reject, new Error("removebg lokal timeout"));
      }, timeoutMs);
      if (typeof timer.unref === "function") timer.unref();

      child.stderr.on("data", (d) => errChunks.push(d));
      child.on("error", (e) => finish(reject, e));
      child.on("close", (code) => {
        if (code !== 0) {
          const lines = Buffer.concat(errChunks).toString("utf8").trim().split(/\r?\n/).filter(Boolean);
          const msg = lines.slice(-1)[0] || `removebg worker gagal (exit ${code})`;
          return finish(reject, new Error(msg));
        }
        try {
          const out = fs.readFileSync(outPath);
          if (!out.length) return finish(reject, new Error("removebg worker tidak menghasilkan gambar"));
          finish(resolve, out);
        } catch (e) {
          finish(reject, e);
        }
      });

      child.stdin.on("error", () => {});
      child.stdin.end(imageBuffer);
    });
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

export { removeBgLocal };
