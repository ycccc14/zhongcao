// Pure logic: no DOM, no storage, so node tests can import it.

export const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (now) => isoDate(now || new Date());
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const parseDate = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const diffDays = (from, to) => Math.round((parseDate(to) - parseDate(from)) / 86400000);
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// ---------- links ----------

export function firstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"'，。！？、；）)】\]]+/i);
  return m ? m[0] : '';
}

export function linkKind(url) {
  const h = (String(url).match(/^https?:\/\/([^/?#:]+)/i) || [])[1] || '';
  // Whole domain names only (the name itself or a sub-domain of it): notxiaohongshu.com is just a web page.
  if (/(^|\.)(xhslink\.com|xiaohongshu\.com|rednote\.com)$/i.test(h)) return 'xhs';
  if (/(^|\.)instagram\.com$/i.test(h)) return 'ins';
  if (/(^|\.)(goo\.gl|g\.co|google\.(com|[a-z]{2})(\.[a-z]{2})?)$/i.test(h)) return 'maps';
  return h ? 'web' : '';
}

export const SOURCE_LABEL = { xhs: '小红书', ins: 'Instagram', maps: 'Google Maps', web: '网页', shot: '截图', video: '视频' };

// ---------- distance & travel ----------

export function km(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function fmtKm(d) {
  if (d == null) return '';
  return d < 1 ? `${Math.round(d * 1000 / 10) * 10} m` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km`;
}

export function fmtMin(m) {
  if (m == null) return '';
  m = Math.max(1, Math.round(m));
  return m < 60 ? `${m} 分钟` : `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}`;
}

// Rough times from straight-line distance when no route is known yet (roads are ~1.3× longer).
export const walkMin = (d) => (d * 1.3 / 4.8) * 60;
export const driveMin = (d) => (d * 1.35 / (d < 5 ? 22 : d < 20 ? 32 : 55)) * 60 + 4;

// How to get there. route = {walk:{km,min}, drive:{km,min}} from a routing service when known.
export function travelAdvice(d, route) {
  if (d == null) return null;
  const walk = route && route.walk ? route.walk.min : walkMin(d);
  const drive = route && route.drive ? route.drive.min : driveMin(d);
  const roadKm = route && route.drive ? route.drive.km : d * 1.35;
  let mode;
  let say;
  if (walk <= 15) { mode = 'walk'; say = `走路就到，约 ${fmtMin(walk)}`; }
  else if (walk <= 30) { mode = 'walk'; say = `走路 ${fmtMin(walk)}，或打车 ${fmtMin(drive)}`; }
  else if (roadKm <= 25) { mode = 'car'; say = `开车/打车约 ${fmtMin(drive)}`; }
  else { mode = 'car'; say = `较远：开车约 ${fmtMin(drive)}，可以顺路时再去`; }
  const transitHint = roadKm > 3 && roadKm <= 40 ? '也可以看看公共交通' : '';
  return { mode, say, walk, drive, roadKm, transitHint, estimated: !route };
}

// A real coordinate pair or null. Only numbers (or number strings) in range count, so links never carry anything else.
export function coords(p) {
  if (!p) return null;
  const num = (x) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN);
  const lat = num(p.lat);
  const lng = num(p.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function navLinks(dest, origin) {
  const c = coords(dest);
  if (!c) {
    const q = encodeURIComponent([dest && dest.name, dest && dest.address].filter(Boolean).join(' '));
    return { google: `https://www.google.com/maps/search/?api=1&query=${q}`, waze: `https://waze.com/ul?q=${q}`, apple: `https://maps.apple.com/?q=${q}` };
  }
  const oc = coords(origin);
  const d = `${c.lat},${c.lng}`;
  const o = oc ? `&origin=${oc.lat},${oc.lng}` : '';
  const name = encodeURIComponent(dest.name || '');
  return {
    google: `https://www.google.com/maps/dir/?api=1${o}&destination=${d}`,
    transit: `https://www.google.com/maps/dir/?api=1${o}&destination=${d}&travelmode=transit`,
    waze: `https://waze.com/ul?ll=${d}&navigate=yes`,
    apple: `https://maps.apple.com/?daddr=${d}${oc ? `&saddr=${oc.lat},${oc.lng}` : ''}&q=${name}`,
    grab: `grab://open?screenType=BOOKING&dropOffLatitude=${c.lat}&dropOffLongitude=${c.lng}&dropOffName=${name}`,
  };
}

// ---------- food ----------

export const FOOD_STATUS = { want: '想吃', been: '吃过', skip: '不去了' };

// Fixed cuisine types. The AI picks one; guessCuisine() is the fallback for manual entries and old records.
// Order matters for guessing: shop types (dessert, café) first, then a cuisine's country (韩式烤肉 = Korean),
// then cooking styles (hot pot, BBQ), then the broad ones (Western, Chinese).
export const CUISINES = [
  { key: 'dessert', label: '甜品饮品', icon: '🍰', re: /甜品|甜点|蛋糕|dessert|cake|雪花冰|刨冰|奶茶|饮品|bubble ?tea|boba|gelato|ice ?cream|冰淇淋|糖水|tea ?shop/i },
  { key: 'bakery', label: '面包烘焙', icon: '🥐', re: /面包|烘焙|bakery|bread|可颂|croissant|贝果|bagel|patisserie/i },
  { key: 'cafe', label: '咖啡早午餐', icon: '☕', re: /咖啡|cafe|café|coffee|brunch|早午餐|kopi(?!tiam)/i },
  { key: 'hk', label: '港式', icon: '🫖', re: /港式|茶餐厅|烧腊|点心|dim ?sum|cha ?chaan|香港/i },
  { key: 'taiwan', label: '台式', icon: '🧋', re: /台式|台湾|卤肉饭|盐酥鸡|taiwan/i },
  { key: 'japanese', label: '日料', icon: '🍣', re: /日料|日本|日式|寿司|拉面|居酒屋|丼|omakase|japanese|sushi|ramen|izakaya|udon|乌冬|天妇罗/i },
  { key: 'korean', label: '韩餐', icon: '🇰🇷', re: /韩餐|韩国|韩式|korean|kimchi|泡菜|部队锅|拌饭|bibimbap|tteok/i },
  { key: 'thai', label: '泰餐', icon: '🇹🇭', re: /泰餐|泰国|泰式|thai|冬阴功|tom ?yum|船面|boat noodle|mookata/i },
  { key: 'vietnamese', label: '越南菜', icon: '🇻🇳', re: /越南|vietnam|pho\b|banh ?mi/i },
  { key: 'malay', label: '南洋马来', icon: '🇲🇾', re: /马来|南洋|娘惹|nyonya|peranakan|mamak|nasi|roti ?canai|laksa|叻沙|椰浆饭|kopitiam|印尼|indonesia/i },
  { key: 'indian', label: '印度菜', icon: '🇮🇳', re: /印度|indian|biryani|naan|tandoori|banana ?leaf|masala/i },
  { key: 'italian', label: '意大利菜', icon: '🍝', re: /意大利|意式|italian|pasta|pizza|披萨|trattoria/i },
  { key: 'mexican', label: '墨西哥菜', icon: '🌮', re: /墨西哥|mexican|taco|burrito/i },
  { key: 'middleeast', label: '中东菜', icon: '🧆', re: /中东|土耳其|turkish|arab|kebab|shawarma|lebanese|阿拉伯/i },
  { key: 'hotpot', label: '火锅', icon: '🍲', re: /火锅|hot ?pot|shabu|steamboat|麻辣香锅|串串/i },
  { key: 'bbq', label: '烧烤', icon: '🍢', re: /烧烤|烤肉|烤串|bbq|barbecue|yakiniku|烧鸟|yakitori/i },
  { key: 'seafood', label: '海鲜', icon: '🦞', re: /海鲜|seafood|螃蟹|crab|lobster|生蚝|oyster/i },
  { key: 'veg', label: '素食', icon: '🥗', re: /素食|斋|vegan|vegetarian|plant.based/i },
  { key: 'western', label: '西餐', icon: '🍽️', re: /西餐|western|steak|牛排|汉堡|burger|bistro|french|法餐|法式|grill/i },
  { key: 'chinese', label: '中餐', icon: '🥢', re: /中餐|中菜|川菜|湘菜|粤菜|东北菜|江浙|本帮|小炒|煮炒|饺子|面馆|兰州|麻辣烫|chinese|酸菜鱼|烤鱼|客家|潮州/i },
  { key: 'other', label: '其他', icon: '🍴', re: /$^/ },
];
export const CUISINE_KEYS = CUISINES.map((c) => c.key);
export const cuisineInfo = (key) => CUISINES.find((c) => c.key === key) || CUISINES[CUISINES.length - 1];

export function guessCuisine(...texts) {
  const s = texts.flat().filter(Boolean).join(' ');
  if (!s.trim()) return 'other';
  const hit = CUISINES.find((c) => c.re.test(s));
  return hit ? hit.key : 'other';
}

// The cuisine type of a stored record (records saved before types existed are guessed).
export const cuisineOf = (f) => (CUISINE_KEYS.includes(f.category) ? f.category
  : guessCuisine(f.cuisine, f.tags, f.name, (f.dishes || []).map((d) => d.name)));

export function priceText(p) {
  if (!p) return '';
  const cur = p.currency || '';
  const n = (x) => (x == null || x === '' ? null : Number(x));
  const lo = n(p.min);
  const hi = n(p.max);
  const per = p.per ? ` / ${p.per}` : '';
  if (lo != null && hi != null && lo !== hi) return `${cur}${lo}–${hi}${per}`;
  if (lo != null || hi != null) return `${cur}${lo != null ? lo : hi}${per}`;
  return p.text || '';
}

// A promo: {title, detail, start, end, time}. Status relative to `on` (YYYY-MM-DD).
export function promoStatus(promo, on) {
  const s = validDate(promo.start) ? promo.start : '';
  const e = validDate(promo.end) ? promo.end : '';
  if (e && e < on) return { key: 'expired', label: '已结束' };
  if (s && s > on) return { key: 'soon', label: `${diffDays(on, s)} 天后开始` };
  if (e) {
    const left = diffDays(on, e);
    return left <= 3 ? { key: 'ending', label: left === 0 ? '今天最后一天' : `还剩 ${left} 天` } : { key: 'active', label: `到 ${e.slice(5).replace('-', '/')}` };
  }
  if (s) return { key: 'active', label: '进行中' };
  return { key: 'unknown', label: '' };
}

export const livePromos = (food, on) => (food.promos || []).filter((p) => ['active', 'ending'].includes(promoStatus(p, on).key));

// Names for matching the same restaurant across posts: lower case, no spaces/punctuation/branch in brackets.
export function normName(name) {
  return String(name || '').toLowerCase()
    .replace(/[(（【\[].*?[)）】\]]/g, '')
    .replace(/(restaurant|cafe|café|kopitiam|餐厅|餐馆|饭店|茶餐室|cafe & bar)/g, '')
    .replace(/[\s·・.,，。'’"“”!！?？&@#\-_/|:：]/g, '');
}

// The name a record gets when the AI couldn't read one. Two of these are not the same place.
export const UNNAMED_FOOD = '未命名餐厅';

export function sameRestaurant(a, b) {
  if (String(a.name || '').trim() === UNNAMED_FOOD || String(b.name || '').trim() === UNNAMED_FOOD) return false;
  const x = normName(a.name);
  const y = normName(b.name);
  if (!x || !y) return false;
  const nameHit = x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x)));
  if (!nameHit) return false;
  const d = km(a, b);
  // A one-letter name says too little on its own: only the map can tell it's the same place.
  if (d == null) return Math.min(x.length, y.length) >= 2;
  return d < 2;
}

export const findDuplicate = (list, cand) => list.find((f) => f.id !== cand.id && sameRestaurant(f, cand)) || null;

const uniqBy = (arr, key) => {
  const seen = new Set();
  return arr.filter((x) => { const k = key(x); if (!k || seen.has(k)) return false; seen.add(k); return true; });
};

// Like uniqBy, but an item with no key is kept (it can't be a repeat of anything): merging must never drop data.
const uniqKeep = (arr, key) => {
  const seen = new Set();
  return arr.filter((x) => { const k = key(x); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; });
};

// Light key for dishes and promo titles: case and spaces only. Brackets stay, so 炸鸡(大) and 炸鸡(小) are two dishes.
const itemKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');

// Merge `b` into `a` (a wins on conflicts, b fills the gaps; lists are joined).
export function mergeFood(a, b) {
  const out = { ...a };
  if (!CUISINE_KEYS.includes(out.category) || out.category === 'other') out.category = CUISINE_KEYS.includes(b.category) ? b.category : out.category;
  for (const k of ['branch', 'cuisine', 'area', 'address', 'city', 'hours', 'phone', 'summary']) if (!out[k] && b[k]) out[k] = b[k];
  if (out.lat == null && b.lat != null) { out.lat = b.lat; out.lng = b.lng; out.geo = b.geo; }
  const p = a.price || {};
  if (p.min == null && p.max == null && !p.text && b.price) out.price = b.price;
  out.dishes = uniqKeep([...(a.dishes || []), ...(b.dishes || [])], (d) => itemKey(d && d.name));
  // Same title + same end date = same promo; an untitled promo is matched on its wording.
  out.promos = uniqKeep([...(a.promos || []), ...(b.promos || [])], (x) => (x && (x.title || x.detail) ? `${itemKey(x.title)}|${x.end || ''}|${x.title ? '' : itemKey(x.detail)}` : ''));
  out.tags = uniqBy([...(a.tags || []), ...(b.tags || [])], (t) => t);
  out.images = uniqBy([...(a.images || []), ...(b.images || [])], (i) => i);
  out.sources = uniqKeep([...(a.sources || []), ...(b.sources || [])], (s) => s && (s.url || s.at));
  out.notes = [a.notes, b.notes].filter(Boolean).join('\n');
  out.updated = Date.now();
  return out;
}

// Normalise what the AI sends back for one restaurant into a stored record shape.
export function foodFromAi(r, extra) {
  const num = (x) => (x == null || x === '' || Number.isNaN(Number(x)) ? null : Number(x));
  return {
    id: uid(),
    status: 'want',
    name: (r.name || '').trim() || UNNAMED_FOOD,
    branch: r.branch || '',
    cuisine: r.cuisine || '',
    category: CUISINE_KEYS.includes(r.category) && r.category !== 'other' ? r.category : guessCuisine(r.cuisine, r.tags, r.name, (r.dishes || []).map((d) => d && d.name)),
    area: r.area || '',
    address: r.address || '',
    city: r.city || '',
    country: r.country || '',
    price: { currency: r.price && r.price.currency || '', min: num(r.price && r.price.min), max: num(r.price && r.price.max), per: r.price && r.price.per || '', text: r.price && r.price.text || '' },
    dishes: (r.dishes || []).filter((d) => d && d.name).map((d) => ({ name: d.name, price: d.price || '', note: d.note || '', star: !!d.must })),
    promos: (r.promos || []).filter((p) => p && (p.title || p.detail)).map((p) => ({ title: p.title || '', detail: p.detail || '', start: validDate(p.start) ? p.start : '', end: validDate(p.end) ? p.end : '', time: p.time || '' })),
    hours: r.hours || '',
    phone: r.phone || '',
    tags: (r.tags || []).filter(Boolean),
    summary: r.summary || '',
    lat: null, lng: null, geo: '',
    images: [], sources: [], notes: '', rating: 0,
    created: Date.now(), updated: Date.now(),
    ...(extra || {}),
  };
}

export function geoQueries(f) {
  const parts = (...xs) => xs.filter(Boolean).join(' ').trim();
  return uniqBy([
    parts(f.address),
    parts(f.name, f.branch, f.area, f.city),
    parts(f.name, f.city || f.country),
    parts(f.area, f.city),
  ], (x) => x);
}

// ---------- nails ----------

export const NAIL_COLORS = {
  nude: { label: '裸色/奶茶', hex: '#d9b8a0' }, white: { label: '白色/奶白', hex: '#f4efe9' }, pink: { label: '粉色', hex: '#f2a7b8' },
  red: { label: '红色/酒红', hex: '#b8323f' }, orange: { label: '橘/珊瑚', hex: '#f08a5d' }, yellow: { label: '黄色', hex: '#f3d36b' },
  green: { label: '绿色', hex: '#86b38a' }, blue: { label: '蓝色', hex: '#7da2d6' }, purple: { label: '紫色', hex: '#ad8fd0' },
  brown: { label: '棕/焦糖', hex: '#8a5a3c' }, black: { label: '黑色', hex: '#2b2626' }, grey: { label: '灰色', hex: '#a3a3aa' },
  silver: { label: '银/镜面', hex: '#c9ccd3' }, gold: { label: '金色', hex: '#d4af5a' }, multi: { label: '多色/撞色', hex: 'linear-gradient(135deg,#f2a7b8,#7da2d6,#f3d36b)' },
  clear: { label: '透明/裸感', hex: '#efe6e1' },
};
export const NAIL_STYLES = ['纯色', '法式', '猫眼', '渐变/晕染', '腮红', '手绘', '花朵', '亮片/闪粉', '贴钻/饰品', '镜面/极光', '大理石/石纹', '格纹/波点', '卡通/可爱', '立体/浮雕', '磨砂', '珍珠/贝壳', '线条/几何', '豹纹/动物纹', '节日'];
export const NAIL_SHAPES = ['方形', '方圆', '椭圆', '圆形', '杏仁', '尖形', '芭蕾/梯形'];
export const NAIL_LENGTHS = ['短', '中', '长'];
export const NAIL_VIBES = ['温柔', '日常通勤', '高级感', '显白', '甜美', '甜酷', '可爱', '复古', '清冷', '活泼', '仙女', '酷/个性', '婚礼/约会'];
export const SEASONS = ['春', '夏', '秋', '冬'];

// One nail design = one record with one or more photos: images [id…]; image = images[0] (older records only have image).
export function nailFromAi(r, imageIds) {
  const pick = (v, list) => (list.includes(v) ? v : '');
  const images = [].concat(imageIds || []).filter(Boolean);
  return {
    id: uid(), image: images[0] || '', images,
    title: r.title || '',
    color: NAIL_COLORS[r.color_family] ? r.color_family : '',
    colors: (r.colors || []).filter((c) => c && /^#[0-9a-f]{6}$/i.test(c.hex)).slice(0, 4),
    styles: (r.styles || []).filter((s) => NAIL_STYLES.includes(s)),
    shape: pick(r.shape, NAIL_SHAPES),
    length: pick(r.length, NAIL_LENGTHS),
    vibes: (r.vibes || []).filter((s) => NAIL_VIBES.includes(s)),
    seasons: (r.seasons || []).filter((s) => SEASONS.includes(s)),
    note: r.note || '', fav: false, done: false, sources: [],
    created: Date.now(), updated: Date.now(), ai: true,
  };
}

export const nailImages = (n) => (n.images && n.images.length ? n.images : n.image ? [n.image] : []);

const titleKey = (t) => String(t || '').replace(/[\s·・,，。.!！~～|｜/\\-]+/g, '').toLowerCase();

// Photos of one upload → designs. items: [{ batch, r }] in upload order (r = the AI's answer for that photo, or null).
// Same design number in the same AI batch → one design; designs with the same title are one design too
// (a batch boundary can split them). Returns arrays of item indexes, in upload order.
export function groupNails(items) {
  const groups = [];
  const byKey = new Map();
  items.forEach((it, i) => {
    const r = it && it.r;
    const keys = [];
    if (r && Number.isInteger(r.design) && r.design >= 0) keys.push(`d:${it.batch}:${r.design}`);
    if (r && titleKey(r.title)) keys.push(`t:${titleKey(r.title)}`);
    const g = keys.map((k) => byKey.get(k)).find(Boolean);
    const group = g || [];
    if (!g) groups.push(group);
    group.push(i);
    for (const k of keys) if (!byKey.has(k)) byKey.set(k, group);
  });
  return groups;
}

// Older versions saved every photo of an upload as its own design, so one design showed up twice with the
// same name. Records with the same title, from the same source, saved within 10 minutes of each other are
// one design: returns [{ keep, merged: [records folded into keep] }] for the groups that need merging.
export function sameNailGroups(nails) {
  const sorted = [...nails].sort((a, b) => (a.created || 0) - (b.created || 0));
  const out = [];
  const used = new Set();
  for (const a of sorted) {
    if (used.has(a.id) || !titleKey(a.title)) continue;
    const src = ((a.sources || [])[0] || {}).url || '';
    const merged = sorted.filter((b) => b !== a && !used.has(b.id) && titleKey(b.title) === titleKey(a.title)
      && (((b.sources || [])[0] || {}).url || '') === src && Math.abs((b.created || 0) - (a.created || 0)) < 10 * 60 * 1000);
    if (!merged.length) continue;
    used.add(a.id);
    merged.forEach((b) => used.add(b.id));
    out.push({ keep: a, merged });
  }
  return out;
}

// Folds the photos and flags of `others` into `keep` (returns a new record).
export function mergeNails(keep, others) {
  const images = [...nailImages(keep)];
  for (const o of others) for (const id of nailImages(o)) if (!images.includes(id)) images.push(id);
  const list = (k) => [...new Set([keep, ...others].flatMap((n) => n[k] || []))];
  return {
    ...keep, images, image: images[0] || '', fav: [keep, ...others].some((n) => n.fav), done: [keep, ...others].some((n) => n.done),
    styles: keep.styles && keep.styles.length ? keep.styles : list('styles'), vibes: keep.vibes && keep.vibes.length ? keep.vibes : list('vibes'),
    seasons: keep.seasons && keep.seasons.length ? keep.seasons : list('seasons'),
    sources: [...new Map([keep, ...others].flatMap((n) => n.sources || []).map((s) => [s.url || JSON.stringify(s), s])).values()],
    note: [...new Set([keep, ...others].map((n) => String(n.note || '').trim()).filter(Boolean))].join('\n'),
    updated: Date.now(),
  };
}

// ---------- AI edit prompts ----------

export function parseSrt(text) {
  return String(text || '').replace(/\r/g, '').split(/\n\n+/).map((block) => {
    const lines = block.split('\n').filter(Boolean);
    const t = lines.find((l) => /-->/.test(l));
    if (!t) return null;
    const m = t.match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    const sec = m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : 0;
    const words = lines.slice(lines.indexOf(t) + 1).join(' ').trim();
    return words ? { t: sec, text: words } : null;
  }).filter(Boolean);
}

export const srtPlain = (text) => parseSrt(text).map((x) => `[${Math.floor(x.t / 60)}:${pad(x.t % 60)}] ${x.text}`).join('\n');

// Times to sample from a video: n frames spread over the clip, skipping the very first/last fraction of a second.
export function frameTimes(duration, n) {
  // Some Android screen recordings (webm) report an endless length until played through: treat it as unknown.
  if (!(duration > 0) || !Number.isFinite(duration)) return [0];
  const count = Math.max(1, Math.min(n, Math.ceil(duration / 0.6)));
  const start = Math.min(0.15, duration / 10);
  const end = Math.max(start, duration - Math.min(0.25, duration / 10));
  if (count === 1) return [Math.min(duration / 2, end)];
  return Array.from({ length: count }, (_, i) => +(start + ((end - start) * i) / (count - 1)).toFixed(2));
}

// AI boxes are 0–1000 on each axis; turn into a fraction box, or null for "the whole picture".
export function normBox(b) {
  if (!b) return null;
  let [x0, y0, x1, y1] = [b.x0, b.y0, b.x1, b.y1].map((v) => Math.max(0, Math.min(1000, Number(v) || 0)));
  if (x1 < x0) [x0, x1] = [x1, x0];
  if (y1 < y0) [y0, y1] = [y1, y0];
  if (x1 - x0 < 40 || y1 - y0 < 40) return null;
  if (x0 <= 15 && y0 <= 15 && x1 >= 985 && y1 >= 985) return null;
  return { x: x0 / 1000, y: y0 / 1000, w: (x1 - x0) / 1000, h: (y1 - y0) / 1000 };
}

export const EDIT_TOOLS = ['ChatGPT', 'Gemini', '即梦', '豆包', '醒图', '美图秀秀', 'Midjourney', 'Lightroom', 'Photoshop', 'Meitu', 'Picsart', 'Snapseed', 'Canva', '可灵', '其他'];

export function normalizeTool(t) {
  const s = String(t || '').trim();
  if (!s) return '';
  const hit = EDIT_TOOLS.find((x) => x.toLowerCase() === s.toLowerCase() || s.toLowerCase().includes(x.toLowerCase()));
  if (hit) return hit;
  if (/gpt|openai|4o/i.test(s)) return 'ChatGPT';
  if (/nano.?banana|gemini/i.test(s)) return 'Gemini';
  if (/dreamina|jimeng/i.test(s)) return '即梦';
  if (/doubao/i.test(s)) return '豆包';
  if (/xingtu|hypic/i.test(s)) return '醒图';
  return s.slice(0, 16);
}

// ---------- backup files ----------
// A backup is a file, and a file can come from someone else. Before anything is stored, keep only what this app
// itself writes: ids are short strings, coordinates are numbers, pictures are data: URLs (never web addresses,
// which the phone would go and fetch), source links are http(s). Anything else is skipped and counted.

export const BACKUP_STORES = ['food', 'nails', 'edits', 'places'];
export const BACKUP_MAX_BYTES = 500 * 1024 * 1024;
// Export splits into files of at most this size (well under the import limit), so a phone can read each one back:
// importing holds a whole file in memory at once. A part only goes over this if a single picture is bigger.
export const BACKUP_PART_BYTES = 100 * 1024 * 1024;

// '种草本备份-2026-12-02.json', or with parts: '种草本备份-2026-12-02-第1份共3份.json'. date is a local 'YYYY-MM-DD'.
export function backupName(date, part, parts) {
  return parts > 1 ? `种草本备份-${date}-第${part}份共${parts}份.json` : `种草本备份-${date}.json`;
}

// Part numbers of a split backup not imported yet (got: part numbers imported so far).
export function missingParts(parts, got) {
  const have = new Set(got || []);
  const out = [];
  for (let i = 1; i <= parts; i++) if (!have.has(i)) out.push(i);
  return out;
}
// Import can pick many files at once; each is read whole, one after another. More than this is almost surely a mistake
// (a real split backup of ~100 MB parts would need thousands of photos), and the rest can come in another go.
export const BACKUP_MAX_FILES = 60;

// What the app remembers about the newest split backup being brought in: { at, parts, got: [part numbers] }.
// Called after each file is stored, so a failure halfway still leaves the right list. A part of an older backup
// than the one remembered leaves the record alone. f: { at, part, parts } from cleanBackup.
export function rememberPart(saved, f) {
  if (!f || !(f.parts > 1) || !f.at) return saved || null;
  const same = saved && saved.at === f.at && Array.isArray(saved.got);
  if (!same && saved && saved.at > f.at) return saved;
  const got = [...new Set([...(same ? saved.got : []), f.part])].sort((a, b) => a - b);
  return { at: f.at, parts: f.parts, got };
}

// For one import: which split backups in it are still missing parts. batch: Map at -> { parts, got } of the files
// picked this time; saved: rememberPart's record after them (it may hold parts from earlier imports).
// Returns [{ at, missing: [part numbers] }], newest backup first; empty when nothing is missing.
export function splitReport(batch, saved) {
  const out = [];
  for (const [at, e] of batch) {
    const got = saved && saved.at === at ? saved.got : e.got;
    const missing = missingParts(e.parts, got);
    if (missing.length) out.push({ at, missing });
  }
  return out.sort((a, b) => b.at - a.at);
}

const partNo = (x, max) => (Number.isInteger(x) && x >= 1 && x <= max ? x : 0);
const isId = (x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x); // what uid() makes; ids go into the page as-is
const isObj = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
const numOrNull = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const IMAGE_DATA = /^data:(image\/[\w.+-]+|application\/octet-stream)?;base64,/i;

// The link itself if it is an http(s) web address, otherwise ''.
export function webUrl(u) {
  const s = String(u || '').trim();
  try { return /^https?:$/.test(new URL(s).protocol) ? s : ''; } catch (e) { return ''; }
}

function cleanRecord(store, r) {
  const x = { ...r };
  if (store === 'places' || 'lat' in x || 'lng' in x) {
    const c = coords(x);
    if (store === 'places' && !c) return null; // a place is nothing but its spot on the map
    x.lat = c ? c.lat : null;
    x.lng = c ? c.lng : null;
  }
  if ('images' in x) x.images = Array.isArray(x.images) ? x.images.filter(isId) : [];
  for (const k of ['image', 'before', 'after']) if (k in x && x[k] && !isId(x[k])) x[k] = '';
  if ('sources' in x) x.sources = Array.isArray(x.sources) ? x.sources.filter(isObj).map((s) => ({ ...s, url: s.url ? webUrl(s.url) : '' })) : [];
  if (store === 'food') {
    delete x.routes; // saved road times: worked out again when the place is opened
    // The edit form puts min/max into the page as they are: only numbers (or digits written as text) get through.
    const p = isObj(x.price) ? x.price : {};
    const n = (v) => (typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? Number(v) : numOrNull(v));
    const s = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
    x.price = { ...p, currency: s(p.currency), min: n(p.min), max: n(p.max), per: s(p.per), text: s(p.text) };
  }
  if (store === 'nails') {
    if (x.color && !Object.prototype.hasOwnProperty.call(NAIL_COLORS, x.color)) x.color = '';
    if ('colors' in x) x.colors = Array.isArray(x.colors) ? x.colors.filter((c) => isObj(c) && /^#[0-9a-f]{6}$/i.test(c.hex)) : [];
  }
  return x;
}

// Returns { food, nails, edits, places, images, skipped, at, part, parts }; throws if it isn't a 种草本 backup at all.
// part/parts: which file of a split backup this is (1 of 1 for older single-file backups).
export function cleanBackup(data) {
  if (!isObj(data) || data.app !== 'zhongcao') throw new Error('这不是种草本的备份文件');
  let skipped = 0;
  const parts = partNo(data.parts, 999) || 1;
  const out = { images: [], at: numOrNull(data.at), parts, part: partNo(data.part, parts) };
  // Without the backup's time parts can't be matched up, and a part number that doesn't fit can't be trusted:
  // either way treat the file as a whole backup on its own, so it can't fake which parts are in.
  if (parts > 1 && (!out.at || !out.part)) out.parts = 1;
  if (out.parts === 1) out.part = 1;
  for (const im of Array.isArray(data.images) ? data.images : []) {
    if (!isObj(im) || !isId(im.id) || typeof im.full !== 'string' || !IMAGE_DATA.test(im.full)) { skipped++; continue; }
    out.images.push({ id: im.id, w: numOrNull(im.w), h: numOrNull(im.h), at: numOrNull(im.at), full: im.full, thumb: typeof im.thumb === 'string' && IMAGE_DATA.test(im.thumb) ? im.thumb : '' });
  }
  for (const s of BACKUP_STORES) {
    out[s] = [];
    for (const r of Array.isArray(data[s]) ? data[s] : []) {
      const c = isObj(r) && isId(r.id) ? cleanRecord(s, r) : null;
      if (c) out[s].push(c); else skipped++;
    }
  }
  out.skipped = skipped;
  return out;
}

// ---------- misc ----------

export function fmtBytes(n) {
  if (!(n > 0)) return '0 MB';
  return n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`;
}

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
