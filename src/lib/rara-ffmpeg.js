// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
import { cpus } from 'os'
import { exec, execFile } from 'child_process'
import fs from 'fs'
import fsp from 'fs/promises'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { createRequire } from 'node:module'
import { promisify } from 'node:util'
import { logger } from './rara-logger.js'
const CONCURRENCY = Math.max(2, cpus().length)
const TIMEOUT = 60_000
const VIDEO_TIMEOUT = 180_000

let queue = []
let running = 0

function runNext() {
    while (running < CONCURRENCY && queue.length > 0) {
        const task = queue.shift()
        running++
        task.execute()
            .then(task.resolve)
            .catch(task.reject)
            .finally(() => {
                running--
                runNext()
            })
    }
}

function queueFFmpeg(command, timeout = TIMEOUT) {
    return new Promise((resolve, reject) => {
        const execute = () => new Promise((res, rej) => {
            const child = exec(command, { maxBuffer: 50 * 1024 * 1024 })
            let timedOut = false
            let stderr = ''

            const timer = setTimeout(() => {
                timedOut = true
                child.kill('SIGKILL')
            }, timeout)

            child.stderr?.on('data', (chunk) => {
                stderr += chunk
                if (stderr.length > 2000) stderr = stderr.slice(-2000)
            })

            child.on('close', (code) => {
                clearTimeout(timer)
                if (timedOut) return rej(new Error(`FFmpeg timeout (${timeout / 1000}s)`))
                if (code !== 0) return rej(new Error(`FFmpeg exit code ${code}: ${stderr.split('\n').pop()}`))
                res()
            })

            child.on('error', (err) => {
                clearTimeout(timer)
                rej(err)
            })
        })

        queue.push({ execute, resolve, reject })
        runNext()
    })
}

function runProbe(command) {
    return new Promise((resolve, reject) => {
        exec(command, { maxBuffer: 5 * 1024 * 1024, timeout: 20_000 }, (err, stdout) => {
            if (err) return reject(err)
            resolve(stdout.trim())
        })
    })
}

function getQueueStats() {
    return {
        running,
        queued: queue.length,
        concurrency: CONCURRENCY
    }
}

/**
 * Convert any audio buffer to OGG/Opus format for WhatsApp voice notes.
 * Uses FFmpeg with libopus codec, mono, 48kHz.
 * @param {Buffer} inputBuffer - Any audio/video buffer (mp3, wav, mp4, etc.)
 * @returns {Promise<Buffer>} OGG/Opus buffer ready for WhatsApp VN
 */
async function toVoiceNote(inputBuffer) {
    if (!inputBuffer || !Buffer.isBuffer(inputBuffer)) {
        throw new Error('toVoiceNote: input must be a Buffer')
    }

    const tempDir = path.join(process.cwd(), 'tmp')
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })

    const ts = Date.now()
    const inputPath = path.join(tempDir, `vn_input_${ts}.inp`)
    const outputPath = path.join(tempDir, `vn_output_${ts}.ogg`)

    try {
        fs.writeFileSync(inputPath, inputBuffer)

        const cmd = [
            'ffmpeg -y',
            `-i "${inputPath}"`,
            '-vn',
            '-c:a libopus',
            '-b:a 64k',
            '-ar 48000',
            '-ac 1',
            '-application voip',
            `"${outputPath}"`
        ].join(' ')

        await queueFFmpeg(cmd)

        if (!fs.existsSync(outputPath)) {
            throw new Error('toVoiceNote: FFmpeg produced no output')
        }

        return fs.readFileSync(outputPath)
    } finally {
        try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath) } catch {}
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath) } catch {}
    }
}

/**
 * Pastikan buffer video kompatibel diputar di WhatsApp: video H.264 (baseline/main),
 * audio AAC, container MP4 dengan moov atom di depan (faststart). Banyak sumber
 * download (savetube, ytdl mirror, dll) diam-diam ngasih AV1/VP9/HEVC yang gagal
 * diputar di WA client ("ada masalah dengan file video") walau ekstensinya .mp4.
 * @param {Buffer} inputBuffer - Buffer video mentah dari hasil download
 * @returns {Promise<Buffer>} Buffer MP4 H.264+AAC siap kirim ke WhatsApp
 */
async function toWhatsAppVideo(inputBuffer, opts = {}) {
    if (!inputBuffer || !Buffer.isBuffer(inputBuffer)) {
        throw new Error('toWhatsAppVideo: input must be a Buffer')
    }

    // maxHeight opsional: kalau video lebih tinggi dari resolusi yang diminta
    // user (mis. fallback sumber cuma punya 720p tapi user minta 480p),
    // downscale ke maxHeight (gak pernah upscale)
    const maxHeight = parseInt(opts.maxHeight, 10) || 0

    const tempDir = path.join(process.cwd(), 'tmp')
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })

    const ts = Date.now()
    const inputPath = path.join(tempDir, `vid_input_${ts}.inp`)
    const outputPath = path.join(tempDir, `vid_output_${ts}.mp4`)

    try {
        fs.writeFileSync(inputPath, inputBuffer)

        let videoCodec = ''
        let audioCodec = ''
        let srcHeight = 0
        try {
            videoCodec = await runProbe(
                `ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "${inputPath}"`
            )
        } catch (e) {
            logger?.warn?.(`[toWhatsAppVideo] probe video gagal: ${e.message}`)
        }
        if (maxHeight) {
            try {
                srcHeight = parseInt(await runProbe(
                    `ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "${inputPath}"`
                ), 10) || 0
            } catch {
                // probe height gagal → skip downscale, kirim apa adanya
            }
        }
        const needScale = maxHeight > 0 && srcHeight > maxHeight
        try {
            audioCodec = await runProbe(
                `ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "${inputPath}"`
            )
        } catch {
            // wajar kalau video tanpa audio track
        }

        const needsTranscode = videoCodec !== 'h264' || (audioCodec && audioCodec !== 'aac') || needScale

        // Target bitrate video: ~1.4x bitrate sumber asli (H.264 butuh sedikit lebih
        // tinggi dari AV1/VP9 buat kualitas setara), dibatasi 400k-1500k biar file
        // tetap ramah dikirim/diupload ke WhatsApp meski durasi video panjang.
        let targetBitrate = 800
        try {
            const formatBitrate = await runProbe(
                `ffprobe -v error -show_entries format=bit_rate -of csv=p=0 "${inputPath}"`
            )
            const srcKbps = parseInt(formatBitrate, 10) / 1000
            if (srcKbps > 0) {
                targetBitrate = Math.min(1200, Math.max(400, Math.round(srcKbps * 1.2)))
            }
        } catch {
            // fallback ke default 800k kalau probe bitrate gagal
        }

        const cmd = needsTranscode
            ? [
                'ffmpeg -y',
                `-i "${inputPath}"`,
                '-c:v libx264',
                '-profile:v baseline',
                '-level 3.1',
                '-pix_fmt yuv420p',
                ...(needScale ? ['-vf', `scale=-2:${maxHeight}`] : []),
                `-b:v ${targetBitrate}k`,
                `-maxrate ${Math.round(targetBitrate * 1.2)}k`,
                `-bufsize ${targetBitrate * 2}k`,
                '-preset veryfast',
                '-c:a aac',
                '-b:a 96k',
                '-movflags +faststart',
                `"${outputPath}"`
            ].join(' ')
            : [
                'ffmpeg -y',
                `-i "${inputPath}"`,
                '-c:v copy',
                '-c:a copy',
                '-movflags +faststart',
                `"${outputPath}"`
            ].join(' ')

        await queueFFmpeg(cmd, VIDEO_TIMEOUT)

        if (!fs.existsSync(outputPath)) {
            throw new Error('toWhatsAppVideo: FFmpeg produced no output')
        }

        return fs.readFileSync(outputPath)
    } finally {
        try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath) } catch {}
        try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath) } catch {}
    }
}

// ── Helper ffmpeg lintas-platform buat downloader (dl-engine) ──────────────
// Binary diambil dari dependency @ffmpeg-installer/ffmpeg (win32-x64 / linux-x64),
// fallback ke ffmpeg di PATH.
const runExecFile = promisify(execFile)
const requireCjs = createRequire(import.meta.url)

let _ffmpegPath
function getFfmpegPath() {
  if (_ffmpegPath !== undefined) return _ffmpegPath
  try {
    const inst = requireCjs("@ffmpeg-installer/ffmpeg")
    if (inst?.path && fs.existsSync(inst.path)) {
      _ffmpegPath = inst.path
      return _ffmpegPath
    }
  } catch {}
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..")
  const candidates = [
    path.join(root, "node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe"),
    path.join(root, "node_modules/@ffmpeg-installer/linux-x64/ffmpeg"),
    path.join(root, "node_modules/@ffmpeg-installer/ffmpeg/bin/ffmpeg"),
    "ffmpeg",
  ]
  _ffmpegPath = candidates.find((p) => p === "ffmpeg" || fs.existsSync(p)) || "ffmpeg"
  return _ffmpegPath
}

async function isFfmpegReady() {
  try {
    await runExecFile(getFfmpegPath(), ["-version"], { timeout: 5000 })
    return true
  } catch {
    return false
  }
}

async function ff(args, timeout = 120000) {
  return runExecFile(getFfmpegPath(), args, { timeout, maxBuffer: 32 * 1024 * 1024 })
}

async function cleanupFiles(...files) {
  for (const f of files) {
    try { await fsp.unlink(f); } catch {}
  }
}

/**
 * Konversi input (Buffer atau URL remote) menjadi buffer MP3.
 * @param {Buffer|string} input
 * @param {{ bitrate?: string, isUrl?: boolean }} opts
 */
async function toMp3Buffer(input, { bitrate = "192k", isUrl = false } = {}) {
  const id = crypto.randomBytes(6).toString("hex");
  const out = path.join(os.tmpdir(), `rara_mp3_${id}.mp3`);
  let inFile = null;
  try {
    if (Buffer.isBuffer(input)) {
      inFile = path.join(os.tmpdir(), `rara_mp3_${id}.bin`);
      await fsp.writeFile(inFile, input);
    }
    const src = isUrl ? String(input) : inFile;
    const args = [
      "-y",
      "-hide_banner",
      "-loglevel", "error",
      ...(isUrl ? ["-user_agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0 Safari/537.36"] : []),
      "-i", src,
      "-vn",
      "-c:a", "libmp3lame",
      "-b:a", bitrate,
      out,
    ];
    await ff(args, 180000);
    const buf = await fsp.readFile(out);
    if (!buf.length) throw new Error("Hasil konversi MP3 kosong");
    return buf;
  } finally {
    await cleanupFiles(out, ...(inFile ? [inFile] : []));
  }
}

/**
 * Merge video-only + audio-only jadi satu MP4 (copy codec, cepat).
 */
async function mergeVideoAudio(videoBuf, audioBuf, { videoExt = "mp4", audioExt = "m4a" } = {}) {
  const id = crypto.randomBytes(6).toString("hex");
  const vFile = path.join(os.tmpdir(), `rara_v_${id}.${videoExt}`);
  const aFile = path.join(os.tmpdir(), `rara_a_${id}.${audioExt}`);
  const out = path.join(os.tmpdir(), `rara_m_${id}.mp4`);
  try {
    await fsp.writeFile(vFile, videoBuf);
    await fsp.writeFile(aFile, audioBuf);
    try {
      await ff([
        "-y", "-hide_banner", "-loglevel", "error",
        "-i", vFile, "-i", aFile,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c", "copy", "-movflags", "+faststart",
        out,
      ], 120000);
    } catch {
      // fallback re-encode audio AAC kalau copy gagal
      await ff([
        "-y", "-hide_banner", "-loglevel", "error",
        "-i", vFile, "-i", aFile,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        out,
      ], 180000);
    }
    const buf = await fsp.readFile(out);
    if (!buf.length) throw new Error("Hasil merge kosong");
    return buf;
  } finally {
    await cleanupFiles(vFile, aFile, out);
  }
}

export {
    queueFFmpeg,
    getQueueStats,
    toVoiceNote,
    toWhatsAppVideo,
    CONCURRENCY,
}

export default {
    queueFFmpeg,
    getQueueStats,
    toVoiceNote,
    toWhatsAppVideo,
    CONCURRENCY,
    getFfmpegPath,
    isFfmpegReady,
    toMp3Buffer,
    mergeVideoAudio,
}

export { getFfmpegPath, isFfmpegReady, toMp3Buffer, mergeVideoAudio }
