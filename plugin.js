const UA = "Mozilla/5.0 (X11; Linux x86_64; rv:154.0) Gecko/20100101 Firefox/154.0";
const WSTM_API = "https://api.worldstvmobile.com/";

const CURATED = [
  { id: "las-estrellas", ref: "wstm:LasEstrellas.mx", title: "Las Estrellas", kind: "live" },
  { id: "canal5-mx", ref: "tvlibre:https://tvlibre.st/en-vivo/canal5-mx/", title: "Canal 5 México", kind: "live" },
];

// Channels verified to actually serve HLS (probed 2026-12-06): World TV MX ids.
const VERIFIED_WSTM = new Set(("8NTV.mx,ADN40.mx,AMXNoticias.mx,AlcanceTV.mx,AntenaTV.mx,AzCorazon.mx,Azteca7.mx,AztecaUno.mx,B15Fresnillo.mx,B15Zacatecas.mx,Bandamax.mx,CBTVMichoacan.mx,Canal10Durango.mx,Canal22Nacional.mx,Canal26.mx,Canal33Tijuana.mx,Canal44.mx,Canal5TVCozumel.mx,CanalOnce.mx,CanalParlamentodelCongresodeJalisco.mx,CanaldelCongreso451.mx,CineLatino.mx,ClaroCinema.mx,ClaroSports.mx,ConectaTV.mx,CreaLaTV.mx,DePeliculaLatinAmerica.mx,DePeliculaPlus.mx,DiscoveryHomeHealthLatinAmerica.mx,DistritoComedia.mx,EclipseTV.mx,ElChavoTV.mx,ExpresaTV.mx,FOXCentral.mx,GikTVMX.mx,Golden.mx,GoldenPlus.mx,IERTBCSCanal82.mx,ILCECanal15SummaSaberes.mx,ITVDeportes.mx,IcrtvColima.mx,ImagenTV.mx,JaliscoTV.mx,JusticiaTV.mx,LasEstrellas.mx,LoboTV.mx,MC.mx,MVSTV.mx,MexiquenseTV.mx,MilenioTelevision.mx,MonteMaria.mx,MultiPremier.mx,MultimediosBajio.mx,MultimediosCDMX.mx,MultimediosCiudadJuarez.mx,MultimediosGuadalajara.mx,MultimediosLaguna.mx,MultimediosMonterrey.mx,MultimediosPuebla.mx,MultimediosSaltillo.mx,MyTimeMovieNetwork.mx,NationalGeographic.mx,NayaritComunica.mx,NueveTV.mx,PSN.mx,PSNCanal452.mx,Panico.mx,PopcornCentral.mx,PresumiendoMexico.mx,RCGTV.mx,RTQQueretaro.mx,SICOMTelevision.mx,SIPSETV81.mx,SIPSETVCUN81.mx,SistemaMichoacanodeTV.mx,TRCTV.mx,TVBUAP.mx,TVCuatro42.mx,TVLobo.mx,TVMarLaPaz.mx,TVMarLosCabos.mx,TVMarPuertoVallarta.mx,TVMigrante.mx,TVPCuliacan.mx,TVPLosMochis.mx,TVPMazatlan.mx,TVPObregon.mx,TVUG.mx,TeleFormula.mx,TeleYucatan.mx,Telemax.mx,TeleplaySureste.mx,Teleritmo.mx,TlnovelasLatinAmerica.mx,TuristikTV.mx,UAATV.mx,UMTV.mx,UltraTVPuebla.mx,UnivisionLatinAmerica.mx,VBMediaTV.mx,VisionTelevision.mx,WeatherSpy.mx,XHBZCTDT.mx,XHFGLTDT.mx,XHGVTDT.mx,XHIJTDT.mx,XHTTGTDT.mx,XHUNESTDT.mx,XHZHZTDT.mx,ZAZ.mx,bitMe.mx,bitMeLatinAmerica.mx").split(","));

const VERIFIED_IPTVWEB = new Set("AztecaDeportesNetwork.mx,AztecaInternacional.mx,LasEstrellasLatinAmerica.mx,MariaVision.mx,TeleHit.mx".split(","));

// Premium linear channels in Spanish/LatAm feeds only (no 24/7 loops, no English feeds).
const PREMIUM_WSTM = [
  { id: "HBOLatinAmerica.us", name: "HBO Latin America" },
  { id: "HBO2LatinAmerica.us", name: "HBO 2 Latin America" },
  { id: "HBOFamilyLatinAmerica.us", name: "HBO Family Latin America" },
  { id: "WarnerChannel.us", name: "Warner Channel" },
  { id: "AXNLatinAmerica.us", name: "AXN Latin America" },
  { id: "AMCSeriesLatinAmerica.us", name: "AMC Series Latin America" },
  { id: "StudioUniversalLatinAmerica.us", name: "Studio Universal Latin America", es: true },
  { id: "UniversalTVLatinAmerica.us", name: "Universal TV Latin America" },
  { id: "DiscoveryChannelLatinAmerica.us", name: "Discovery Channel Latin America" },
  { id: "InvestigationDiscoveryLatinAmerica.us", name: "Investigation Discovery Latin America" },
];

const EXTRA_WSTM = [];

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

const DATA_URL = "https://raw.githubusercontent.com/noennn/tv-kino-plugin/main/data.json";
let dataCache = null;
async function loadData() {
  if (dataCache) return dataCache;
  try {
    dataCache = await fetchJson(DATA_URL);
  } catch (e) {
    dataCache = { logos: {}, direct: [] };
  }
  return dataCache;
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

function wstmItem(ch, logos) {
  if (!ch || !ch.id || !ch.name) return null;
  const item = {
    id: "wstm-" + String(ch.id).replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 100),
    ref: "wstm:" + ch.id,
    title: String(ch.name).trim(),
    kind: "live",
  };
  if (logos && logos[ch.id]) item.poster = logos[ch.id];
  return item;
}

async function wstmByCountry(country, logos) {
  const data = await fetchJson(WSTM_API + "channelsbycountry?country=" + encodeURIComponent(country));
  const list = Array.isArray(data) ? data : [];
  return list.map((ch) => wstmItem(ch, logos)).filter(Boolean);
}

async function iptvwebMxItems(slugSet) {
  const html = await fetchText("https://iptv-web.app/MX/");
  const items = [];
  const seen = new Set();
  const re = /<a[^>]+href="(\/MX\/[^"]+\/)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html)) && items.length < 80) {
    const path = m[1];
    if (seen.has(path)) continue;
    seen.add(path);
    const slug = path.replace(/^\/MX\//, "").replace(/\/$/, "");
    if (slugSet && !slugSet.has(slug)) continue;
    const inner = m[2] || "";
    const name = cleanText(inner.replace(/<span[^>]*aria-hidden="true"[\s\S]*?<\/span>/g, " ")).replace(/\s+\d+$/, "");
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

function wstmRefItem(id, name, es, logos) {
  const item = { id: "wstm-" + String(id).replace(/[^A-Za-z0-9._-]+/g, "-"), ref: "wstm:" + id, title: es ? name + " · Español" : name, kind: "live" };
  if (logos && logos[id]) item.poster = logos[id];
  return item;
}

function directItems(data) {
  const logos = (data && data.logos) || {};
  return ((data && data.direct) || []).map((d, i) => {
    const item = { id: "direct-" + i, ref: "direct:" + i, title: d.es ? d.title + " · Español" : d.title, kind: "live" };
    if (logos[d.id]) item.poster = logos[d.id];
    return item;
  });
}

async function buildVerifiedItems() {
  const data = await loadData();
  const logos = data.logos || {};
  const items = CURATED.map((c) => {
    const key = c.ref.startsWith("wstm:") ? c.ref.slice(5) : "Canal5.mx";
    return logos[key] ? { ...c, poster: logos[key] } : c;
  });
  const seenRefs = new Set(items.map((x) => x.ref));
  for (const ex of PREMIUM_WSTM) {
    const it = wstmRefItem(ex.id, ex.name, ex.es, logos);
    if (!seenRefs.has(it.ref)) { items.push(it); seenRefs.add(it.ref); }
  }
  for (const ex of EXTRA_WSTM) {
    const it = wstmRefItem(ex.id, ex.name, ex.es, logos);
    if (!seenRefs.has(it.ref)) { items.push(it); seenRefs.add(it.ref); }
  }
  for (const it of directItems(data)) {
    if (!seenRefs.has(it.ref)) { items.push(it); seenRefs.add(it.ref); }
  }
  try {
    const mx = await fetchJson(WSTM_API + "channelsbycountry?country=MX");
    const list = Array.isArray(mx) ? mx : [];
    for (const ch of list) {
      if (!ch || !VERIFIED_WSTM.has(ch.id)) continue;
      const item = wstmItem(ch, logos);
      if (item) items.push(item);
    }
  } catch (e) {}
  try {
    const web = await iptvwebMxItems(VERIFIED_IPTVWEB);
    for (const it of web) items.push(it);
  } catch (e) {}
  return items;
}

export async function home() {
  const items = await buildVerifiedItems();
  return [{ id: "que-sirven", title: "Canales que sí reproducen", ref: "verified", items: items.slice(0, 60) }];
}

function toLiveItem(item, i) {
  const slug = String(item.title || "canal").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const out = { id: "ch" + i + "-" + (slug || "canal"), title: item.title, ref: item.ref };
  if (item.poster) out.poster = item.poster;
  return out;
}

export async function liveCategories() {
  return [
    { id: "verified", title: "Canales que sí reproducen" },
    { id: "premium", title: "Premium" },
  ];
}

export async function liveChannels(arg) {
  const categoryId = (arg && arg.categoryId) || "verified";
  const cursor = (arg && arg.cursor) || "0";
  let all;
  if (categoryId === "premium") {
    const data = await loadData();
    const logos = data.logos || {};
    all = [
      ...PREMIUM_WSTM.map((ex) => wstmRefItem(ex.id, ex.name, ex.es, logos)),
      ...directItems(data),
    ];
  } else {
    all = await buildVerifiedItems();
  }
  const start = Math.max(0, parseInt(cursor || "0", 10) || 0);
  const page = all.slice(start, start + 60);
  return {
    items: page.map((it, i) => toLiveItem(it, start + i)),
    next: start + 60 < all.length ? String(start + 60) : null,
  };
}

export async function liveSearch(q) {
  const term = q ? String(q).trim() : "";
  const found = await search({ q: term });
  return { items: (found || []).slice(0, 60).map((it, i) => toLiveItem(it, i)), next: null };
}

export async function browse(ref, cursor) {
  const all = await buildVerifiedItems();
  const start = Math.max(0, parseInt(cursor || "0", 10) || 0);
  const items = all.slice(start, start + 100);
  const next = start + 100 < all.length ? String(start + 100) : null;
  return { items, next };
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
    const logos = (await loadData()).logos || {};
    for (const ch of list) {
      const item = wstmItem(ch, logos);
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

async function resolveGeneric(pageUrl) {
  const html = await fetchText(pageUrl);
  let url = findM3u8(html);
  if (!url) {
    const ifr = html.match(/<iframe[^>]+src="([^"]+)"/i);
    if (ifr) {
      const ehtml = await fetchText(ifr[1], pageUrl);
      url = findM3u8(ehtml);
    }
  }
  if (!url) throw kino.error("unavailable", "sin stream encontrado");
  return { url, mime: "application/vnd.apple.mpegurl", headers: { "User-Agent": UA }, label: "En vivo" };
}

export async function resolve(ref) {
  const r = String(ref || "");
  if (r.startsWith("wstm:")) return await resolveWstm(r.slice(5));
  if (r.startsWith("tvlibre:")) return await resolveTvlibre(r.slice(8));
  if (r.startsWith("iptvweb:")) return await resolveIptvweb(r.slice(8));
  if (r.startsWith("freetv:")) return await resolveFreetv(r.slice(7));
  if (r.startsWith("direct:")) {
    const data = await loadData();
    const d = (data.direct || [])[parseInt(r.slice(7), 10)];
    if (!d || !d.url) throw kino.error("unavailable", "sin stream directo");
    const headers = { "User-Agent": d.user_agent || UA };
    if (d.referrer) headers["Referer"] = d.referrer;
    return { url: d.url, mime: "application/vnd.apple.mpegurl", headers, label: d.title };
  }
  if (r.startsWith("livetv:")) return await resolveGeneric(r.slice(7));
  if (r.startsWith("generic:")) return await resolveGeneric(r.slice(8));
  const html = await fetchText(r);
  const url = findM3u8(html);
  if (!url) throw kino.error("unavailable", "sin stream encontrado");
  return { url, mime: "application/vnd.apple.mpegurl", headers: { "User-Agent": UA }, label: "En vivo" };
}
