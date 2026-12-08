// assets/js/admin-ui.js

// 1. ตั้งค่า Tailwind Dark Mode (ถ้ายังไม่ได้ตั้งใน HTML)
if (typeof tailwind !== 'undefined') {
  tailwind.config = {
    darkMode: 'class',
    theme: { extend: { fontFamily: { sans: ['Anuphan', 'sans-serif'] } } }
  };
}

// 2. ระบบจัดการธีม (Light / Dark / Auto)
(function initTheme() {
  const applySystemTheme = () => {
    const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark' || (!savedTheme && isSystemDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  window.setTheme = function(mode) {
    if (mode === 'auto') {
      localStorage.removeItem('theme');
      applySystemTheme();
    } else {
      localStorage.setItem('theme', mode);
      if (mode === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    }
  };

  applySystemTheme();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!localStorage.getItem('theme')) applySystemTheme();
  });
})();

// 3. ระบบ Sidebar
window.toggleMobileSidebar = function() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar) return;
  sidebar.classList.toggle('-translate-x-full');
  if (overlay) overlay.classList.toggle('hidden', sidebar.classList.contains('-translate-x-full'));
};
window.toggleSidebar = window.toggleMobileSidebar;

window.toggleDesktopSidebar = function() {
  const sidebar = document.getElementById('sidebar');
  const mainContent = document.getElementById('mainContent');
  if (!sidebar || !mainContent) return;

  const isCollapsed = sidebar.classList.contains('lg:w-20');

  if (isCollapsed) {
    // ขยาย
    sidebar.classList.remove('lg:w-20');
    sidebar.classList.add('lg:w-64');
    mainContent.classList.remove('lg:ml-20');
    mainContent.classList.add('lg:ml-64');
    document.querySelectorAll('.sidebar-label, #sidebarText, #menuTitle').forEach(el => {
      el.classList.remove('hidden', 'opacity-0');
    });
  } else {
    // ย่อ
    sidebar.classList.remove('lg:w-64');
    sidebar.classList.add('lg:w-20');
    mainContent.classList.remove('lg:ml-64');
    mainContent.classList.add('lg:ml-20');
    document.querySelectorAll('.sidebar-label, #sidebarText, #menuTitle').forEach(el => {
      el.classList.add('hidden', 'opacity-0');
    });
  }
};

// 4. แทรกปุ่ม Theme และ Toggle Sidebar อัตโนมัติ
document.addEventListener('DOMContentLoaded', () => {
  const sidebar = document.getElementById('sidebar');
  const mainContent = document.querySelector('.flex-1.w-full.lg\\:ml-64') || document.getElementById('mainContent');
  
  if (mainContent && !mainContent.id) mainContent.id = 'mainContent';

  // เตรียมคลาสให้ Sidebar Text
  if (sidebar) {
    const logoText = sidebar.querySelector('.text-xl.font-bold');
    if (logoText && !logoText.id) logoText.id = 'sidebarText';
    const menuTitle = sidebar.querySelector('.text-xs.font-bold.uppercase');
    if (menuTitle && !menuTitle.id) menuTitle.id = 'menuTitle';
    sidebar.querySelectorAll('a span').forEach(el => {
      if (!el.classList.contains('sidebar-label')) el.classList.add('sidebar-label', 'transition-opacity', 'duration-200');
    });
  }

  const header = document.querySelector('header');
  if (header) {
    // --- แทรกปุ่มเปลี่ยนธีม ---
    if (!document.getElementById('theme-dropdown-container')) {
      const themeContainer = document.createElement('div');
      themeContainer.id = 'theme-dropdown-container';
      themeContainer.className = 'relative group flex items-center';
      themeContainer.innerHTML = `
        <button class="w-10 h-10 rounded-full bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 flex items-center justify-center transition-colors" title="เปลี่ยนธีม">
          <i class="bx bx-adjust text-lg"></i>
        </button>
        <div class="absolute right-0 top-full mt-2 w-36 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 overflow-hidden">
          <button onclick="setTheme('light')" class="w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-700 dark:text-gray-200"><i class="bx bxs-sun text-amber-500 w-4"></i> Light</button>
          <button onclick="setTheme('dark')" class="w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-700 dark:text-gray-200"><i class="bx bxs-moon text-blue-500 w-4"></i> Dark</button>
          <button onclick="setTheme('auto')" class="w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-700 dark:text-gray-200"><i class="bx bx-laptop w-4 text-gray-500"></i> Auto</button>
        </div>
      `;
      const rightGroup = header.querySelector('.flex.items-center.gap-4:last-child') || header.lastElementChild;
      const logoutBtn = rightGroup.querySelector('[onclick*="logout"]') || rightGroup.querySelector('[onclick*="Logout"]');
      if (logoutBtn) rightGroup.insertBefore(themeContainer, logoutBtn);
      else rightGroup.appendChild(themeContainer);
    }

    // --- แทรกปุ่มย่อ-ขยาย Sidebar (Desktop) ---
    if (!document.getElementById('sidebar-toggle-btn')) {
      const toggleBtn = document.createElement('button');
      toggleBtn.id = 'sidebar-toggle-btn';
      toggleBtn.className = 'hidden lg:flex text-gray-500 hover:text-blue-600 dark:text-gray-400 text-xl focus:outline-none w-8 h-8 items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 -ml-1';
      toggleBtn.title = 'ย่อ/ขยาย เมนู';
      toggleBtn.innerHTML = '<i class="bx bx-menu-alt-left"></i>';
      toggleBtn.onclick = toggleDesktopSidebar;
      
      const leftGroup = header.querySelector('.flex.items-center.gap-4') || header.firstElementChild;
      if (leftGroup) leftGroup.insertBefore(toggleBtn, leftGroup.firstChild);
    }

    // --- ทับฟังก์ชันปุ่ม Hamburger (Mobile) เดิม ---
    const mobileBtn = header.querySelector('[onclick="toggleSidebar()"]') || header.querySelector('[onclick="document.getElementById(\'sidebar\').classList.toggle(\'-translate-x-full\')"]');
    if (mobileBtn) {
      mobileBtn.setAttribute('onclick', 'toggleMobileSidebar()');
    }
  }
});

// 5. นาฬิกา/วันที่ใน Header (ถ้ามี element)
document.addEventListener('DOMContentLoaded', () => {
  const M = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const D = ['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
  const p = n => String(n).padStart(2, '0');
  const a = document.getElementById('liveDateDisplay'), b = document.getElementById('liveClockDisplay');
  if (!a && !b) return;
  const tick = () => {
    const d = new Date();
    if (a) a.textContent = `วัน${D[d.getDay()]}ที่ ${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear() + 543}`;
    if (b) b.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} น.`;
  };
  tick(); setInterval(tick, 1000);
});
