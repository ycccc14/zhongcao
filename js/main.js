// App shell: tabs, settings, backup, startup.
import * as db from './db.js';
import * as ai from './ai.js';
import * as places from './places.js';
import * as food from './food.js';
import * as nails from './nails.js';
import * as edits from './edits.js';
import { CFG } from './config.js';
import { fmtBytes, firstUrl, linkKind, cleanBackup, isoDate, backupName, rememberPart, splitReport, BACKUP_STORES, BACKUP_MAX_BYTES, BACKUP_MAX_FILES, BACKUP_PART_BYTES } from './logic.js';
import { $, $$, esc, toast, busy, confirmBox, openSheet, layerCount } from './ui.js';

const VERSION = 'eb5d43db61';
const TABS = { food, nails, edits };
const mounted = new Set();
let current = '';

async function show(tab) {
  current = tab;
  $$('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.view').forEach((v) => { v.hidden = v.id !== `view-${tab}`; });
  db.setKv('tab', tab);
  const node = $(`#view-${tab}`);
  node.classList.remove('enter');
  void node.offsetWidth; // restart the rise-in animation
  node.classList.add('enter');
  clearTimeout(node.enterTimer);
  node.enterTimer = setTimeout(() => node.classList.remove('enter'), 800);
  if (!mounted.has(tab)) {
    mounted.add(tab);
    if (tab === 'settings') await settings(node);
    else await TABS[tab].mount(node);
  } else if (tab === 'food') {
    await food.refresh();
  } else if (tab === 'settings') {
    await settings(node);
  }
}

// ---------- settings ----------

async function aiSettings() {
  const legacy = await db.getKv('aiKey', ''); // version 1 stored only a Claude key
  return {
    provider: await db.getKv('aiProvider', legacy ? 'claude' : ai.DEFAULT_PROVIDER),
    keys: { gemini: await db.getKv('geminiKey', ''), claude: await db.getKv('claudeKey', legacy) },
    models: { gemini: ai.modelSetting('gemini', await db.getKv('geminiModel', ai.defaultModel('gemini'))), claude: await db.getKv('claudeModel', await db.getKv('aiModel', ai.defaultModel('claude'))) },
  };
}

async function settings(node) {
  const cfg = await aiSettings();
  const ps = await places.list();
  let est = null;
  try { est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch (e) { est = null; }
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted().catch(() => false) : false;
  const last = await db.getKv('lastBackup', 0);
  const P = ai.PROVIDERS;
  const pick = cfg.provider;
  node.innerHTML = `<header class="tab-head"><h1>设置</h1></header>
    <section class="box"><h3>🤖 AI 识别</h3>
      <div class="seg wide prov">${Object.entries(P).map(([id, p]) => `<button data-prov="${id}" class="${id === pick ? 'on' : ''}">${esc(p.label)}</button>`).join('')}</div>
      ${Object.entries(P).map(([id, p]) => `<div class="prov-box" data-box="${id}" ${id === pick ? '' : 'hidden'}>
        <p class="hint">${id === 'gemini'
          ? `免费：用 Google 账号登录 <a href="${p.keyUrl}" target="_blank" rel="noopener">aistudio.google.com/apikey</a>，点「Create API key」，复制贴到这里。不用绑卡。<br>⚠️ 免费版发给 Google 的截图和文字可能会被 Google 用来改进产品，别用它识别私密内容。`
          : `付费：到 <a href="${p.keyUrl}" target="_blank" rel="noopener">console.anthropic.com</a> 充值后创建 key。不会被拿去训练，自己上传的视频只看画面不听声音。`}</p>
        <label class="field"><span>${id === 'gemini' ? 'Gemini' : 'Claude'} API key</span><input type="password" name="key-${id}" value="${esc(cfg.keys[id])}" placeholder="${p.keyHint}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <div class="field"><span>识别模型</span>${Object.entries(p.models).map(([mid, m]) => `<label class="radio"><input type="radio" name="model-${id}" value="${mid}" ${mid === cfg.models[id] ? 'checked' : ''}><span><b>${esc(m.label)}</b><small>${esc(m.note)}</small></span></label>`).join('')}</div></div>`).join('')}
      <div class="row gap"><button class="btn ghost" data-a="test">测试</button><button class="btn grow" data-a="save-key">保存</button></div>
      <p class="status-line">${cfg.keys[pick] ? `✅ 正在用 ${esc(P[pick].label)}` : '⚠️ 还没设置，暂时只能手动填写'}</p></section>
    <section class="box"><h3>📍 我的地点</h3><p class="hint">${ps.length ? ps.map((p) => `${places.icon(p)} ${esc(p.name)}`).join('　') : '设置家、学校、公司，餐厅就会显示距离和交通建议'}</p>
      <button class="btn ghost wide" data-a="places">管理地点</button></section>
    <section class="box"><h3>💾 数据</h3>
      <p class="hint">所有记录和图片都只存在这台手机的这个 App 里。换手机或删掉 App 前，记得导出备份。</p>
      <p>已用空间：${est ? fmtBytes(est.usage) : '—'}${persisted ? ' · 已锁定不被清理' : ''}　上次备份：${last ? new Date(last).toLocaleDateString() : '从未'}</p>
      <div class="row gap"><button class="btn ghost grow" data-a="export">导出备份</button><button class="btn ghost grow" data-a="import">导入备份</button></div></section>
    <section class="box"><h3>ℹ️ 关于</h3><p class="hint">种草本 v${esc(VERSION)} · 地图数据 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · 地址搜索 Photon（komoot）/ Nominatim · 路线 OSRM${CFG.helper ? '' : ' · ⚠️ 链接读取服务未设置'}</p>
      <button class="link-btn" data-a="howto">怎么从小红书 / IG 加进来？</button></section>`;
  let shown = pick;
  node.onclick = async (e) => {
    const pv = e.target.closest('[data-prov]');
    if (pv) {
      shown = pv.dataset.prov;
      $$('[data-prov]', node).forEach((b) => b.classList.toggle('on', b === pv));
      $$('.prov-box', node).forEach((b) => { b.hidden = b.dataset.box !== shown; });
      return;
    }
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const k = $(`[name=key-${shown}]`, node).value.trim();
    const m = ($(`[name=model-${shown}]:checked`, node) || {}).value || ai.defaultModel(shown);
    if (a.dataset.a === 'test') {
      if (!k) { toast('请先贴上 API key'); return; }
      const w = busy('测试中…');
      const r = await ai.testKey(shown, k, m);
      w.done();
      toast(r.error || `可以用 ✓（${r.model}）`, r.error ? 6000 : 3500);
    }
    if (a.dataset.a === 'save-key') {
      await db.setKv('aiProvider', shown);
      await db.setKv(`${shown}Key`, k);
      await db.setKv(`${shown}Model`, m);
      ai.configure({ provider: shown, keys: { [shown]: k }, models: { [shown]: m } });
      toast('已保存 ✓');
      settings(node);
    }
    if (a.dataset.a === 'places') places.manage(() => settings(node));
    if (a.dataset.a === 'export') exportBackup(() => settings(node));
    if (a.dataset.a === 'import') importBackup();
    if (a.dataset.a === 'howto') howto();
  };
}

function howto() {
  openSheet('从小红书 / IG 加进来', (box) => {
    box.innerHTML = `<ol class="howto"><li>小红书：把笔记截图（图片、正文、评论里的地址都可以截，多截几张更准）。视频可以录屏。</li>
      <li>回到种草本，点对应页面右上角的「＋」，选截图 / 录屏，再按「开始识别」。</li>
      <li>IG：帖子右上角「⋯」→「复制链接」，贴到「＋」里。私人账号读不到，用截图就好。</li>
      <li>小红书链接读不到内容（小红书要求登录），所以只能用截图。</li></ol>
      <p class="hint">识别完会让你检查一遍再保存。图片会存在手机里，原笔记删了也看得到。</p>`;
  });
}

// ---------- backup ----------

const STORES = BACKUP_STORES;

// A backup with many photos is split into several files (BACKUP_PART_BYTES each), so every file can be read back on a
// phone. The first file carries all the records; the others carry only pictures. Each file is a full backup on its
// own (same format as before, plus "part"/"parts"), so older versions of the app can still import any of them.
async function exportBackup(done) {
  const w = busy('正在打包…');
  try {
    const at = Date.now();
    const limit = CFG.backupPartBytes || BACKUP_PART_BYTES;
    let records = '';
    for (const s of STORES) records += `,${JSON.stringify(s)}:${JSON.stringify(await db.all(s))}`;
    const noRecords = STORES.map((s) => `,${JSON.stringify(s)}:[]`).join('');
    const files = [];
    let cur = null;
    const newFile = () => {
      const recs = files.length ? noRecords : records;
      cur = { recs, body: [], strs: [], bytes: 100 + new Blob([recs]).size, n: 0 };
      files.push(cur);
    };
    // Gather pictures into Blobs every few, so hundreds of photos are not all held as text at once.
    const flush = () => { if (cur.strs.length) { cur.body.push(new Blob(cur.strs)); cur.strs = []; } };
    newFile();
    const ids = await db.keys('images');
    const b64 = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error || new Error('图片读不出来')); r.readAsDataURL(blob); });
    for (let i = 0; i < ids.length; i++) {
      w.set('正在打包图片…', `${i + 1} / ${ids.length}`);
      const im = await db.get('images', ids[i]);
      if (!im || !im.blob) continue; // deleted while packing
      const s = JSON.stringify({ id: im.id, w: im.w, h: im.h, at: im.at, full: await b64(im.blob), thumb: im.thumb ? await b64(im.thumb) : '' }); // plain ASCII: length = bytes
      if (cur.n && cur.bytes + s.length + 1 > limit) { flush(); newFile(); }
      cur.strs.push(cur.n ? `,${s}` : s);
      cur.bytes += s.length + 1;
      cur.n++;
      if (cur.strs.length >= 10) flush();
    }
    flush();
    const total = files.length;
    const date = isoDate(new Date(at)); // local date: a backup made at 7 am in Malaysia is named for today, not yesterday
    const out = files.map((f, k) => {
      const head = `{"app":"zhongcao","v":1,"at":${at}${total > 1 ? `,"part":${k + 1},"parts":${total}` : ''}${f.recs},"images":[`;
      const blob = new Blob([head, ...f.body, ']}'], { type: 'application/json' });
      const name = backupName(date, k + 1, total);
      return { blob, name, file: new File([blob], name, { type: 'application/json' }), saved: false };
    });
    const size = out.reduce((n, f) => n + f.blob.size, 0);
    w.done();
    // Sharing needs a fresh tap (packaging takes too long for the first one), so ask for it: one tap per file.
    openSheet('备份准备好了', (box, sheet) => {
      box.innerHTML = (total === 1
        ? `<p class="confirm-msg">${esc(out[0].name)}<br><small class="muted">${fmtBytes(size)}</small></p>
          <p class="hint">iPhone：点下面按钮后选「存储到文件」，放到 iCloud 云盘最安全。<br>备份里有你所有的地点和照片，别发到群里。</p>`
        : `<p class="confirm-msg">照片比较多，备份分成了 ${total} 个文件<br><small class="muted">一共 ${fmtBytes(size)}</small></p>
          <p class="hint">每个都要保存，放进同一个文件夹（iCloud 云盘最安全）。换手机时在「导入备份」里一次全选导入。<br>备份里有你所有的地点和照片，别发到群里。</p>`)
        + `<div class="bk-files">${out.map((f, k) => `<button class="btn wide${k ? ' ghost' : ''}" data-a="save" data-i="${k}">${total === 1 ? '保存备份文件' : `保存第 ${k + 1} 份（${fmtBytes(f.blob.size)}）`}</button>`).join('')}</div>`;
      box.onclick = async (e) => {
        const btn = e.target.closest('[data-a=save]');
        if (!btn || btn.disabled) return;
        const f = out[+btn.dataset.i];
        try {
          if (navigator.canShare && navigator.canShare({ files: [f.file] })) await navigator.share({ files: [f.file], title: f.name });
          else {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(f.blob); a.download = f.name; a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          }
          f.saved = true;
          const left = out.filter((x) => !x.saved);
          if (left.length) {
            btn.textContent = `✓ 第 ${btn.dataset.i * 1 + 1} 份已保存`;
            btn.disabled = true;
            btn.classList.add('ghost');
            const next = box.querySelector(`[data-i="${out.indexOf(left[0])}"]`);
            next.classList.remove('ghost');
            toast(`还有 ${left.length} 份要保存`, 2500);
            return;
          }
          await db.setKv('lastBackup', Date.now());
          sheet.close();
          toast(total === 1 ? `备份好了（${fmtBytes(size)}）✓` : `备份好了（${total} 个文件，共 ${fmtBytes(size)}）✓`);
          if (done) done();
        } catch (err) { if (err.name !== 'AbortError') toast(`保存失败：${err.message}`, 4000); }
      };
    }, {
      // Closed after saving only some parts: the backup is not complete, and the user may not realise it.
      onClose: () => {
        const left = out.filter((x) => !x.saved).length;
        if (left && left < total) toast(`备份没有完成：还有 ${left} 份没保存。少了这几份，换手机时会缺照片。请重新导出备份。`, 6000);
      },
    });
  } catch (e) {
    w.done();
    toast(`备份失败：${e.message}`, 4000);
  }
}

function importBackup() {
  const input = $('#file-input');
  input.accept = 'application/json,.json';
  input.multiple = true; // a big backup comes as several files; they can be picked together
  input.value = '';
  input.onchange = async () => {
    const files = [...input.files];
    if (!files.length) return;
    const many = files.length > 1;
    // Say what's wrong with the files before asking, not after the user has said yes.
    if (files.length > BACKUP_MAX_FILES) { toast(`一次最多导入 ${BACKUP_MAX_FILES} 个文件，你选了 ${files.length} 个。请分几次导入，App 会记住已经导过哪几份。`, 6000); return; }
    const big = files.find((f) => f.size > BACKUP_MAX_BYTES);
    if (big) { toast(`${many ? `「${big.name}」` : '这个文件'}有 ${fmtBytes(big.size)}，太大了，手机读不动。种草本的备份一般不会超过 ${fmtBytes(BACKUP_MAX_BYTES)}。`, 6000); return; }
    const total = files.reduce((n, f) => n + f.size, 0);
    if (!await confirmBox(`${many ? `导入这 ${files.length} 个备份文件（共 ${fmtBytes(total)}）？` : ''}导入会把备份里的记录加进来（同一条会被备份覆盖），继续？`, '导入')) return;
    const w = busy('正在读取备份…');
    let imported = 0;
    let skipped = 0;
    const split = new Map(); // backup time -> { parts, got: [part numbers] }, for split backups picked this time
    const times = new Set(); // backup times of all files picked, to notice files from different backups
    // Which parts of a split backup are in: the files may come over several imports. Saved after every file, so a
    // file that fails halfway through a batch doesn't lose track of the ones before it.
    let saved = await db.getKv('importParts', null);
    const report = () => {
      const left = splitReport(split, saved);
      if (!left.length) return '';
      const when = (at) => new Date(at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      if (left.length === 1 && times.size === 1) return `这份备份还差第 ${left[0].missing.join('、')} 份文件，缺的照片要等它导入后才会显示`;
      return `你选的文件来自 ${times.size} 次不同的备份：${left.map((x) => `${when(x.at)} 那份还差第 ${x.missing.join('、')} 份`).join('；')}`;
    };
    try {
      for (let k = 0; k < files.length; k++) {
        const f = files[k];
        const tag = many ? `（第 ${k + 1} / ${files.length} 个文件）` : '';
        w.set(`正在读取备份…${tag}`, '');
        let raw;
        try { raw = JSON.parse(await f.text()); } catch (e) { throw new Error(`${many ? `「${f.name}」` : '文件'}读不出来，可能不是种草本的备份，或者文件不完整`); }
        const data = cleanBackup(raw); // only what the app itself writes; pictures must be inside the file
        raw = null;
        // data: URLs only (checked above), so this never goes out to the internet.
        const toBlob = async (u) => (u ? (await fetch(u)).blob() : null);
        for (let i = 0; i < data.images.length; i++) {
          w.set(`正在导入图片…${tag}`, `${i + 1} / ${data.images.length}`);
          const im = data.images[i];
          data.images[i] = null; // let the phone free each picture's text once it is stored
          await db.put('images', { id: im.id, w: im.w, h: im.h, at: im.at, blob: await toBlob(im.full), thumb: await toBlob(im.thumb) });
        }
        for (const s of STORES) if (data[s].length) await db.putMany(s, data[s]);
        imported++;
        skipped += data.skipped;
        if (data.at) times.add(data.at);
        if (data.parts > 1) {
          const e = split.get(data.at) || { parts: data.parts, got: [] };
          e.got.push(data.part);
          split.set(data.at, e);
          const next = rememberPart(saved, data);
          if (next !== saved) { saved = next; await db.setKv('importParts', saved); }
        }
      }
      w.done();
      const note = skipped ? `（有 ${skipped} 条内容格式不对，已跳过）` : '';
      const left = report();
      if (left) toast(`已导入 ✓${note} ${left}`, 7000);
      else toast(`导入完成 ✓${note}`, skipped ? 3500 : 2000);
      setTimeout(() => location.reload(), left ? 6500 : skipped ? 2500 : 800);
    } catch (e) {
      w.done();
      const left = imported ? report() : '';
      toast(`导入失败：${e.message}${imported ? `（前 ${imported} 个文件已导入${left ? `。${left}` : ''}）` : ''}`, left ? 8000 : 5000);
      if (imported) setTimeout(() => location.reload(), left ? 7500 : 4500);
    }
  };
  input.click();
}

// ---------- startup ----------

// If the phone's storage can't be opened, say so on the page with a way to try again, instead of a blank screen.
async function start() {
  try {
    await db.keys('kv');
  } catch (e) {
    $('#view-food').hidden = false;
    $('#view-food').innerHTML = `<div class="empty-state" role="alert"><div class="big">😵</div><p>${esc(e.message)}</p>
      <p class="hint">打不开不会删掉你已存的记录，通常重开一次就好。</p><button class="btn" data-a="retry">再试一次</button></div>`;
    $('#view-food [data-a=retry]').onclick = () => location.reload();
    document.body.classList.add('ready');
    return;
  }
  ai.configure(await aiSettings());
  $('.tabs').onclick = (e) => { const b = e.target.closest('.tab'); if (b && b.dataset.tab !== current) show(b.dataset.tab); };
  // Android share target / links like ?share=<text>&to=food
  const params = new URLSearchParams(location.search);
  const shared = params.get('share') || params.get('text') || params.get('url') || '';
  const want = params.get('to');
  await show(want && (TABS[want] || want === 'settings') ? want : await db.getKv('tab', 'food'));
  if (shared && firstUrl(shared)) {
    history.replaceState(null, '', location.pathname);
    const kind = linkKind(firstUrl(shared));
    const target = want && TABS[want] ? want : 'food';
    if (kind) TABS[target].startAdd(shared);
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  watchUpdates();
  document.body.classList.add('ready');
  try { if (sessionStorage.getItem('zc-updated')) { sessionStorage.removeItem('zc-updated'); toast('已更新到最新版本 ✓', 3000); } } catch (e) { /* private mode */ }
}

// ---------- updates ----------
// Each time the app opens or comes back to the front it asks for the newest version. The new version installs in the
// background and then the app reloads into it, unless something is open (a form, a sheet), in which case it waits.
function watchUpdates() {
  if (!('serviceWorker' in navigator) || CFG.isDev || location.protocol !== 'https:') return;
  const hadController = !!navigator.serviceWorker.controller;
  let pending = false;
  let reloading = false;
  const reload = () => {
    if (reloading) return;
    if (layerCount() || document.querySelector('.busy')) { pending = true; return; }
    reloading = true;
    try { sessionStorage.setItem('zc-updated', '1'); } catch (e) { /* private mode */ }
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) reload(); });
  window.addEventListener('popstate', () => { if (pending) setTimeout(reload, 300); }); // a page/sheet was closed
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (pending) reload(); else reg.update().catch(() => {});
    });
  }).catch(() => {});
}

// iPhone ignores user-scalable=no; block its pinch-zoom gestures on the page (Leaflet and the photo viewer use pointer events).
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
window.addEventListener('error', (e) => { if (e.message && !/ResizeObserver/.test(e.message)) toast(`出错了：${e.message}`, 4000); });
window.addEventListener('unhandledrejection', (e) => { const m = e.reason && e.reason.message; if (m) toast(`出错了：${m}`, 4000); });
start();
