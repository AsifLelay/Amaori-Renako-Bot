// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
import axios from 'axios'
import { raraWrap } from '../../src/lib/rara-menu-style.js'

const pluginConfig = {
  name: "animerec",
  alias: ["animerec", "animewiki", "animesearch2", "malinfo"],
  category: "anime",
  description: "Cari & rekomendasi anime dari MyAnimeList / AniList / Kitsu",
  usage: ".animerec <judul anime> | .animerec top | .animerec season | .animerec random",
  example: ".animerec Naruto | .animerec top | .animerec season | .animerec random",
  isGroupOnly: false,
};

const JIKAN_API = "https://api.jikan.moe/v4";
const ANILIST_API = "https://graphql.anilist.co";
const KITSU_API = "https://kitsu.io/api/edge";
const HEADERS = { "User-Agent": "RaraBot/1.0 (https://github.com/AsifLelay)" };

function normJikan(a) {
  return {
    title: a.title_english || a.title || "N/A",
    score: a.score ?? "N/A",
    type: a.type || "?",
    episodes: a.episodes ?? "?",
    genres: (a.genres || []).map(g => g?.name || g).filter(Boolean),
    synopsis: a.synopsis || "",
    studios: (a.studios || []).map(s => s?.name || s).filter(Boolean),
    year: a.year || (a.aired?.from ? String(a.aired.from).slice(0, 4) : "N/A"),
    status: a.status || "N/A",
    japanese: a.title_japanese || "",
  };
}

function normAnilist(m) {
  return {
    title: m.title?.english || m.title?.romaji || "N/A",
    score: m.averageScore ? (m.averageScore / 10).toFixed(1) : "N/A",
    type: m.format || "?",
    episodes: m.episodes ?? "?",
    genres: m.genres || [],
    synopsis: String(m.description || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(),
    studios: (m.studios?.nodes || []).map(s => s.name).filter(Boolean),
    year: m.startDate?.year || "N/A",
    status: m.status || "N/A",
    japanese: "",
  };
}

function normKitsu(x) {
  const a = x.attributes || {};
  return {
    title: a.canonicalTitle || a.titles?.en_jp || a.titles?.en || "N/A",
    score: a.averageRating ? (parseFloat(a.averageRating) / 10).toFixed(1) : "N/A",
    type: a.subtype || "?",
    episodes: a.episodeCount ?? "?",
    genres: [],
    synopsis: a.synopsis ? String(a.synopsis).replace(/\s+/g, " ").trim() : "",
    studios: [],
    year: a.startDate ? String(a.startDate).slice(0, 4) : "N/A",
    status: a.status || "N/A",
    japanese: a.titles?.ja_jp || "",
  };
}

async function jikanGet(path) {
  const res = await axios.get(JIKAN_API + path, { headers: HEADERS, timeout: 6000 });
  return res.data?.data;
}

async function anilistPage({ args = "", variables = {}, perPage = 10, page = 1 } = {}) {
  const varTypes = { season: "MediaSeason", seasonYear: "Int", search: "String" };
  const varDefs = Object.keys(variables).map(k => `$${k}: ${varTypes[k] || "String"}`).join(", ");
  const query = `query${varDefs ? ` (${varDefs})` : ""} { Page(page: ${page}, perPage: ${perPage}) { media(type: ANIME${args ? ", " + args : ""}) { id title { romaji english } episodes averageScore format status description(asHtml: false) genres studios { nodes { name } } startDate { year } } } }`;
  const res = await axios.post(
    ANILIST_API,
    { query, variables },
    { headers: { ...HEADERS, "Content-Type": "application/json" }, timeout: 12000 },
  );
  return (res.data?.data?.Page?.media || []).map(normAnilist);
}

async function kitsuAnime(queryString) {
  const res = await axios.get(`${KITSU_API}/anime?${queryString}`, {
    headers: { ...HEADERS, Accept: "application/vnd.api+json" },
    timeout: 12000,
  });
  return (res.data?.data || []).map(normKitsu);
}

function currentSeason() {
  const now = new Date();
  const month = now.getMonth() + 1;
  return {
    year: now.getFullYear(),
    season: month <= 3 ? "winter" : month <= 6 ? "spring" : month <= 9 ? "summer" : "fall",
  };
}

const SEASON_ANILIST = { winter: "WINTER", spring: "SPRING", summer: "SUMMER", fall: "FALL" };

function formatList(animes) {
  const lines = [];
  animes.forEach((a, i) => {
    lines.push(`${i + 1}. ${a.title}`);
    lines.push(`   Score: ${a.score} | Type: ${a.type} | Episodes: ${a.episodes}`);
    if (a.genres.length) lines.push(`   Genres: ${a.genres.join(", ")}`);
    if (a.synopsis) lines.push(`   ${a.synopsis.slice(0, 120)}${a.synopsis.length > 120 ? "..." : ""}`);
    lines.push("");
  });
  return lines.join("\n").trim();
}

function formatDetail(a) {
  return [
    a.title + (a.japanese ? " (" + a.japanese + ")" : ""),
    "",
    "Type: " + (a.type || "N/A"),
    "Episodes: " + (a.episodes ?? "N/A"),
    "Score: " + (a.score ?? "N/A") + "/10",
    "Status: " + (a.status || "N/A"),
    "Genres: " + (a.genres?.length ? a.genres.join(", ") : "N/A"),
    "Studio: " + (a.studios?.length ? a.studios.join(", ") : "N/A"),
    "Year: " + (a.year || "N/A"),
    "",
    a.synopsis ? a.synopsis.slice(0, 300) + (a.synopsis.length > 300 ? "..." : "") : "No synopsis",
  ].join("\n");
}

async function handler(m, { text, usedPrefix }) {
  try {
    const input = String(text || "").trim();

    if (!input) {
      return m.reply(raraWrap("Anime Rec", [
        "Cari & rekomendasi anime dari MyAnimeList / AniList / Kitsu.",
        "",
        "Contoh:",
        (m.prefix || ".") + "animerec Naruto (cari by judul)",
        (m.prefix || ".") + "animerec top (top anime)",
        (m.prefix || ".") + "animerec season (anime musim ini)",
        (m.prefix || ".") + "animerec random (anime random)",
      ].join("\n")));
    }

    const sub = input.toLowerCase();

    if (sub === "top") {
      let animes = [];
      try { animes = (await jikanGet("/top/anime?limit=10") || []).map(normJikan); } catch {}
      if (!animes.length) {
        try { animes = await anilistPage({ args: "sort: SCORE_DESC", perPage: 10 }); } catch {}
      }
      if (!animes.length) {
        try { animes = await kitsuAnime("sort=-averageRating&page[limit]=10"); } catch {}
      }
      if (!animes.length) return m.reply(raraWrap("Anime Rec", "Gagal ambil top anime."));
      return m.reply(raraWrap("Anime Rec - Top", "Top Anime\n\n" + formatList(animes)));
    }

    if (sub === "season") {
      let animes = [];
      try { animes = (await jikanGet("/seasons/now?limit=10") || []).map(normJikan); } catch {}
      if (!animes.length) {
        const { year, season } = currentSeason();
        try {
          animes = await anilistPage({
            args: "season: $season, seasonYear: $seasonYear, sort: POPULARITY_DESC",
            variables: { season: SEASON_ANILIST[season], seasonYear: year },
            perPage: 10,
          });
        } catch {}
      }
      if (!animes.length) {
        try { animes = await kitsuAnime("filter[status]=current&sort=-startDate&page[limit]=10"); } catch {}
      }
      if (!animes.length) return m.reply(raraWrap("Anime Rec", "Gagal ambil anime musim ini."));
      return m.reply(raraWrap("Anime Rec - Season", "Anime Musim Ini\n\n" + formatList(animes)));
    }

    if (sub === "random") {
      let anime = null;
      try {
        const data = await jikanGet("/random/anime");
        if (data) anime = normJikan(data);
      } catch {}
      if (!anime) {
        try {
          const page = 1 + Math.floor(Math.random() * 20);
          anime = (await anilistPage({ args: "sort: POPULARITY_DESC", perPage: 1, page }))[0] || null;
        } catch {}
      }
      if (!anime) {
        try {
          const offset = Math.floor(Math.random() * 1500);
          anime = (await kitsuAnime(`page[limit]=1&page[offset]=${offset}`))[0] || null;
        } catch {}
      }
      if (!anime) return m.reply(raraWrap("Anime Rec", "Gagal ambil anime random."));
      return m.reply(raraWrap("Anime Rec - Random", formatDetail(anime)));
    }

    // Search by title
    let animes = [];
    try {
      animes = (await jikanGet("/anime?q=" + encodeURIComponent(input) + "&limit=5&order_by=score&sort=desc") || []).map(normJikan);
    } catch {}
    if (!animes.length) {
      try {
        animes = await anilistPage({
          args: "search: $search, sort: SEARCH_MATCH",
          variables: { search: input },
          perPage: 5,
        });
      } catch {}
    }
    if (!animes.length) {
      try {
        animes = await kitsuAnime(`filter[text]=${encodeURIComponent(input)}&page[limit]=5`);
      } catch {}
    }
    if (!animes.length) return m.reply(raraWrap("Anime Rec", "Anime tidak ditemukan untuk: " + input));

    return m.reply(raraWrap("Anime Rec - Search", "Hasil pencarian: " + input + "\n\n" + formatList(animes)));
  } catch (e) {
    console.error("animerec error:", e.message);
    return m.reply(raraWrap("Anime Rec", "Error: " + e.message));
  }
}

export { pluginConfig as config, handler };
