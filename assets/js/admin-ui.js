// assets/js/admin-ui.js
// โหมด Light/Dark/Auto, การเลือกสี และ Sidebar ย่อ-ขยาย ย้ายไปอยู่ใน theme.js (theme-kit) แล้ว
// ไฟล์นี้เหลือเฉพาะนาฬิกา/วันที่ใน Header + เติมเมนู "จัดการครูที่ปรึกษา" (เฉพาะ Super Admin)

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

// เติมเมนู "จัดการครูที่ปรึกษา" ต่อจาก "จัดการเจ้าหน้าที่" (ไม่ต้องแก้ sidebar ทีละหน้า)
document.addEventListener('DOMContentLoaded', () => {
  try {
    const u = (typeof Auth !== 'undefined') ? Auth.getUser() : null;
    if (!u || u.role !== 'SUPERUSER') return;
    const sb = document.getElementById('sidebar');
    if (!sb || sb.querySelector('a[href="admin-teachers.html"]')) return;
    const staff = sb.querySelector('a[href="admin-staff.html"]');
    if (!staff) return;
    const a = document.createElement('a');
    a.href = 'admin-teachers.html';
    a.title = 'จัดการครูที่ปรึกษา';
    a.className = 'sidebar-item w-full flex items-center gap-3 px-3 py-3 rounded-xl font-medium' +
      (/admin-teachers\.html$/.test(location.pathname) ? ' active' : '');
    a.innerHTML = '<i class="bx bxs-chalkboard w-6 text-center shrink-0"></i> <span class="sidebar-label whitespace-nowrap transition-opacity">จัดการครูที่ปรึกษา</span>';
    staff.insertAdjacentElement('afterend', a);
  } catch (e) { console.warn('inject teacher menu', e); }
});