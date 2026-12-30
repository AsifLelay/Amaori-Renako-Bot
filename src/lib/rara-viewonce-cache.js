// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// Cache payload media view-once yang diterima, supaya .rvo tetap bisa
// mengunduh walau quotedMessage dari WhatsApp sudah kehilangan url/mediaKey.

const MAX_ENTRIES = 300;
const TTL_MS = 24 * 60 * 60 * 1000;
const store = new Map();

const MEDIA_TYPES = [
  "imageMessage",
  "videoMessage",
  "audioMessage",
  "stickerMessage",
  "documentMessage",
];

function extractViewOnce(rawMsg) {
  const inner =
    rawMsg?.message?.viewOnceMessage?.message ||
    rawMsg?.message?.viewOnceMessageV2?.message ||
    rawMsg?.message?.viewOnceMessageV2Extension?.message;
  if (!inner) return null;

  for (const type of MEDIA_TYPES) {
    const content = inner[type];
    if (content) {
      return {
        type,
        mediaType: type.replace("Message", ""),
        content,
        caption: content.caption || "",
      };
    }
  }
  return null;
}

function prune(now) {
  for (const [id, entry] of store) {
    if (now - entry.cachedAt > TTL_MS) store.delete(id);
  }
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export function cacheViewOnce(rawMsg) {
  const id = rawMsg?.key?.id;
  if (!id) return false;
  const entry = extractViewOnce(rawMsg);
  if (!entry) return false;
  const now = Date.now();
  store.delete(id);
  store.set(id, { ...entry, cachedAt: now });
  prune(now);
  return true;
}

export function getCachedViewOnce(id) {
  if (!id) return null;
  const entry = store.get(id);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > TTL_MS) {
    store.delete(id);
    return null;
  }
  return entry;
}
