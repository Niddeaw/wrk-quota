/* theme-kit / theme.js v1.0 — โทนสีธีม + Dark mode (พกพาได้)
   ใช้: <script>window.THEME_CONFIG={default:'blue'}</script>  (ไม่บังคับ)
        <script src="theme-kit/theme.js"></script>
   สีทั้งหมดอ้างอิง --p-50 … --p-950 (รูปแบบ "R G B")  */
(function () {
  const DEFAULTS = {
    storageKey: 'theme_color',  // เก็บสีที่เลือก
    modeKey: 'theme',           // เก็บโหมด light/dark (ไม่มี = auto)
    default: 'blue',
    enabled: null,              // เช่น ['blue','green','red'] (null = ทุกสี)
    lang: 'th',                 // 'th' | 'en'
    picker: true,               // ปุ่มลอยเลือกสี
    pickerPosition: 'bottom-right', // หรือ 'bottom-left'
    pickerTitle: null,
    tailwindMap: ['blue', 'sky', 'indigo'], // ให้ class สีเหล่านี้ของ Tailwind ตามธีม ([] = ปิด)
  };
  const CFG = Object.assign({}, DEFAULTS, window.THEME_CONFIG || {});
  const SHADES = [50,100,200,300,400,500,600,700,800,900,950];

  const PALETTES = {
    sky:    { th:'ฟ้า',        en:'Sky',    v:['240 249 255','224 242 254','186 230 253','125 211 252','56 189 248','14 165 233','2 132 199','3 105 161','7 89 133','12 74 110','8 47 73'] },
    blue:   { th:'น้ำเงิน',     en:'Blue',   v:['239 246 255','219 234 254','191 219 254','147 197 253','96 165 250','59 130 246','37 99 235','29 78 216','30 64 175','30 58 138','23 37 84'] },
    indigo: { th:'คราม',       en:'Indigo', v:['238 242 255','224 231 255','199 210 254','165 180 252','129 140 248','99 102 241','79 70 229','67 56 202','55 48 163','49 46 129','30 27 75'] },
    violet: { th:'ม่วง',        en:'Violet', v:['245 243 255','237 233 254','221 214 254','196 181 253','167 139 250','139 92 246','124 58 237','109 40 217','91 33 182','76 29 149','46 16 101'] },
    pink:   { th:'ชมพู',       en:'Pink',   v:['253 242 248','252 231 243','251 207 232','249 168 212','244 114 182','236 72 153','219 39 119','190 24 93','157 23 77','131 24 67','80 7 36'] },
    rose:   { th:'กุหลาบ',     en:'Rose',   v:['255 241 242','255 228 230','254 205 211','253 164 175','251 113 133','244 63 94','225 29 72','190 18 60','159 18 57','136 19 55','76 5 25'] },
    red:    { th:'แดง',        en:'Red',    v:['254 242 242','254 226 226','254 202 202','252 165 165','248 113 113','239 68 68','220 38 38','185 28 28','153 27 27','127 29 29','69 10 10'] },
    orange: { th:'ส้ม',         en:'Orange', v:['255 247 237','255 237 213','254 215 170','253 186 116','251 146 60','249 115 22','234 88 12','194 65 12','154 52 18','124 45 18','67 20 7'] },
    amber:  { th:'เหลืองอำพัน', en:'Amber',  v:['255 251 235','254 243 199','253 230 138','252 211 77','251 191 36','245 158 11','217 119 6','180 83 9','146 64 14','120 53 15','69 26 3'] },
    green:  { th:'เขียว',       en:'Green',  v:['240 253 244','220 252 231','187 247 208','134 239 172','74 222 128','34 197 94','22 163 74','21 128 61','22 101 52','20 83 45','5 46 22'] },
    teal:   { th:'เขียวมรกต',   en:'Teal',   v:['240 253 250','204 251 241','153 246 228','94 234 212','45 212 191','20 184 166','13 148 136','15 118 110','17 94 89','19 78 74','4 47 46'] },
    slate:  { th:'เทา',         en:'Slate',  v:['248 250 252','241 245 249','226 232 240','203 213 225','148 163 184','100 116 139','71 85 105','51 65 85','30 41 59','15 23 42','2 6 23'] },
  };
  if (Array.isArray(CFG.enabled))
    Object.keys(PALETTES).forEach(k => { if (!CFG.enabled.includes(k)) delete PALETTES[k]; });
  const FALLBACK = PALETTES[CFG.default] ? CFG.default : Object.keys(PALETTES)[0];
  const root = document.documentElement;

  /* สี */
  const read = () => { try { const k = localStorage.getItem(CFG.storageKey); return PALETTES[k] ? k : FALLBACK; } catch (_) { return FALLBACK; } };
  const apply = name => {
    const p = PALETTES[name] || PALETTES[FALLBACK];
    SHADES.forEach((s, i) => root.style.setProperty('--p-' + s, p.v[i]));
    root.setAttribute('data-theme-color', name);
  };
  apply(read());

  /* Dark mode */
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const saved = () => { try { return localStorage.getItem(CFG.modeKey); } catch (_) { return null; } };
  const applyMode = () => root.classList.toggle('dark', saved() === 'dark' || (!saved() && !!(mq && mq.matches)));
  applyMode();
  if (mq) mq.addEventListener('change', () => { if (!saved()) applyMode(); });

  /* Tailwind: ให้ blue/sky/indigo ตามธีม (ต้องโหลดหลัง Tailwind CDN) */
  if (window.tailwind && CFG.tailwindMap.length) {
    const scale = {}; SHADES.forEach(s => { scale[s] = `rgb(var(--p-${s}) / <alpha-value>)`; });
    const cfg = window.tailwind.config || {};
    cfg.darkMode = cfg.darkMode || 'class';
    cfg.theme = cfg.theme || {}; cfg.theme.extend = cfg.theme.extend || {};
    const colors = Object.assign({}, cfg.theme.extend.colors);
    CFG.tailwindMap.forEach(n => { colors[n] = scale; });
    cfg.theme.extend.colors = colors;
    window.tailwind.config = cfg;
  }

  /* API */
  const Theme = {
    palettes: PALETTES, config: CFG, get: read,
    set(name) {
      if (!PALETTES[name]) return;
      try { localStorage.setItem(CFG.storageKey, name); } catch (_) {}
      apply(name); markActive();
      window.dispatchEvent(new CustomEvent('themechange', { detail: { name } }));
    },
    setMode(mode) { // 'light' | 'dark' | 'auto'
      try { mode === 'auto' ? localStorage.removeItem(CFG.modeKey) : localStorage.setItem(CFG.modeKey, mode); } catch (_) {}
      applyMode();
      window.dispatchEvent(new CustomEvent('themechange', { detail: { mode } }));
    },
    rgb(shade = 500, alpha) { // ใช้กับ Chart.js
      const i = SHADES.indexOf(shade);
      const v = PALETTES[read()].v[i < 0 ? 5 : i].split(' ').join(', ');
      return alpha == null ? `rgb(${v})` : `rgba(${v}, ${alpha})`;
    },
    tokens() { const p = PALETTES[read()], o = {}; SHADES.forEach((s, i) => o[s] = p.v[i]); return o; },
  };
  window.Theme = Theme;
  window.setTheme = Theme.setMode; // เข้ากันได้กับโค้ดเดิม

  /* ปุ่มลอยเลือกสี */
  function markActive() {
    const cur = read();
    document.querySelectorAll('.tp-swatch').forEach(b => b.classList.toggle('active', b.dataset.color === cur));
  }
  function buildPicker() {
    if (!CFG.picker || document.getElementById('theme-fab')) return;
    const side = CFG.pickerPosition === 'bottom-left' ? 'left' : 'right';
    const th = CFG.lang === 'th';
    const st = document.createElement('style');
    st.textContent = `
#theme-fab{position:fixed;${side}:16px;bottom:16px;z-index:90;width:46px;height:46px;border-radius:9999px;border:0;cursor:pointer;background:rgb(var(--p-600));color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 16px rgb(var(--p-700)/.4);transition:transform .15s,background .2s}
#theme-fab:hover{transform:scale(1.08);background:rgb(var(--p-700))}
#theme-fab:focus-visible{outline:3px solid rgb(var(--p-300));outline-offset:2px}
#theme-fab svg{width:22px;height:22px}
#theme-panel{position:fixed;${side}:16px;bottom:70px;z-index:90;width:248px;padding:14px;border-radius:16px;background:#fff;color:#1E293B;border:1px solid rgb(var(--p-200));box-shadow:0 12px 30px rgba(0,0,0,.18);opacity:0;visibility:hidden;transform:translateY(8px);transition:all .18s}
#theme-panel.open{opacity:1;visibility:visible;transform:none}
.dark #theme-panel{background:#1F2937;border-color:#374151;color:#E5E7EB}
#theme-panel h4{font-size:13px;font-weight:700;margin:0 0 10px}
.tp-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px 6px}
.tp-swatch{display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:0;cursor:pointer;font-size:11px;color:inherit;padding:0;font-family:inherit}
.tp-dot{width:34px;height:34px;border-radius:9999px;display:flex;align-items:center;justify-content:center;color:#fff;border:3px solid transparent;box-shadow:0 0 0 1px rgba(0,0,0,.12);transition:transform .12s}
.tp-swatch:hover .tp-dot{transform:scale(1.1)}
.tp-dot svg{width:16px;height:16px;opacity:0}
.tp-swatch.active .tp-dot{border-color:#fff;box-shadow:0 0 0 2px rgb(var(--p-600))}
.tp-swatch.active .tp-dot svg{opacity:1}
.tp-swatch.active{font-weight:700}
.tp-mode{display:flex;gap:6px;margin-top:12px;padding-top:12px;border-top:1px solid rgba(128,128,128,.25)}
.tp-mode button{flex:1;padding:6px 0;font-size:12px;font-weight:600;border-radius:8px;cursor:pointer;font-family:inherit;background:rgb(var(--p-50));color:rgb(var(--p-700));border:1px solid rgb(var(--p-200))}
.dark .tp-mode button{background:#374151;color:#E5E7EB;border-color:#4B5563}
.tp-mode button:hover{background:rgb(var(--p-100))}`;
    document.head.appendChild(st);

    const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16c3.3 0 6-2.7 6-6 0-4.9-4.5-9-10-9z"/></svg>';

    const fab = document.createElement('button');
    fab.id = 'theme-fab'; fab.type = 'button';
    fab.title = th ? 'เปลี่ยนโทนสี' : 'Change theme';
    fab.setAttribute('aria-label', fab.title);
    fab.innerHTML = ICON;

    const panel = document.createElement('div');
    panel.id = 'theme-panel';
    panel.innerHTML = `<h4>${CFG.pickerTitle || (th ? 'โทนสีธีม' : 'Theme color')}</h4><div class="tp-grid">` +
      Object.entries(PALETTES).map(([k, p]) =>
        `<button type="button" class="tp-swatch" data-color="${k}" title="${p[CFG.lang] || p.en}"><span class="tp-dot" style="background:rgb(${p.v[6]})">${CHECK}</span>${p[CFG.lang] || p.en}</button>`).join('') +
      `</div><div class="tp-mode"><button type="button" data-mode="light">${th ? 'สว่าง' : 'Light'}</button><button type="button" data-mode="dark">${th ? 'มืด' : 'Dark'}</button><button type="button" data-mode="auto">${th ? 'อัตโนมัติ' : 'Auto'}</button></div>`;
    document.body.append(panel, fab);

    fab.onclick = e => { e.stopPropagation(); panel.classList.toggle('open'); };
    panel.onclick = e => {
      e.stopPropagation();
      const c = e.target.closest('.tp-swatch'); if (c) Theme.set(c.dataset.color);
      const m = e.target.closest('[data-mode]'); if (m) Theme.setMode(m.dataset.mode);
    };
    document.addEventListener('click', () => panel.classList.remove('open'));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') panel.classList.remove('open'); });
    markActive();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', buildPicker) : buildPicker();
})();

/* ============================================================
   Layout module: Sidebar ย่อ/ขยาย + เนื้อหาเต็มจอ
   โครงสร้างที่ต้องมี:
     <aside id="sidebar" class="tk-sidebar sidebar-gradient">…</aside>
     <div id="mainContent" class="tk-main">…<main class="tk-content">…</main></div>
   ปุ่มสลับ: ใส่ data-sidebar-toggle ที่ปุ่มใดก็ได้
   (ถ้าไม่มี ระบบจะแทรกปุ่มให้ใน <header> อัตโนมัติ)
   ============================================================ */
(function () {
  const KEY = (window.THEME_CONFIG && window.THEME_CONFIG.sidebarKey) || 'sidebar_collapsed';
  const root = document.documentElement;
  const isDesktop = () => window.matchMedia('(min-width:1024px)').matches;
  const get = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };

  // ตั้งสถานะย่อ/ขยาย (เดสก์ท็อป) ก่อน render กันกระพริบ
  root.classList.toggle('sb-collapsed', get());

  const Sidebar = {
    isCollapsed: () => root.classList.contains('sb-collapsed'),
    collapse(v) {
      root.classList.toggle('sb-collapsed', !!v);
      try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (_) {}
      sync();
      window.dispatchEvent(new CustomEvent('sidebarchange', { detail: { collapsed: !!v } }));
    },
    openMobile(v) { root.classList.toggle('sb-open', !!v); sync(); },
    // เดสก์ท็อป = ย่อ/ขยาย, มือถือ = เปิด/ปิดเมนู
    toggle() { isDesktop() ? this.collapse(!this.isCollapsed()) : this.openMobile(!root.classList.contains('sb-open')); },
  };
  window.Theme = window.Theme || {};
  window.Theme.sidebar = Sidebar;
  window.toggleSidebar = () => Sidebar.toggle();

  function sync() {
    document.querySelectorAll('[data-sidebar-toggle]').forEach(b => {
      const open = isDesktop() ? !Sidebar.isCollapsed() : root.classList.contains('sb-open');
      b.setAttribute('aria-expanded', String(open));
      b.title = open ? 'ย่อเมนู' : 'ขยายเมนู';
    });
  }

  function init() {
    const sb = document.getElementById('sidebar');
    if (!sb) return;
    sb.classList.add('tk-sidebar');
    const main = document.getElementById('mainContent');
    if (main) main.classList.add('tk-main');

    // overlay สำหรับมือถือ
    let ov = document.getElementById('sidebarOverlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'sidebarOverlay'; document.body.appendChild(ov); }
    ov.classList.add('tk-overlay');
    ov.onclick = () => Sidebar.openMobile(false);

    // แทรกปุ่มสลับถ้ายังไม่มี
    if (!document.querySelector('[data-sidebar-toggle]')) {
      const header = document.querySelector('header');
      if (header) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'tk-sb-toggle';
        b.setAttribute('data-sidebar-toggle', ''); b.setAttribute('aria-label', 'ย่อ/ขยายเมนู');
        b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>';
        header.insertBefore(b, header.firstChild);
      }
    }
    document.querySelectorAll('[data-sidebar-toggle]').forEach(b => { b.onclick = () => Sidebar.toggle(); });

    // ย่อแล้วให้แสดง tooltip ของเมนู
    sb.querySelectorAll('a').forEach(a => { const l = a.querySelector('.sidebar-label'); if (l && !a.title) a.title = l.textContent.trim(); });

    document.addEventListener('keydown', e => { if (e.key === 'Escape') Sidebar.openMobile(false); });
    window.addEventListener('resize', () => { if (isDesktop()) root.classList.remove('sb-open'); sync(); });
    sync();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
