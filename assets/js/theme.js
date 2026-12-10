// ============================================================
// theme.js — ระบบเปลี่ยนโทนสีธีม (ฟ้า / น้ำเงิน / เขียว / ส้ม / แดง / ชมพู / ม่วง)
// วางไว้ใน <head> ต่อจาก <script>tailwind.config = ...</script> ของทุกหน้า
// ============================================================
(function () {
  const KEY = 'theme_color';
  const DEFAULT = 'blue';
  const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

  // ค่าสี RGB ตามพาเลตของ Tailwind (เรียงตาม SHADES)
  const PALETTES = {
    sky: {
      label: 'ฟ้า',
      v: ['240 249 255', '224 242 254', '186 230 253', '125 211 252', '56 189 248', '14 165 233', '2 132 199', '3 105 161', '7 89 133', '12 74 110', '8 47 73']
    },
    blue: {
      label: 'น้ำเงิน',
      v: ['239 246 255', '219 234 254', '191 219 254', '147 197 253', '96 165 250', '59 130 246', '37 99 235', '29 78 216', '30 64 175', '30 58 138', '23 37 84']
    },
    green: {
      label: 'เขียว',
      v: ['240 253 244', '220 252 231', '187 247 208', '134 239 172', '74 222 128', '34 197 94', '22 163 74', '21 128 61', '22 101 52', '20 83 45', '5 46 22']
    },
    orange: {
      label: 'ส้ม',
      v: ['255 247 237', '255 237 213', '254 215 170', '253 186 116', '251 146 60', '249 115 22', '234 88 12', '194 65 12', '154 52 18', '124 45 18', '67 20 7']
    },
    red: {
      label: 'แดง',
      v: ['254 242 242', '254 226 226', '254 202 202', '252 165 165', '248 113 113', '239 68 68', '220 38 38', '185 28 28', '153 27 27', '127 29 29', '69 10 10']
    },
    pink: {
      label: 'ชมพู',
      v: ['253 242 248', '252 231 243', '251 207 232', '249 168 212', '244 114 182', '236 72 153', '219 39 119', '190 24 93', '157 23 77', '131 24 67', '80 7 36']
    },
    violet: {
      label: 'ม่วง',
      v: ['245 243 255', '237 233 254', '221 214 254', '196 181 253', '167 139 250', '139 92 246', '124 58 237', '109 40 217', '91 33 182', '76 29 149', '46 16 101']
    }
  };

  const root = document.documentElement;

  function read() {
    try { const k = localStorage.getItem(KEY); return PALETTES[k] ? k : DEFAULT; }
    catch { return DEFAULT; }
  }

  function apply(name) {
    const p = PALETTES[name] || PALETTES[DEFAULT];
    SHADES.forEach((s, i) => root.style.setProperty('--p-' + s, p.v[i]));
    root.setAttribute('data-theme-color', name);
  }

  // 1) ตั้งค่าสีทันที (ก่อน render กันจอกระพริบ)
  apply(read());

  // 2) ให้ class สี blue / sky / indigo ของ Tailwind ใช้ตัวแปรสีของธีม
  if (window.tailwind) {
    const scale = {};
    SHADES.forEach(s => { scale[s] = `rgb(var(--p-${s}) / <alpha-value>)`; });
    const cfg = window.tailwind.config || {};
    cfg.theme = cfg.theme || {};
    cfg.theme.extend = cfg.theme.extend || {};
    cfg.theme.extend.colors = Object.assign({}, cfg.theme.extend.colors, {
      blue: scale, sky: scale, indigo: scale
    });
    window.tailwind.config = cfg;
  }

  // 3) API สาธารณะ
  const Theme = {
    palettes: PALETTES,
    get: read,
    set(name) {
      if (!PALETTES[name]) return;
      try { localStorage.setItem(KEY, name); } catch (_) {}
      apply(name);
      markActive();
      window.dispatchEvent(new CustomEvent('themechange', { detail: { name } }));
    },
    // คืนค่า 'rgb(r, g, b)' ของเฉดที่ต้องการ (ใช้กับ Chart.js ฯลฯ)
    rgb(shade = 500, alpha) {
      const i = SHADES.indexOf(shade);
      const v = PALETTES[read()].v[i < 0 ? 5 : i].split(' ').join(', ');
      return alpha == null ? `rgb(${v})` : `rgba(${v}, ${alpha})`;
    }
  };
  window.Theme = Theme;

  // 4) ปุ่มเลือกสีลอยมุมขวาล่าง
  function markActive() {
    const cur = read();
    document.querySelectorAll('.tp-swatch').forEach(b => b.classList.toggle('active', b.dataset.color === cur));
  }

  function buildPicker() {
    if (document.getElementById('theme-fab')) return;

    const style = document.createElement('style');
    style.textContent = `
      #theme-fab{position:fixed;right:16px;bottom:16px;z-index:90;width:46px;height:46px;border-radius:9999px;border:0;cursor:pointer;
        background:rgb(var(--p-600));color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;
        box-shadow:0 6px 16px rgb(var(--p-700)/.4);transition:transform .15s,background .2s}
      #theme-fab:hover{transform:scale(1.08);background:rgb(var(--p-700))}
      #theme-panel{position:fixed;right:16px;bottom:70px;z-index:90;width:236px;padding:14px;border-radius:16px;
        background:#fff;border:1px solid rgb(var(--p-200));box-shadow:0 12px 30px rgba(0,0,0,.18);
        opacity:0;visibility:hidden;transform:translateY(8px);transition:all .18s}
      #theme-panel.open{opacity:1;visibility:visible;transform:none}
      .dark #theme-panel{background:#1F2937;border-color:#374151;color:#E5E7EB}
      #theme-panel h4{font-size:13px;font-weight:700;margin:0 0 10px}
      .tp-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px 6px}
      .tp-swatch{display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:0;cursor:pointer;font-size:11px;color:inherit;padding:0}
      .tp-dot{width:34px;height:34px;border-radius:9999px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;
        border:3px solid transparent;box-shadow:0 0 0 1px rgba(0,0,0,.12);transition:transform .12s}
      .tp-swatch:hover .tp-dot{transform:scale(1.1)}
      .tp-dot i{opacity:0}
      .tp-swatch.active .tp-dot{border-color:#fff;box-shadow:0 0 0 2px rgb(var(--p-600))}
      .tp-swatch.active .tp-dot i{opacity:1}
      .tp-swatch.active{font-weight:700}
    `;
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.id = 'theme-fab';
    fab.type = 'button';
    fab.title = 'เปลี่ยนโทนสี';
    fab.innerHTML = '<i class="bx bxs-palette"></i>';

    const panel = document.createElement('div');
    panel.id = 'theme-panel';
    panel.innerHTML = '<h4>โทนสีธีม</h4><div class="tp-grid">' +
      Object.entries(PALETTES).map(([k, p]) =>
        `<button type="button" class="tp-swatch" data-color="${k}" title="${p.label}">
           <span class="tp-dot" style="background:rgb(${p.v[6]})"><i class="bx bx-check"></i></span>${p.label}
         </button>`).join('') + '</div>';

    document.body.appendChild(panel);
    document.body.appendChild(fab);

    fab.onclick = e => { e.stopPropagation(); panel.classList.toggle('open'); };
    panel.onclick = e => {
      e.stopPropagation();
      const b = e.target.closest('.tp-swatch');
      if (b) Theme.set(b.dataset.color);
    };
    document.addEventListener('click', () => panel.classList.remove('open'));
    markActive();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildPicker);
  else buildPicker();
})();
