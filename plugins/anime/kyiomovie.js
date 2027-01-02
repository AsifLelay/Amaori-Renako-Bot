// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// kyiomovie.js — KyioAPI kategori Movie & Anime (21 endpoint) — api.kyio.web.id.
// FREE TIER TANPA KEY (10 RPM). Key opsional: .setkey kyio <api_key> -> 120 RPM + premium.
// Semua cmd pakai prefix .kyio biar gak bentrok fitur lain. TABEL endpoint ada di file ini,
// engine generik di src/lib/rara-kyio.js — tiap kategori bisa diedit sendiri-sendiri.
import { runKyioTable } from "../../src/lib/rara-kyio.js";

const TABLE = [
  { cmd: "kyiodanbooru", path: "/api/v2/search/danbooru", param: "q", method: "GET", hint: ".kyiodanbooru <tag>" },
  { cmd: "kyiodanborupopular", path: "/api/v2/search/danbooru-popular", param: "none", method: "GET", hint: ".kyiodanborupopular" },
  { cmd: "kyiodanborurandom", path: "/api/v2/search/danbooru-random", param: "none", method: "GET", hint: ".kyiodanborurandom" },
  { cmd: "kyiokonachan", path: "/api/v2/search/konachan", param: "q", method: "GET", hint: ".kyiokonachan <tag>" },
  { cmd: "kyiokucing", path: "/api/v2/anime/kucing", param: "none", method: "GET", fixed: { action: "latest" }, hint: ".kyiokucing (foto kucing)" },
  { cmd: "kyioanimequote", path: "/api/v2/quotes/anime", param: "none", method: "GET", hint: ".kyioanimequote" },
  { cmd: "kyiocharacter", path: "/api/v2/character", param: "q", method: "GET", hint: ".kyiocharacter <nama karakter>" },
  { cmd: "kyiodonghub", path: "/api/v2/anime/anichin", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyiodonghub <judul donghua>" },
  { cmd: "kyiolk21", path: "/api/v2/movie/lk21", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyiolk21 <judul film> (premium — 3x gratis)", note: "premium, 3x gratis" },
  { cmd: "kyiomyanimelist", path: "/api/v2/myanimelist", param: "q", method: "GET", fixed: { type: "anime" }, hint: ".kyiomyanimelist <judul anime>" },
  { cmd: "kyiootakudesu", path: "/api/v2/anime/otakudesu", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyiootakudesu <judul anime>" },
  { cmd: "kyioanimeindo", path: "/api/v2/anime/animeindo", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyioanimeindo <judul anime>" },
  { cmd: "kyiowaifugallery", path: "/api/v2/anime/waifu-gallery", param: "q", paramKey: "tag", optional: "waifu", method: "GET", hint: ".kyiowaifugallery <kategori>" },
  { cmd: "kyioshinigami", path: "/api/v2/manga/manwhaku", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyioshinigami <judul manga>" },
  { cmd: "kyioshinigamidetail", path: "/api/v2/manga/manwhaku/detail", param: "q", paramKey: "slug", method: "GET", hint: ".kyioshinigamidetail <slug manga>" },
  { cmd: "kyioshinigamichapter", path: "/api/v2/manga/manwhaku/chapter", param: "q", paramKey: "slug", method: "GET", hint: ".kyioshinigamichapter <slug chapter>" },
  { cmd: "kyioluvyaa", path: "/api/v2/manga/luvyaa", param: "q", method: "GET", hint: ".kyioluvyaa <judul manga>" },
  { cmd: "kyiotracemoe", path: "/api/v2/tracemoe", param: "url", method: "POST", postQuery: ["url"], hint: ".kyiotracemoe <url gambar / reply screenshot anime>" },
  { cmd: "kyiosakuranovel", path: "/api/v2/anime/mirainime", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyiosakuranovel <judul>" },
  { cmd: "kyioklikxximovie", path: "/api/v2/movie/klikxxi", param: "q", method: "GET", fixed: { action: "search" }, hint: ".kyioklikxximovie <judul film>" },
  { cmd: "kyioanimewallpaper", path: "/api/v2/anime/wallpaper", param: "q", method: "GET", fixed: { type: "search" }, hint: ".kyioanimewallpaper <karakter/anime>" },
];

const pluginConfig = {
  name: "kyiomovie",
  alias: ["kyiomovie", "kyiodanbooru", "kyiodanborupopular", "kyiodanborurandom", "kyiokonachan", "kyiokucing", "kyioanimequote", "kyiocharacter", "kyiodonghub", "kyiolk21", "kyiomyanimelist", "kyiootakudesu", "kyioanimeindo", "kyiowaifugallery", "kyioshinigami", "kyioshinigamidetail", "kyioshinigamichapter", "kyioluvyaa", "kyiotracemoe", "kyiosakuranovel", "kyioklikxximovie", "kyioanimewallpaper"],
  category: "anime",
  description: "KyioAPI Movie & Anime — 21 endpoint (.kyio* dkk, sumber api.kyio.web.id)",
  desc: "KyioAPI Movie & Anime — 21 endpoint (.kyio* dkk, sumber api.kyio.web.id)",
  usage: ".kyiodanbooru <tag>",
  isOwner: false,
};

// Endpoint kucing premium — pakai Danbooru tag cat gratis.
const CAT_TABLE = [
  { cmd: "kyiokucing", path: "/api/v2/search/danbooru", param: "none", method: "GET", fixed: { q: "cat" }, hint: ".kyiokucing (foto kucing)" },
];

async function handler(m, { sock, db }) {
  if ((m.command || "").toLowerCase() === "kyiokucing") {
    return runKyioTable(m, sock, CAT_TABLE, { title: "Kyio Movie & Anime" });
  }
  return runKyioTable(m, sock, TABLE, { title: "Kyio Movie & Anime" });
}

export { handler, pluginConfig, TABLE, pluginConfig as config };
export default handler;
