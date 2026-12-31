/* ZT-Client 企业级改版 v5 */
(() => {
  if (window.__cg) return 'already';

  const BAR = 52;
  const FONT = '-apple-system, "system-ui", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';
  const ZH = {Host:'主机', Process:'进程', DL:'下载量', UL:'上传量', 'DL Speed':'下载速度', 'UL Speed':'上传速度',
    Chains:'链路', Rule:'规则', Time:'持续时间', Source:'来源 IP', 'Destination IP':'目标 IP', Type:'类型'};
  const ICON_OUT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>';
  const state = { zoom: 1, eff: 1 };
  const idxOf = (names, name, d) => { const i = names.indexOf(name); return i >= 0 ? i : d; };

  /* ---------- 顶栏 ---------- */
  function ensureTopBar() {
    if (document.querySelector('.zt-top')) return;
    const top = document.createElement('div');
    top.className = 'zt-top';
    top.innerHTML = '<span class="zt-brand">ZT-Client</span>' +
      '<button class="zt-auth zt-logout" type="button">' + ICON_OUT + 'Logout</button>';
    top.querySelector('.zt-logout').addEventListener('click', confirmLogout);
    document.body.appendChild(top);
  }

  /* ---------- 弹窗 ---------- */
  function openDialog(title, bodyHtml, footHtml) {
    closeDialog();
    const mask = document.createElement('div');
    mask.className = 'cg-mask';
    mask.innerHTML =
      '<div class="cg-dialog" role="dialog" aria-modal="true">' +
        '<div class="cg-dialog-h"><b></b><button class="cg-x" type="button">关闭</button></div>' +
        '<div class="cg-dialog-b"></div>' +
        (footHtml ? '<div class="cg-dialog-f"></div>' : '') +
      '</div>';
    mask.querySelector('b').textContent = title;
    mask.querySelector('.cg-dialog-b').innerHTML = bodyHtml;
    if (footHtml) mask.querySelector('.cg-dialog-f').innerHTML = footHtml;
    mask.addEventListener('click', e => {
      if (e.target === mask || e.target.classList.contains('cg-x')) closeDialog();
    });
    document.body.appendChild(mask);
  }
  function closeDialog() { const m = document.querySelector('.cg-mask'); if (m) m.remove(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); });

  function showDetail(card) {
    const names = card.__names || [], row = card.__row || [];
    let html = '<table class="cg-tbl">';
    names.forEach((n, i) => { html += '<tr><td>' + (ZH[n] || n) + '</td><td>' + (row[i] || '-') + '</td></tr>'; });
    html += '</table>';
    openDialog(row[idxOf(names, 'Host', 0)] || '连接详情', html);
  }

  /* ---------- 注销（等同配置页「注销登录」） ---------- */
  function getDispatch() {
    for (const el of document.querySelectorAll('*')) {
      const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      if (!fk) continue;
      let n = el[fk], i = 0;
      while (n && i < 30) {
        const p = n.memoizedProps;
        if (p && typeof p.dispatch === 'function' && p.apiConfig !== undefined) return p.dispatch;
        n = n.return; i++;
      }
    }
    return null;
  }
  function doLogout() {
    const d = getDispatch();
    if (d) { d(t => t('openModal:apiConfig', s => { s.modals.apiConfig = true; })); return true; }
    return false;
  }
  function confirmLogout() {
    openDialog('注销登录', '<div class="cg-tip">确认注销当前面板登录状态？将返回后端配置界面。</div>',
      '<button class="cg-btn cg-ghost" type="button" data-a="cancel">取消</button>' +
      '<button class="cg-btn" type="button" data-a="ok">确认注销</button>');
    document.querySelector('.cg-dialog-f').addEventListener('click', e => {
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'cancel') closeDialog();
      if (a === 'ok') { closeDialog(); doLogout(); }
    });
  }
  function syncLogoutState() {
    document.body.classList.toggle('zt-out', !!document.querySelector('[class*="_overlay_b98hm_22"]'));
  }

  /* ---------- 后端 API 配置页（注销态） ---------- */
  function styleApiConfig() {
    const root = document.querySelector('[class*="_root_zwtea"]');
    if (!root) return;
    if (!root.querySelector('.zt-cfg-h')) {
      const s = document.createElement('div');
      s.className = 'zt-cfg-s';
      s.textContent = '填写后端 API 地址与密钥后加入，或选择已保存的后端。';
      const h = document.createElement('div');
      h.className = 'zt-cfg-h';
      h.textContent = 'ZT-Client';
      root.insertBefore(s, root.firstChild);
      root.insertBefore(h, root.firstChild);
    }
    const ul = root.querySelector('[class*="_ul_1ore2"]');
    if (ul && !root.querySelector('.zt-cfg-l')) {
      const l = document.createElement('div');
      l.className = 'zt-cfg-l';
      l.textContent = '已保存的后端';
      ul.parentNode.insertBefore(l, ul);
    }
    const F = {
      baseURL: ['API 接口地址（主机:端口）', 'http://127.0.0.1:9090'],
      secret: ['认证密钥（可选）', '密钥 / Bearer Token'],
      metaLabel: ['标签（可选）', '例如：本地节点']
    };
    Object.keys(F).forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.getAttribute('placeholder') !== F[id][1]) el.setAttribute('placeholder', F[id][1]);
      const lb = el.parentElement.querySelector('label');
      if (lb && lb.textContent !== F[id][0]) lb.textContent = F[id][0];
    });
  }

  /* ---------- 概览：企业级流量图 ---------- */
  const UNITS = ['B','KB','MB','GB','TB','PB'];
  function fmt(v) {
    if (v < 1000) return Math.round(v) + ' B';
    const t = Math.min(Math.floor(Math.log10(v) / 3), UNITS.length - 1);
    return Number((v / Math.pow(1000, t)).toPrecision(3)) + ' ' + UNITS[t];
  }
  function loadChartLib() {
    if (window.__ztLibLoading || window.__ztChartLib) return;
    const url = performance.getEntriesByType('resource').map(r => r.name).find(n => /chart-lib[^/]*\.js/.test(n));
    if (!url) return;
    window.__ztLibLoading = true;
    import(url).then(m => { window.__ztChartLib = m.Chart; schedule(); }).catch(() => { window.__ztLibLoading = false; });
  }
  function ensureChartPanel() {
    const wrap = document.querySelector('[class*="_chart_jynjv"]');
    if (!wrap || wrap.querySelector('.zt-panel-h')) return;
    const h = document.createElement('div');
    h.className = 'zt-panel-h';
    h.innerHTML = '<b>流量趋势</b><span>实时采样 · 单位 B/s</span>';
    wrap.insertBefore(h, wrap.firstChild);
  }
  function styleChart() {
    const cv = document.getElementById('trafficChart');
    if (!cv) return;
    if (!window.__ztChartLib) { loadChartLib(); return; }
    const ch = window.__ztChartLib.getChart(cv);
    if (!ch) return;
    const want = cv.parentElement.clientHeight;
    if (want && Math.abs(ch.height - want) > 2) ch.resize();
    if (ch.__zt) return;
    ch.__zt = true;
    const area = (from, to) => ctx => {
      const c = ctx.chart, a = c.chartArea;
      if (!a) return to;
      const g = c.ctx.createLinearGradient(0, a.top, 0, a.bottom);
      g.addColorStop(0, from); g.addColorStop(1, to);
      return g;
    };
    const P = [
      { line:'#49afd9', from:'rgba(73,175,217,.22)', to:'rgba(73,175,217,.01)', w:1.5 },
      { line:'#0072a3', from:'rgba(0,114,163,.30)',  to:'rgba(0,114,163,.01)',  w:2 }
    ];
    ch.data.datasets.forEach((d, i) => {
      const p = P[i] || P[1];
      d.borderColor = p.line;
      d.backgroundColor = area(p.from, p.to);
      d.borderWidth = p.w;
      d.fill = true;
      d.tension = 0.25;
      d.borderCapStyle = 'round';
      d.borderJoinStyle = 'round';
      d.pointRadius = 0;
      d.pointHoverRadius = 3;
      d.pointHoverBackgroundColor = '#fff';
      d.pointHoverBorderColor = p.line;
      d.pointHoverBorderWidth = 2;
      d.pointHitRadius = 12;
    });
    const o = ch.options;
    o.maintainAspectRatio = false;
    o.animation = false;
    o.font = { family: FONT, size: 12 };
    o.layout = { padding: { top: 6, right: 4, bottom: 0, left: 0 } };
    o.interaction = { mode: 'index', intersect: false };
    o.scales.x.display = false;
    o.scales.x.grid.display = false;
    o.scales.x.border = { display: false };
    const y = o.scales.y;
    y.beginAtZero = true;
    y.grid.color = '#e6ebf0';
    y.grid.lineWidth = 1;
    y.grid.drawTicks = false;
    y.grid.drawBorder = false;
    y.border = { display: true, color: '#cfd8df' };
    y.ticks.color = '#7a8894';
    y.ticks.font = { family: FONT, size: 11 };
    y.ticks.padding = 8;
    y.ticks.maxTicksLimit = 6;
    y.ticks.callback = v => fmt(v);
    o.plugins.legend = {
      display: true, position: 'top', align: 'end',
      labels: { color:'#5d6b78', boxWidth:10, boxHeight:10, padding:14, usePointStyle:false, font:{ family:FONT, size:12 } }
    };
    o.plugins.tooltip = {
      enabled: true, backgroundColor:'#1b2a32', titleColor:'#fff', bodyColor:'#c3cdd3',
      borderColor:'rgba(255,255,255,.14)', borderWidth:1, cornerRadius:3, padding:10,
      titleFont:{ family:FONT, size:12, weight:'600' }, bodyFont:{ family:FONT, size:12 },
      displayColors:true, boxWidth:8, boxHeight:8, boxPadding:4, caretSize:5,
      callbacks: {
        title: items => {
          const it = items[0]; if (!it) return '';
          const ago = it.chart.data.labels.length - 1 - it.dataIndex;
          return ago <= 0 ? '当前' : ago + ' 秒前';
        },
        label: c => ' ' + c.dataset.label + '  ' + fmt(c.parsed.y) + '/s'
      }
    };
    ch.update('none');
    ch.resize();
  }

  /* ---------- 搜索框占位符 ---------- */
  function ensurePlaceholders() {
    const set = (sel, txt) => document.querySelectorAll(sel).forEach(i => { if (i.placeholder !== txt) i.placeholder = txt; });
    set('[class*="_topBar_jgy4z"] input', '搜索节点名称');
    set('[class*="_header_1j1w3"] input', '搜索规则');
    set('[class*="_RuleSearch_1oz2t"] input', '搜索日志内容');
    set('.react-tabs input', '搜索连接');
  }

  /* ---------- 日志：修正虚拟列表高度（扣除底部导航） ---------- */
  function fixVH() {
    const h = location.hash;
    if (h.indexOf('#/logs') !== 0) return;
    document.querySelectorAll('[class*="_content_"] div[style*="padding-bottom"]').forEach(p => {
      const pad = (parseFloat(getComputedStyle(p).paddingBottom) || 0) + bottomPad(p) + 2;
      p.querySelectorAll('[style*="overflow: auto"][style*="height"],[class*="_logPlaceholder_"]').forEach(el => {
        const cur = parseFloat(el.style.height);
        if (!cur) return;
        const want = Math.max(120, window.innerHeight - BAR - el.getBoundingClientRect().top - pad);
        if (Math.abs(cur - want) > 1) el.style.height = want + 'px';
      });
    });
  }

  /* ---------- 连接页表格 -> 卡片网格 ---------- */
  function readTable(tr) {
    const kids = [...tr.children];
    const ths = kids.filter(c => c.className.indexOf('_th_') >= 0);
    const tds = kids.filter(c => c.className.indexOf('_td_') >= 0);
    const n = ths.length || 12;
    const names = ths.map(t => t.textContent.trim());
    const rows = [];
    for (let i = 0; i + n <= tds.length; i += n) rows.push(tds.slice(i, i + n).map(c => c.textContent.trim()));
    return { names, rows };
  }
  function makeCard() {
    const el = document.createElement('div');
    el.className = 'cg-card';
    el.innerHTML =
      '<div class="cg-head"><span class="cg-host"></span><span class="cg-time"></span></div>' +
      '<div class="cg-sub"><span class="cg-badge cg-type"></span><span class="cg-proc"></span><span class="cg-chain"></span></div>' +
      '<div class="cg-metrics">' +
        '<div class="cg-metric"><label>↓ 下载</label><b class="cg-dl"></b></div>' +
        '<div class="cg-metric"><label>↑ 上传</label><b class="cg-ul"></b></div>' +
        '<div class="cg-metric"><label>↓ 速度</label><b class="cg-dls"></b></div>' +
        '<div class="cg-metric"><label>↑ 速度</label><b class="cg-uls"></b></div>' +
      '</div>' +
      '<div class="cg-foot"><span class="cg-rule"></span><span class="cg-src"></span></div>';
    el.addEventListener('click', () => showDetail(el));
    return el;
  }
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
  function fillCard(card, r, I) {
    const q = s => card.querySelector(s);
    setText(q('.cg-host'), r[I.host] || '-');
    setText(q('.cg-time'), r[I.time] || '');
    const type = r[I.type] || '', badge = q('.cg-type');
    badge.style.display = type ? '' : 'none';
    setText(badge, type);
    const proc = r[I.process] || '', pe = q('.cg-proc');
    pe.style.display = proc ? '' : 'none';
    setText(pe, proc ? '进程 ' + proc : '');
    setText(q('.cg-chain'), r[I.chains] ? '链路 ' + r[I.chains] : '');
    setText(q('.cg-dl'), r[I.dl] || '-');
    setText(q('.cg-ul'), r[I.ul] || '-');
    setText(q('.cg-dls'), r[I.dls] || '-');
    setText(q('.cg-uls'), r[I.uls] || '-');
    const rule = '<i>规则</i>' + (r[I.rule] || '-');
    if (q('.cg-rule').innerHTML !== rule) q('.cg-rule').innerHTML = rule;
    const src = '<i>来源 IP</i>' + (r[I.source] || '-') + ' → ' + (r[I.dest] || '-');
    if (q('.cg-src').innerHTML !== src) q('.cg-src').innerHTML = src;
  }
  function bottomPad(wrap) {
    let pad = 0, el = wrap.parentElement;
    const content = document.querySelector('[class*="_content_"]');
    while (el && el !== content) { pad += parseFloat(getComputedStyle(el).paddingBottom) || 0; el = el.parentElement; }
    return pad;
  }
  function fit(wrap, grid) {
    const avail = Math.max(140, Math.floor(window.innerHeight - BAR - wrap.getBoundingClientRect().top - bottomPad(wrap) - 8));
    const s = state.zoom;
    grid.style.width = (wrap.clientWidth / s) + 'px';
    grid.style.transform = 'scale(' + s + ')';
    state.eff = s;
    wrap.style.overflow = 'hidden';
    const need = Math.ceil(grid.scrollHeight * s);
    wrap.style.height = Math.min(avail, need) + 'px';
    wrap.style.overflowY = need > avail ? 'auto' : 'hidden';
  }
  function sync() {
    document.querySelectorAll('.react-tabs__tab-panel').forEach(panel => {
      const tr = panel.querySelector('[class*="_tr_"]');
      if (!tr) return;
      let wrap = panel.querySelector('.cg-wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'cg-wrap';
        const grid = document.createElement('div');
        grid.className = 'cg-grid';
        wrap.appendChild(grid);
        panel.appendChild(wrap);
      }
      const grid = wrap.firstChild;
      const { names, rows } = readTable(tr);
      const I = {
        host: idxOf(names,'Host',0), process: idxOf(names,'Process',1),
        dl: idxOf(names,'DL',2), ul: idxOf(names,'UL',3),
        dls: idxOf(names,'DL Speed',4), uls: idxOf(names,'UL Speed',5),
        chains: idxOf(names,'Chains',6), rule: idxOf(names,'Rule',7),
        time: idxOf(names,'Time',8), source: idxOf(names,'Source',9),
        dest: idxOf(names,'Destination IP',10), type: idxOf(names,'Type',11)
      };
      while (grid.children.length > rows.length) grid.removeChild(grid.lastChild);
      for (let i = 0; i < rows.length; i++) {
        let card = grid.children[i];
        if (!card) { card = makeCard(); grid.appendChild(card); }
        card.__names = names; card.__row = rows[i];
        fillCard(card, rows[i], I);
      }
      fit(wrap, grid);
    });
    updateZoomUI();
  }
  function ensureZoomUI() {
    const tl = document.querySelector('.react-tabs__tab-list');
    if (!tl) return;
    const row = tl.parentElement;
    if (row.querySelector('.cg-zoom')) return;
    const zc = document.createElement('div');
    zc.className = 'cg-zoom';
    zc.innerHTML = '<span>缩放</span><button data-a="out">－</button><span class="cg-zoom-val"></span><button data-a="in">＋</button>';
    zc.addEventListener('click', e => {
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (!a) return;
      state.zoom = Math.min(1, Math.max(0.3, Math.round((state.zoom + (a === 'in' ? 0.1 : -0.1)) * 100) / 100));
      sync();
    });
    row.appendChild(zc);
  }
  function updateZoomUI() {
    const v = document.querySelector('.cg-zoom-val');
    if (v) v.textContent = Math.round(state.eff * 100) + '%';
  }

  /* ---------- 调度：DOM 变化驱动，无轮询 ---------- */
  const OURS = '.zt-top,.cg-wrap,.cg-zoom,.cg-mask,.zt-panel-h,.zt-rules,.zt-pgroups,.zt-pmask,.zt-ipsnav,.zt-ips';
  const jobs = [];
  let pending = false;
  function runJobs() { pending = false; for (const f of jobs) f(); }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { runJobs(); setTimeout(runJobs, 180); });
  }
  const mo = new MutationObserver(ms => {
    for (const m of ms) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (t && t.closest(OURS)) continue;
      schedule(); return;
    }
  });

  function tick() {
    ensureTopBar(); ensureZoomUI();
    syncLogoutState(); styleApiConfig(); ensureChartPanel(); styleChart(); fixVH(); ensurePlaceholders(); sync();
  }
  window.addEventListener('resize', () => requestAnimationFrame(sync));
  jobs.push(tick);
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener('hashchange', schedule);
  tick();
  window.__cg = { state, sync, styleChart, add: f => { jobs.push(f); f(); } };
  return 'ok';
})();

/* ZT-Client 规则页卡片化 v2 */
(() => {
  if (window.__ztRules) return 'already';

  const RSVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>';
  const TMAP = { DomainSuffix:'DOMAIN-SUFFIX', RuleSet:'RULE-SET', Match:'MATCH', GeoIP:'GEOIP' };
  const rtype = t => TMAP[t] || String(t || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toUpperCase();
  const NOOP = { preventDefault: () => {}, stopPropagation: () => {} };

  function ago(iso) {
    const t = Date.parse(iso);
    if (!t) return '未更新';
    const m = Math.max(0, (Date.now() - t) / 60000);
    if (m < 1) return '刚刚更新';
    if (m < 60) return Math.floor(m) + ' 分钟前更新';
    if (m < 1440) return Math.floor(m / 60) + ' 小时前更新';
    if (m < 43200) return Math.floor(m / 1440) + ' 天前更新';
    return Math.floor(m / 43200) + ' 个月前更新';
  }
  function fiber(el, key) {
    const k = Object.keys(el).find(x => x.startsWith(key));
    return k ? el[k] : null;
  }
  function rulesData() {
    const sc = document.querySelector('[class*="_content_"] div[style*="overflow: auto"]');
    if (!sc) return null;
    let n = fiber(sc, '__reactFiber$'), i = 0;
    while (n && i < 25) {
      const p = n.memoizedProps;
      if (p && p.itemData && p.itemData.rules && p.itemData.provider) return p.itemData;
      n = n.return; i++;
    }
    return null;
  }
  function refreshMap() {
    const m = {};
    document.querySelectorAll('[class*="_RuleProviderItem_12aid"]').forEach(el => {
      let n = fiber(el, '__reactFiber$'), i = 0, meta = null;
      while (n && i < 6) {
        const p = n.memoizedProps;
        if (p && p.name && p.ruleCount !== undefined) { meta = p; break; }
        n = n.return; i++;
      }
      const b = el.querySelector('[class*="_refreshBtn_12aid"]');
      if (!meta || !b) return;
      const p = fiber(b, '__reactProps$');
      if (p && p.onClick) m[meta.name] = p.onClick;
    });
    return m;
  }
  function refreshAllFn() {
    const mb = document.querySelector('.rtf--mb');
    if (!mb) return null;
    let n = fiber(mb, '__reactFiber$'), i = 0;
    while (n && i < 12) {
      const p = n.memoizedProps;
      if (p && p.onClick && typeof p.text === 'string') return p.onClick;
      n = n.return; i++;
    }
    return null;
  }
  function busy(btn) {
    btn.classList.add('is-busy');
    setTimeout(() => btn.classList.remove('is-busy'), 1200);
  }
  function section(host, title, cnt, hint, cls, all) {
    const s = document.createElement('div');
    s.className = 'zt-sec';
    const h = document.createElement('div');
    h.className = 'zt-sec-h';
    h.innerHTML = '<b></b><i></i><span></span>';
    h.querySelector('b').textContent = title;
    h.querySelector('i').textContent = cnt;
    h.querySelector('span').textContent = hint;
    if (all) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'zt-all';
      b.title = '更新所有 rule provider';
      b.innerHTML = RSVG + '<span>更新全部</span>';
      b.addEventListener('click', () => {
        busy(b);
        const fn = refreshAllFn();
        if (fn) { fn(NOOP); return; }
        const m = refreshMap();
        Object.keys(m).forEach(k => m[k](NOOP));
      });
      h.appendChild(b);
    }
    const g = document.createElement('div');
    g.className = cls;
    s.appendChild(h); s.appendChild(g); host.appendChild(s);
    return g;
  }
  function empty(g, txt) {
    const e = document.createElement('div');
    e.className = 'zt-empty';
    e.textContent = txt;
    g.appendChild(e);
  }
  function renderRules() {
    const box = document.querySelector('[class*="_content_"] > div');
    const data = rulesData();
    if (!box || !data) return;
    let host = box.querySelector('.zt-rules');
    if (!host) { host = document.createElement('div'); host.className = 'zt-rules'; box.appendChild(host); }
    const names = data.provider.names || [];
    const byName = data.provider.byName || {};
    const rules = data.rules || [];
    const sig = names.map(n => n + ':' + (byName[n] || {}).ruleCount + ':' + (byName[n] || {}).updatedAt).join('|') +
      '#' + rules.map(r => r.type + '/' + r.payload + '/' + r.proxy).join('|');
    if (host.__sig === sig) return;
    host.__sig = sig;
    host.textContent = '';

    const pg = section(host, '规则集', names.length, '来自 rule provider', 'zt-pgrid', true);
    names.forEach(n => {
      const v = byName[n] || {};
      const c = document.createElement('div');
      c.className = 'zt-pc';
      c.innerHTML = '<div class="zt-ch"><b></b><span class="zt-tag"></span>' +
        '<button class="zt-rf" type="button" title="更新该规则集">' + RSVG + '</button></div>' +
        '<div class="zt-cf"><span class="zt-num"></span><span class="zt-up"></span></div>';
      c.querySelector('b').textContent = n;
      c.querySelector('.zt-tag').textContent = (v.vehicleType || '-') + ' / ' + (v.behavior || '-');
      const num = c.querySelector('.zt-num');
      num.textContent = Number(v.ruleCount || 0).toLocaleString('en-US');
      const em = document.createElement('em');
      em.textContent = '条规则';
      num.appendChild(em);
      c.querySelector('.zt-up').textContent = ago(v.updatedAt);
      c.querySelector('.zt-rf').addEventListener('click', ev => {
        const btn = ev.currentTarget;
        busy(btn);
        const fn = refreshMap()[n];
        if (fn) { fn(NOOP); return; }
        const a = data.apiConfig || {};
        fetch(a.baseURL + '/providers/rules/' + encodeURIComponent(n), {
          method: 'PUT', headers: a.secret ? { Authorization: 'Bearer ' + a.secret } : {}
        });
      });
      pg.appendChild(c);
    });
    if (!names.length) empty(pg, '无匹配的规则集');

    const rg = section(host, '规则', rules.length, '自上而下匹配，命中即停止', 'zt-rgrid', false);
    rules.forEach((r, i) => {
      const c = document.createElement('div');
      c.className = 'zt-rc';
      c.innerHTML = '<div class="zt-ch"><span class="zt-pay"></span><span class="zt-idx"></span></div>' +
        '<div class="zt-cf"><span class="zt-tag"></span><span class="zt-pol"></span></div>';
      const pay = c.querySelector('.zt-pay');
      pay.textContent = r.payload || '全部流量';
      pay.title = r.payload || '全部流量';
      c.querySelector('.zt-idx').textContent = '#' + (r.id != null ? r.id : i);
      c.querySelector('.zt-tag').textContent = rtype(r.type);
      const pol = c.querySelector('.zt-pol');
      pol.textContent = r.proxy || '-';
      pol.title = r.proxy || '';
      pol.className = 'zt-pol ' + (r.proxy === 'REJECT' ? 'p-reject' : r.proxy === 'DIRECT' ? 'p-direct' : 'p-proxy');
      rg.appendChild(c);
    });
    if (!rules.length) empty(rg, '无匹配的规则');
  }
  function tick() {
    if (location.hash.indexOf('#/rules') === 0) renderRules();
  }

  window.__cg.add(tick);
  window.__ztRules = true;
  return 'ok';
})();

/* ZT-Client 代理页卡片化 v2 */
(() => {
  if (window.__ztProxies) return 'already';

  function fiber(el, key) {
    const k = Object.keys(el).find(x => x.startsWith(key));
    return k ? el[k] : null;
  }
  function sub(el, test) {
    let res = null;
    const visit = (n, d) => {
      if (!n || res || d > 14) return;
      const p = n.memoizedProps;
      if (p && test(p)) { res = p; return; }
      visit(n.child, d + 1);
      if (d > 0) visit(n.sibling, d);
    };
    visit(fiber(el, '__reactFiber$'), 0);
    return res;
  }
  function info(g) {
    const d = sub(g, p => Array.isArray(p.all) && p.type && p.name && p.proxies);
    if (!d) return null;
    const cb = sub(g, p => typeof p.itemOnTapCallback === 'function');
    const q = g.querySelector('[class*="_qty_1y9js"]');
    const cnt = q ? Number(q.textContent) || 0 : d.all.length;
    const vis = [...g.querySelectorAll('[class*="_proxyName_8ev0l"]')].map(x => x.textContent.trim());
    const names = cnt === 0 ? [] : (vis.length === cnt ? vis : d.all);
    return { el: g, d: d, cb: cb, cnt: cnt, names: names };
  }
  function latOf(proxies, name) {
    const h = ((proxies || {})[name] || {}).history;
    if (!h || !h.length) return undefined;
    return h[h.length - 1].delay;
  }
  function setLat(el, v) {
    if (v === undefined) { el.textContent = '—'; el.className = 'zt-lat'; return; }
    if (!v) { el.textContent = '超时'; el.className = 'zt-lat zt-bad'; return; }
    el.textContent = v + ' ms';
    el.className = 'zt-lat ' + (v < 300 ? 'zt-good' : v < 800 ? 'zt-warn' : 'zt-bad');
  }
  function keyword() {
    const i = document.querySelector('[class*="_topBar_jgy4z"] input');
    return i ? i.value.trim() : '';
  }
  function closePick() { const m = document.querySelector('.zt-pmask'); if (m) m.remove(); }

  function openPick(nfo) {
    closePick();
    const d = nfo.d, cb = nfo.cb;
    const sel = !!(cb && cb.isSelectable);
    const names = nfo.names;
    const mask = document.createElement('div');
    mask.className = 'cg-mask zt-pmask';
    mask.innerHTML = '<div class="cg-dialog" role="dialog" aria-modal="true">' +
      '<div class="cg-dialog-h"><div class="zt-hl"><b></b><span class="zt-dialog-sub"></span></div>' +
      '<div class="zt-hgap">' +
      '<button class="cg-x" type="button" data-a="close">关闭</button></div></div>' +
      '<div class="cg-dialog-b"><div class="zt-pick"></div><div class="zt-pick-tip"></div></div></div>';
    mask.querySelector('.zt-hl b').textContent = d.name;
    mask.querySelector('.zt-dialog-sub').textContent = String(d.type).toUpperCase();
    const grid = mask.querySelector('.zt-pick');
    names.forEach(n => {
      const p = (d.proxies || {})[n] || {};
      const on = sel && n === d.now;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'zt-opt' + (on ? ' zt-on' : '') + (sel ? '' : ' zt-ro');
      b.innerHTML = '<div class="zt-opt-h"><b></b>' + (on ? '<i>当前</i>' : '') + '</div>' +
        '<div class="zt-opt-f"><span></span><span class="zt-lat"></span></div>';
      b.querySelector('b').textContent = n;
      b.querySelector('b').title = n;
      b.querySelector('.zt-opt-f span').textContent = p.type || '-';
      setLat(b.querySelector('.zt-lat'), latOf(d.proxies, n));
      if (sel) b.addEventListener('click', () => { cb.itemOnTapCallback(n); closePick(); });
      grid.appendChild(b);
    });
    const kw = keyword();
    mask.querySelector('.zt-pick-tip').textContent = !names.length
      ? (kw ? '没有匹配「' + kw + '」的节点。' : '该分组暂无节点。')
      : (sel ? '点击节点立即切换，切换后自动关闭。' : '负载均衡分组由内核自动分配，不支持手动切换。');
    mask.addEventListener('click', e => {
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (e.target === mask || a === 'close') closePick();
    });
    const timer = setInterval(() => {
      const m = document.querySelector('.zt-pmask');
      if (!m) { clearInterval(timer); return; }
      const cur = info(nfo.el);
      if (!cur) return;
      m.querySelectorAll('.zt-opt').forEach(b => {
        setLat(b.querySelector('.zt-lat'), latOf(cur.d.proxies, b.querySelector('b').textContent));
      });
    }, 600);
    document.body.appendChild(mask);
  }

  function render() {
    const content = document.querySelector('[class*="_content_"]');
    const first = document.querySelector('[class*="_group_jgy4z"]');
    if (!content || !first) return;
    let host = content.querySelector('.zt-pgroups');
    if (!host) { host = document.createElement('div'); host.className = 'zt-pgroups'; content.appendChild(host); }
    const kw = keyword();
    const items = [...document.querySelectorAll('[class*="_group_jgy4z"]')].map(info).filter(Boolean);
    const sig = kw + '#' + items.map(x => x.d.name + '/' + x.d.type + '/' + x.d.now + '/' + x.d.all.length +
      '/' + x.cnt + '/' + x.names.join(',') + '/' + (x.cb ? x.cb.isSelectable : '-') +
      '/' + latOf(x.d.proxies, x.d.now)).join('|');
    if (host.__sig === sig) return;
    host.__sig = sig;
    host.textContent = '';
    items.forEach(x => {
      const d = x.d;
      const sel = !!(x.cb && x.cb.isSelectable);
      const total = d.all.length;
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'zt-pg';
      c.innerHTML = '<div class="zt-pg-h"><b></b><span class="zt-tag"></span><span class="zt-qty"></span></div>' +
        '<div class="zt-pg-l"></div>' +
        '<div class="zt-pg-n"><strong></strong><span class="zt-lat"></span></div>' +
        '<div class="zt-pg-f"><span></span><em></em></div>';
      c.querySelector('.zt-pg-h b').textContent = d.name;
      c.querySelector('.zt-tag').textContent = String(d.type).toUpperCase();
      c.querySelector('.zt-qty').textContent = total;
      c.querySelector('.zt-pg-l').textContent = sel ? '当前选择' : '分配方式';
      const cur = c.querySelector('.zt-pg-n strong');
      cur.textContent = sel ? (d.now || '未选择') : '自动负载均衡';
      cur.title = cur.textContent;
      if (!sel) cur.className = 'zt-auto';
      const chip = c.querySelector('.zt-pg-n .zt-lat');
      if (sel) setLat(chip, latOf(d.proxies, d.now)); else chip.style.display = 'none';
      c.querySelector('.zt-pg-f span').textContent = kw ? '匹配 ' + x.cnt + ' / ' + total + ' 个节点' : total + ' 个节点';
      c.querySelector('.zt-pg-f em').textContent = sel ? '切换节点 ›' : '查看成员 ›';
      c.addEventListener('click', () => openPick(x));
      host.appendChild(c);
    });
  }
  function tick() {
    if (location.hash.indexOf('#/proxies') === 0) { render(); return; }
    const h = document.querySelector('.zt-pgroups');
    if (h) h.remove();
    closePick();
  }

  window.__cg.add(tick);
  window.__ztProxies = true;
  return 'ok';
})();

/* ZT-Client 归属页（ipsources 内嵌） */
(() => {
  if (window.__ztIps) return 'already';
  const HASH = '#/ipsources';

  const IPS_HTML = `
      <div class="wrap">
        <section class="card">
          <div class="card-head">
            <h2>IP 查询</h2>
            <p class="db" id="db-status">归属地库加载中…</p>
          </div>
          <form class="search" id="form" autocomplete="off">
            <input id="q" type="text" placeholder="输入IPv4/IPv6地址" spellcheck="false" aria-label="IP 地址">
            <button type="submit">查询</button>
            <button type="button" class="ghost" id="btn-self">本机 IP</button>
          </form>
          <p class="hint" id="msg">正在检测本机 IP…</p>
        </section>

        <section class="card">
          <div class="head">
            <span class="tag" id="mode">本机 IP</span>
            <span class="ip" id="ip">—</span>
            <button type="button" class="ghost sm" id="btn-copy">复制</button>
          </div>
          <dl class="kv">
            <div><dt>国家 / 地区</dt><dd id="f-country">—</dd></div>
            <div><dt>大洲</dt><dd id="f-continent">—</dd></div>
            <div><dt>国家代码</dt><dd id="f-iso">—</dd></div>
            <div><dt>省份</dt><dd id="f-region">—</dd></div>
            <div><dt>城市</dt><dd id="f-city">—</dd></div>
            <div><dt>运营商</dt><dd id="f-isp">—</dd></div>
            <div><dt>ASN</dt><dd id="f-asn">—</dd></div>
            <div><dt>所属组织</dt><dd id="f-org">—</dd></div>
          </dl>
          <p class="src" id="src">—</p>
        </section>

        <section class="card">
          <div class="card-head">
            <h2>IP 反查域名</h2>
            <button type="button" class="ghost sm" id="btn-rev" aria-expanded="false" aria-controls="rev-drawer">查询</button>
          </div>
          <div class="drawer" id="rev-drawer">
            <div>
              <div class="sub first">
                <div class="sub-head"><span>解析到该 IP 的域名</span><span class="count" id="rev-count"></span></div>
                <div class="domains" id="rev-list"><span class="empty">—</span></div>
              </div>
              <dl class="kv one ptr">
                <div><dt>PTR 记录</dt><dd id="f-ptr">—</dd></div>
              </dl>
              <p class="src" id="rev-src">—</p>
            </div>
          </div>
        </section>
      </div>
    `;

  function tick() {
    const rows = document.querySelector('[class*="_rows_1di4i"]');
    if (rows && !rows.querySelector('.zt-ipsnav')) {
      const a = document.createElement('a');
      a.className = '_row_1di4i_21 zt-ipsnav';
      a.href = HASH;
      a.innerHTML = '<div class="_label_1di4i_80">归属</div>';
      rows.prepend(a);
    }
    const on = location.hash.indexOf(HASH) === 0;
    const nav = document.querySelector('.zt-ipsnav');
    if (nav) nav.classList.toggle('_rowActive_1di4i_68', on);
    let wrap = document.querySelector('.zt-ips');
    if (!on) { if (wrap) wrap.style.display = 'none'; return; }
    const content = document.querySelector('[class*="_content_1s3k7"]');
    if (!content) return;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'zt-ips ips';
      wrap.innerHTML = IPS_HTML;
      content.appendChild(wrap);
      const s = document.createElement('script');
      s.src = 'assets/zt-ips.js';
      wrap.appendChild(s);
    } else if (wrap.parentElement !== content) content.appendChild(wrap);
    wrap.style.display = '';
  }

  window.__cg.add(tick);
  window.__ztIps = true;
  return 'ok';
})();
