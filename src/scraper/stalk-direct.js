// RARA AI - MULTI DEVICE, AIZAT, MADE IN INDONESIA
// ═════════════════════════════════════════════
// 🔹 stalk-direct.js — fallback .stalk tanpa key zelapi.
// 🔹 Sumber gratis: GitHub API, Roblox API, t.me, KyioAPI, Nexray, japi.rest.
// ═════════════════════════════════════════════

import { getApiKey } from "../lib/rara-api-keys.js";

const TIMEOUT_MS = 20000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
const KYIO_BASE = "https://api.kyio.web.id";
const NEXRAY_BASE = "https://api.nexray.eu.cc";

let _http = null;
export function _setStalkDirectHttpForTest(fn) { _http = fn; }

const fail = (error) => ({ ok: false, error });
const ok = (data) => ({ ok: true, data });

function stripAt(s) {
  return String(s || "").trim().replace(/^@+/, "");
}

function decodeHtml(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ""; }
    })
    .replace(/&#(\d+);/g, (_, d) => {
      try { return String.fromCodePoint(Number(d)); } catch { return ""; }
    })
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, k) => ({
      amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    }[k] || ""));
}

function stripTags(s) {
  return String(s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

async function httpRequest(url, opts = {}) {
  let res;
  if (_http) {
    try { res = await _http(url, opts); }
    catch (e) { return { status: 0, text: "", json: null, error: e?.message || "gagal koneksi" }; }
  } else {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || TIMEOUT_MS);
    try {
      res = await fetch(url, {
        ...opts,
        signal: ctrl.signal,
        headers: {
          Accept: "application/json, text/html;q=0.9, */*;q=0.8",
          "User-Agent": UA,
          ...(opts.headers || {}),
        },
      });
    } catch (e) {
      return {
        status: 0,
        text: "",
        json: null,
        error: e?.name === "AbortError" ? "TIMEOUT — server lama jawab" : (e?.message || "gagal koneksi"),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  let text = "";
  try {
    if (typeof res?.text === "function") text = await res.text();
    else if (typeof res?.json === "function") text = JSON.stringify(await res.json());
  } catch {}
  let json = null;
  if (text) {
    try { json = JSON.parse(text); } catch {}
  }
  return { status: res?.status || 0, text, json };
}

function kyioGet(path, params = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  }
  const qs = p.toString();
  return `${KYIO_BASE}${path}${qs ? `?${qs}` : ""}`;
}

async function directGithub(query) {
  const username = stripAt(query);
  if (!username) return fail("QUERY_KOSONG");
  const headers = { Accept: "application/vnd.github+json" };
  const token = (() => { try { return getApiKey("github") || ""; } catch { return ""; } })();
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await httpRequest(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers });
  if (r.error) return fail(r.error);
  if (r.status === 404) return fail(`Akun GitHub "${username}" tidak ditemukan.`);
  if (r.status === 403 || r.status === 429) return fail(`GitHub menolak akses (${r.status}) — kemungkinan rate limit, coba lagi nanti.`);
  if (r.status !== 200 || !r.json?.login) return fail(`GitHub API gagal (HTTP ${r.status}).`);
  const d = r.json;
  return ok({
    status: true,
    result: {
      username: d.login,
      name: d.name || "",
      bio: d.bio || "",
      company: d.company || "",
      location: d.location || "",
      public_repos: d.public_repos,
      public_gists: d.public_gists,
      followers: d.followers,
      following: d.following,
      created_at: d.created_at,
      avatar: d.avatar_url,
      profile_url: d.html_url,
    },
  });
}

async function directGithubRepo(query) {
  const tokens = String(query || "").split("/").map((s) => s.trim());
  if (tokens.length < 2 || !tokens[0] || !tokens[1]) return fail("PARAM_KURANG");
  const [owner, repo] = tokens;
  const headers = { Accept: "application/vnd.github+json" };
  const token = (() => { try { return getApiKey("github") || ""; } catch { return ""; } })();
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await httpRequest(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { headers });
  if (r.error) return fail(r.error);
  if (r.status === 404) return fail(`Repo GitHub "${owner}/${repo}" tidak ditemukan.`);
  if (r.status === 403 || r.status === 429) return fail(`GitHub menolak akses (${r.status}) — kemungkinan rate limit, coba lagi nanti.`);
  if (r.status !== 200 || !r.json?.full_name) return fail(`GitHub API gagal (HTTP ${r.status}).`);
  const d = r.json;
  return ok({
    status: true,
    result: {
      name: d.name,
      full_name: d.full_name,
      description: d.description || "",
      stargazers_count: d.stargazers_count,
      forks_count: d.forks_count,
      language: d.language || "",
      visibility: d.visibility || (d.private ? "private" : "public"),
      private: !!d.private,
      default_branch: d.default_branch,
      open_issues_count: d.open_issues_count,
      created_at: d.created_at,
      url: d.html_url,
      avatar: d.owner?.avatar_url || "",
    },
  });
}

async function directDiscord(query) {
  const id = String(query || "").trim().replace(/^<@!?/, "").replace(/>$/, "");
  if (!/^\d{5,25}$/.test(id)) return fail("Discord user ID harus angka (bukan username).");
  const r = await httpRequest(`https://japi.rest/discord/v1/user/${encodeURIComponent(id)}`);
  if (r.error) return fail(r.error);
  if (r.status === 404 || r.status === 400) return fail(`User Discord ID ${id} tidak ditemukan.`);
  if (r.status !== 200 || !r.json?.data?.id) return fail(`japi.rest gagal (HTTP ${r.status}).`);
  const d = r.json.data;
  return ok({
    status: true,
    result: {
      username: d.username,
      global_name: d.global_name || "",
      display_name: d.display_name || "",
      discriminator: d.discriminator,
      created_at: d.createdAt,
      avatar: d.avatarURL || d.defaultAvatarURL || "",
      profile_url: `https://discord.com/users/${id}`,
    },
  });
}

async function directTelegram(query) {
  const username = stripAt(query);
  if (!/^[a-zA-Z0-9_]{3,64}$/.test(username)) return fail("Username Telegram tidak valid (huruf/angka/underscore, tanpa @).");
  const r = await httpRequest(`https://t.me/${encodeURIComponent(username)}`, { headers: { Accept: "text/html" } });
  if (r.error) return fail(r.error);
  if (r.status !== 200) return fail(`Telegram gagal (HTTP ${r.status}).`);
  const html = r.text || "";
  const titleRaw = html.match(/<div class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/i);
  if (!titleRaw) return fail(`Akun Telegram @${username} tidak ditemukan.`);
  const title = stripTags(titleRaw[1].replace(/<i[\s\S]*?<\/i>/gi, "")).trim();
  const extraRaw = html.match(/<div class="tgme_page_extra"[^>]*>([\s\S]*?)<\/div>/i);
  const descRaw = html.match(/<div class="tgme_page_description"[^>]*>([\s\S]*?)<\/div>/i);
  const imgRaw = html.match(/<meta property="og:image" content="([^"]+)"/i);
  const subscribers = extraRaw ? decodeHtml(stripTags(extraRaw[1])).trim() : "";
  const description = descRaw ? decodeHtml(stripTags(descRaw[1])).trim() : "";
  return ok({
    status: true,
    result: {
      username,
      name: decodeHtml(title),
      subscribers: subscribers || "-",
      description: description || "-",
      profile_url: `https://t.me/${username}`,
      avatar: imgRaw ? decodeHtml(imgRaw[1]) : "",
    },
  });
}

function youtubePageUrl(query) {
  const q = String(query || "").trim();
  if (/^https?:\/\//i.test(q)) return q;
  const handle = stripAt(q).replace(/\s+/g, "");
  return `https://www.youtube.com/@${encodeURIComponent(handle)}`;
}

async function directYoutube(query) {
  const q = String(query || "").trim();
  if (!q) return fail("QUERY_KOSONG");
  const clean = stripAt(q);
  const r = await httpRequest(`${NEXRAY_BASE}/stalker/youtube?username=${encodeURIComponent(clean)}`);
  const ch = r.status === 200 && r.json?.status !== false ? r.json?.result?.channel : null;
  if (ch && (ch.avatarUrl || ch.channelUrl)) {
    const page = ch.channelUrl ? await httpRequest(ch.channelUrl, { headers: { Accept: "text/html" } }) : null;
    const html = page?.text || "";
    const title = html.match(/<meta property="og:title" content="([^"]*)"/i)?.[1];
    const desc = html.match(/<meta property="og:description" content="([^"]*)"/i)?.[1];
    const img = html.match(/<meta property="og:image" content="([^"]*)"/i)?.[1];
    return ok({
      status: true,
      result: {
        username: ch.username || `@${clean}`,
        name: decodeHtml(title || ch.name || clean),
        description: decodeHtml(desc || ch.description || ""),
        avatar: ch.avatarUrl || decodeHtml(img || ""),
        profile_url: ch.channelUrl || youtubePageUrl(q),
      },
    });
  }
  const page = await httpRequest(youtubePageUrl(q), { headers: { Accept: "text/html", "Accept-Language": "en-US,en;q=0.9" } });
  if (page.error) return fail(page.error);
  if (page.status !== 200) return fail(`Channel YouTube "${clean}" tidak ditemukan (HTTP ${page.status}).`);
  const html = page.text || "";
  const title = html.match(/<meta property="og:title" content="([^"]*)"/i)?.[1];
  const desc = html.match(/<meta property="og:description" content="([^"]*)"/i)?.[1];
  const img = html.match(/<meta property="og:image" content="([^"]*)"/i)?.[1];
  if (!title) return fail(`Channel YouTube "${clean}" tidak ditemukan.`);
  return ok({
    status: true,
    result: {
      username: q.startsWith("@") ? q : `@${clean}`,
      name: decodeHtml(title),
      description: decodeHtml(desc || ""),
      avatar: decodeHtml(img || ""),
      profile_url: youtubePageUrl(q),
    },
  });
}

async function directPinterest(query) {
  const username = stripAt(query).replace(/\s+/g, "");
  if (!username) return fail("QUERY_KOSONG");
  const r = await httpRequest(`${NEXRAY_BASE}/stalker/pinterest?username=${encodeURIComponent(username)}`);
  if (r.error) return fail(r.error);
  if (r.status === 200 && r.json?.status !== false && r.json?.result?.username) {
    const d = r.json.result;
    return ok({
      status: true,
      result: {
        username: d.username,
        full_name: d.full_name || "",
        bio: d.bio || "",
        website: d.website || "",
        location: d.location || "",
        verified: !!(d.is_verified?.verified ?? d.is_verified),
        profile_url: d.profile_url || `https://pinterest.com/${d.username}`,
        followers: d.stats?.followers,
        following: d.stats?.following,
        pins: d.stats?.pins,
        boards: d.stats?.boards,
        avatar: d.image?.original || d.image?.large || d.image?.medium || d.image?.small || "",
      },
    });
  }
  const page = await httpRequest(`https://www.pinterest.com/${encodeURIComponent(username)}/`, { headers: { Accept: "text/html" } });
  if (page.error) return fail(page.error);
  if (page.status === 404) return fail(`Akun Pinterest "${username}" tidak ditemukan.`);
  if (page.status !== 200) return fail(`Pinterest gagal (HTTP ${page.status}).`);
  const html = page.text || "";
  const title = html.match(/<meta property="og:title" content="([^"]*)"/i)?.[1];
  const desc = html.match(/<meta property="og:description" content="([^"]*)"/i)?.[1];
  const img = html.match(/<meta property="og:image" content="([^"]*)"/i)?.[1];
  if (!title) return fail(`Akun Pinterest "${username}" tidak ditemukan.`);
  return ok({
    status: true,
    result: {
      username,
      full_name: decodeHtml(title),
      bio: decodeHtml(desc || ""),
      profile_url: `https://pinterest.com/${username}`,
      avatar: decodeHtml(img || ""),
    },
  });
}

async function directTiktokRepost(query) {
  const username = stripAt(query).replace(/\s+/g, "");
  if (!username) return fail("QUERY_KOSONG");
  const r = await httpRequest(`${NEXRAY_BASE}/stalker/tiktok?username=${encodeURIComponent(username)}`);
  if (r.error) return fail(r.error);
  if (r.status === 200 && r.json?.status !== false && r.json?.result?.username) {
    const d = r.json.result;
    const stats = d.stats || {};
    return ok({
      username: d.username,
      total: stats.raw_videos ?? stats.videos ?? 0,
      has_more: false,
      videos: [],
      name: d.name || "",
      bio: d.bio || "",
      followers: stats.followers || "",
      following: stats.following || "",
      likes: stats.likes || "",
      avatar: d.avatar || "",
      profile_url: d.link || `https://www.tiktok.com/@${d.username}`,
    });
  }
  const k = await httpRequest(kyioGet("/api/v2/info/tiktok-stalk-v2", { username }));
  if (k.error) return fail(k.error);
  const kr = k.status === 200 && k.json?.status !== false ? k.json?.result : null;
  if (kr && (kr.profile_details || kr.username)) {
    const pd = kr.profile_details || {};
    const stats = pd.stats || {};
    return ok({
      username: kr.username || username,
      total: stats.videoCount ?? 0,
      has_more: false,
      videos: [],
      name: pd.nickname || "",
      bio: pd.signature || "",
      followers: stats.followerCount ?? "",
      following: stats.followingCount ?? "",
      likes: stats.heartCount ?? "",
      avatar: pd.avatarLarger || pd.avatarMedium || pd.avatarThumb || "",
      profile_url: `https://www.tiktok.com/@${kr.username || username}`,
    });
  }
  if (r.status === 404 || k.status === 404) return fail(`Akun TikTok "${username}" tidak ditemukan.`);
  return fail(r.json?.message || k.json?.message || `TikTok gagal (HTTP ${r.status || k.status}).`);
}

async function directGenshin(query) {
  const uid = String(query || "").trim();
  if (!/^\d{6,12}$/.test(uid)) return fail("UID Genshin Impact harus angka.");
  const r = await httpRequest(kyioGet("/api/v2/stalk/genshin", { uid }));
  if (r.error) return fail(r.error);
  if (r.status !== 200) return fail(`Kyio gagal (HTTP ${r.status}).`);
  const d = r.json?.status !== false ? r.json?.result : null;
  const prof = d?.profile;
  if (!prof) return fail(r.json?.message || `Akun Genshin UID ${uid} tidak ditemukan.`);
  const chars = d.characters && typeof d.characters === "object"
    ? Object.values(d.characters)
    : [];
  return ok({
    user: {
      uid,
      nickname: prof.nickname || "-",
      level: prof.level,
      world_level: prof.world_level,
      achievements: prof.achievements,
      signature: prof.signature || "",
      avatar: prof.profile_picture || "",
    },
    characters: chars,
  });
}

async function directMlbb(query) {
  const tokens = String(query || "").trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return fail("PARAM_KURANG");
  const [userId, zoneId] = tokens;
  if (!/^\d+$/.test(userId) || !/^\d+$/.test(zoneId)) return fail("User ID dan Zone ID Mobile Legends harus angka.");
  const r = await httpRequest(kyioGet("/api/v2/mlbbstalk", { userId, zoneId }));
  if (r.error) return fail(r.error);
  if (r.status === 429) return fail("RATE_LIMIT (429) — coba bentar lagi");
  if (r.status !== 200) return fail(`Kyio gagal (HTTP ${r.status}).`);
  const d = r.json?.status !== false ? r.json?.result : null;
  if (!d) return fail(r.json?.message || `Akun Mobile Legends ${userId} (${zoneId}) tidak ditemukan.`);
  if (d.status === false || !d.nickname) {
    return fail(d.message || `Akun Mobile Legends ${userId} (${zoneId}) tidak ditemukan.`);
  }
  return ok({ status: true, result: d });
}

async function directRoblox(query) {
  const username = String(query || "").trim();
  if (!username) return fail("QUERY_KOSONG");
  const search = await httpRequest("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  if (search.error) return fail(search.error);
  if (search.status !== 200) return fail(`Roblox API gagal (HTTP ${search.status}).`);
  const found = Array.isArray(search.json?.data) ? search.json.data[0] : null;
  if (!found?.id) return fail(`Akun Roblox "${username}" tidak ditemukan.`);
  const id = found.id;
  const [detail, followers, followings, friends, thumb] = await Promise.all([
    httpRequest(`https://users.roblox.com/v1/users/${id}`),
    httpRequest(`https://friends.roblox.com/v1/users/${id}/followers/count`),
    httpRequest(`https://friends.roblox.com/v1/users/${id}/followings/count`),
    httpRequest(`https://friends.roblox.com/v1/users/${id}/friends/count`),
    httpRequest(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${id}&size=420x420&format=Png`),
  ]);
  const d = detail.json || {};
  const avatar = Array.isArray(thumb.json?.data) ? thumb.json.data[0]?.imageUrl : "";
  return ok({
    status: true,
    result: {
      username: d.name || found.name || username,
      display_name: d.displayName || found.displayName || "",
      description: d.description || "",
      created_at: d.created || "",
      verified: !!(d.hasVerifiedBadge ?? found.hasVerifiedBadge),
      isBanned: !!d.isBanned,
      followers: followers.json?.count ?? 0,
      following: followings.json?.count ?? 0,
      friends: friends.json?.count ?? 0,
      avatar: avatar || "",
      profile_url: `https://www.roblox.com/users/${id}/profile`,
    },
  });
}

const DIRECT = {
  discord: directDiscord,
  github: directGithub,
  githubrepo: directGithubRepo,
  roblox: directRoblox,
  telegram: directTelegram,
  youtube: directYoutube,
  pinterest: directPinterest,
  ttrepost: directTiktokRepost,
  genshin: directGenshin,
  mlbb: directMlbb,
};

export async function directStalk(platform, query) {
  const fn = DIRECT[platform];
  if (!fn) return fail(`Platform "${platform}" gak ada — ketik .stalk list`);
  const text = String(query || "").trim();
  if (!text) return fail("QUERY_KOSONG");
  return fn(text);
}

export const STALK_DIRECT_PLATFORMS = Object.keys(DIRECT);
