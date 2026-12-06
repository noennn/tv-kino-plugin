const UA = "Mozilla/5.0 (X11; Linux x86_64; rv:154.0) Gecko/20100101 Firefox/154.0";
const WSTM_API = "https://api.worldstvmobile.com/";

const CURATED = [
  { id: "canal5-mx", ref: "tvlibre:https://tvlibre.st/en-vivo/canal5-mx/", title: "Canal 5 México", kind: "live" },
  { id: "hbo-us", ref: "freetv:https://freetv.studio/es/channel/HBO.us", title: "HBO", kind: "live" },
  { id: "bitme-latam", ref: "iptvweb:https://iptv-web.app/MX/bitMeLatinAmerica.mx/", title: "bitMe Latin America", kind: "live" },
];

async function fetchText(url, referer) {
  const headers = { "User-Agent": UA, "Accept-Language": "es-MX,es;q=0.9,en;q=0.7" };
  if (referer) headers["Referer"] = referer;
  const r = await kino.fetch(url, { maxBytes: 2000000, headers });
  if (!r.ok) throw kino.error("unavailable", "http " + r.status + " " + url.slice(0, 60));
  return r.text();
}

async function fetchJson(url) {
  const r = await kino.fetch(url, { maxBytes: 2000000, headers: { "User-Agent": UA, "Accept": "application/json" } });
  if (!r.ok) throw kino.error("unavailable", "http " + r.status + " " + url.slice(0, 60));
  try {
    return r.json();
  } catch (e) {
    return JSON.parse(r.text());
  }
}

function unescapeHtml(s) {
  return String(s || "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"');
}

function cleanText(s) {
  return String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findM3u8(html) {
  const text = unescapeHtml(html);
  const matches = text.match(/https?:\/\/[^\s"'<>\\]+\.m3u8(?:\?[^\s"'<>\\]*)?/g) || [];
  for (const u of matches) {
    if (/schedule|epg|guide/i.test(u)) continue;
    return u;
  }
  return "";
}

function wstmItem(ch) {
  if (!ch || !ch.id || !ch.name) return null;
  return {
    id: "wstm-" + String(ch.id).replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 100),
    ref: "wstm:" + ch.id,
    title: String(ch.name).trim(),
    kind: "live",
  };
}

async function wstmByCountry(country) {
  const data = await fetchJson(WSTM_API + "channelsbycountry?country=" + encodeURIComponent(country));
  const list = Array.isArray(data) ? data : [];
  return list.map(wstmItem).filter(Boolean);
}

async function iptvwebMxItems() {
  const html = await fetchText("https://iptv-web.app/MX/");
  const items = [];
  const seen = new Set();
  const re = /<a[^>]+href="(\/MX\/[^"]+\/)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html)) && items.length < 80) {
    const path = m[1];
    if (seen.has(path)) continue;
    seen.add(path);
    const inner = m[2] || "";
    const name = cleanText(inner.replace(/<span[^>]*aria-hidden="true"[\s\S]*?<\/span>/g, " "));
    const img = inner.match(/<img[^>]+src="([^"]+)"/);
    if (!name) continue;
    const item = {
      id: "iptvweb-" + path.replace(/[^A-Za-z0-9]+/g, "-").slice(0, 100),
      ref: "iptvweb:https://iptv-web.app" + path,
      title: name.slice(0, 80),
      kind: "live",
    };
    if (img) item.poster = img[1].startsWith("http") ? img[1] : "https://iptv-web.app" + img[1];
    items.push(item);
  }
  return items;
}

export async function home() {
  const rows = [{ id: "destacados", title: "Premium y destacados", items: CURATED }];
  try {
    const mx = await wstmByCountry("MX");
    if (mx.length) rows.push({ id: "mx", title: "México", ref: "wstm-country:MX", items: mx.slice(0, 80) });
  } catch (e) {}
  try {
    const web = await iptvwebMxItems();
    if (web.length) rows.push({ id: "iptvweb-mx", title: "México (IPTV Web)", items: web });
  } catch (e) {}
  return rows;
}

export async function search(query) {
  const q = query && typeof query === "object" ? query.q : query;
  const term = q ? String(q).trim() : "";
  const out = [];
  if (term) {
    const t = term.toLowerCase();
    for (const c of CURATED) if (c.title.toLowerCase().includes(t)) out.push(c);
  }
  try {
    const data = await fetchJson(WSTM_API + "channelsbyname?filter=" + encodeURIComponent(term));
    const list = Array.isArray(data) ? data : data && data.data ? data.data : [];
    for (const ch of list) {
      const item = wstmItem(ch);
      if (item && !out.some((x) => x.ref === item.ref)) out.push(item);
      if (out.length >= 60) break;
    }
  } catch (e) {}
  return out;
}

async function resolveWstm(id) {
  const data = await fetchJson(WSTM_API + "streambyid?id=" + encodeURIComponent(id));
  const url = data && data.url;
  if (!url) throw kino.error("unavailable", "sin stream para " + id);
  const headers = { "User-Agent": (data && data.user_agent) || UA };
  if (data && data.referrer) headers["Referer"] = data.referrer;
  return {
    url,
    mime: "application/vnd.apple.mpegurl",
    headers,
    label: (data && (data.title || data.quality)) || "En vivo",
  };
}

async function resolveTvlibre(pageUrl) {
  const html = await fetchText(pageUrl);
  const embeds = [];
  const iframe = html.match(/<iframe[^>]+src="([^"]+)"/i);
  if (iframe) embeds.push(iframe[1]);
  const onclick = [...html.matchAll(/iframe'\)\.src='([^']+)'/g)].map((x) => x[1]);
  for (const u of onclick) if (!embeds.includes(u)) embeds.push(u);
  for (const embed of embeds) {
    try {
      const ehtml = await fetchText(embed, pageUrl);
      const m = unescapeHtml(ehtml).match(/"src"\s*:\s*"([^"]+\.m3u8[^"]*)"/);
      const url = (m && m[1]) || findM3u8(ehtml);
      if (url) {
        return {
          url,
          mime: "application/vnd.apple.mpegurl",
          headers: { "User-Agent": UA, "Referer": embed },
          label: "En vivo",
        };
      }
    } catch (e) {}
  }
  throw kino.error("unavailable", "sin stream en TV Libre");
}

async function resolveIptvweb(pageUrl) {
  const html = await fetchText(pageUrl);
  const url = findM3u8(html);
  if (!url) throw kino.error("unavailable", "sin stream en IPTV Web");
  return { url, mime: "application/vnd.apple.mpegurl", headers: { "User-Agent": UA }, label: "En vivo" };
}

async function resolveFreetv(pageUrl) {
  const html = await fetchText(pageUrl);
  const text = unescapeHtml(html);
  const m = text.match(/"streamUrls"\s*:\s*\[\s*"([^"]+)"/);
  if (!m) throw kino.error("unavailable", "sin stream en FreeTV");
  return { url: m[1], mime: "application/vnd.apple.mpegurl", headers: { "User-Agent": UA }, label: "En vivo" };
}

export async function resolve(ref) {
  const r = String(ref || "");
  if (r.startsWith("wstm:")) return await resolveWstm(r.slice(5));
  if (r.startsWith("tvlibre:")) return await resolveTvlibre(r.slice(8));
  if (r.startsWith("iptvweb:")) return await resolveIptvweb(r.slice(8));
  if (r.startsWith("freetv:")) return await resolveFreetv(r.slice(7));
  const html = await fetchText(r);
  const url = findM3u8(html);
  if (!url) throw kino.error("unavailable", "sin stream encontrado");
  return { url, mime: "application/vnd.apple.mpegurl", headers: { "User-Agent": UA }, label: "En vivo" };
}
