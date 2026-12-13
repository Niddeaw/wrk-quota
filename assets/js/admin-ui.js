// assets/js/admin-ui.js
// โหมด Light/Dark/Auto, การเลือกสี และ Sidebar ย่อ-ขยาย ย้ายไปอยู่ใน theme.js (theme-kit) แล้ว
// ไฟล์นี้เหลือเฉพาะนาฬิกา/วันที่ใน Header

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
