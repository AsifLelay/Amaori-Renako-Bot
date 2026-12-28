// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// Worker terpisah untuk removebg-v2: muat onnxruntime-node 1.17.3 tanpa
// bentrok dengan onnxruntime-node 1.30.0 milik @huggingface/transformers.
import fs from "node:fs";
import { removeBackground } from "@imgly/background-removal-node";

const [outputFormat = "image/png", qualityArg = "1", outPath] = process.argv.slice(2);
if (!outPath) throw new Error("output path wajib diisi");
const quality = Number(qualityArg);
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const imageBuffer = Buffer.concat(chunks);
if (!imageBuffer.length) throw new Error("input gambar kosong");

const blob = new Blob([imageBuffer], { type: "image/jpeg" });
const result = await removeBackground(blob, {
  output: {
    format: outputFormat,
    quality: Number.isFinite(quality) ? quality : 1.0,
  },
});
const out = Buffer.from(await result.arrayBuffer());
if (!out.length) throw new Error("hasil removebg kosong");
fs.writeFileSync(outPath, out);
