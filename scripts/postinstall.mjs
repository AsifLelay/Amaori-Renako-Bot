// Downloads a standalone yt-dlp binary into vendor/yt-dlp during `npm install`.
// Standalone builds need no Python, unlike the old youtube-dl-exec preinstall check.
import { createWriteStream, existsSync } from "node:fs";
import { chmod, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binDir = path.join(rootDir, "vendor", "yt-dlp");
const isWindows = process.platform === "win32";
const binaryName = isWindows ? "yt-dlp.exe" : "yt-dlp";
const binaryPath = path.join(binDir, binaryName);
const tmpPath = `${binaryPath}.download`;

function getAssetName() {
  if (process.env.YTDLP_ASSET) return process.env.YTDLP_ASSET;
  if (process.platform === "win32") {
    return process.arch === "arm64" ? "yt-dlp_arm64.exe" : "yt-dlp.exe";
  }
  if (process.platform === "darwin") return "yt-dlp_macos";
  if (process.arch === "arm64") return "yt-dlp_linux_aarch64";
  if (process.arch === "arm") return "yt-dlp_linux_armv7l";
  return "yt-dlp_linux";
}

async function hasValidBinary() {
  if (!existsSync(binaryPath)) return false;
  try {
    const info = await stat(binaryPath);
    return info.size > 1024 * 1024;
  } catch {
    return false;
  }
}

async function download(url, dest) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(dest));
}

async function main() {
  if (process.env.YTDLP_SKIP_DOWNLOAD) {
    console.log("[postinstall] yt-dlp download skipped (YTDLP_SKIP_DOWNLOAD set)");
    return;
  }
  if (await hasValidBinary()) {
    console.log("[postinstall] yt-dlp already present, skipping download");
    return;
  }

  const asset = getAssetName();
  const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`;
  console.log(`[postinstall] downloading yt-dlp (${asset})...`);
  await mkdir(binDir, { recursive: true });
  try {
    await download(url, tmpPath);
    await rm(binaryPath, { force: true }).catch(() => {});
    await rename(tmpPath, binaryPath);
    if (!isWindows) await chmod(binaryPath, 0o755);
    console.log("[postinstall] yt-dlp ready");
  } catch (error) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw error;
  }
}

main().catch((error) => {
  // Optional feature: do not block installation when GitHub is unreachable.
  console.warn(`[postinstall] yt-dlp download failed (optional): ${error.message}`);
});
