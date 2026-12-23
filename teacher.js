// teacher.js — หน้าครูที่ปรึกษา (อ่านอย่างเดียว)
const user = Auth.requireAuth(null, ['STAFF']);
const STATUS = {
  NONE: ['ยังไม่สมัคร', 'bg-slate-100 text-slate-600', '#94A3B8'],
  PENDING: ['รอตรวจสอบ', 'bg-amber-100 text-amber-700', '#FBBF24'],
  APPROVED: ['อนุมัติแล้ว', 'bg-emerald-100 text-emerald-700', '#10B981'],
  REJECTED: ['ไม่อนุมัติ', 'bg-rose-100 text-rose-700', '#F43F5E'],
};
let allRows = [], shown = [], table = null, charts = [];
const $id = id => document.getElementById(id);
const esc = v => Utils.escapeHtml(v ?? '-');
const roomNo = r => String(r ?? '').split('/').pop().trim();

if (user) {
  $id('adminName').textContent = user.name || user.citizen_id;
  load();
}

async function load() {
  const { data, error } = await sb.rpc('teacher_class_list');
  if (error) return Swal.fire('โหลดข้อมูลไม่สำเร็จ', error.message, 'error');
  allRows = data || [];
  if (!allRows.length) Swal.fire('ไม่พบนักเรียน', 'บัญชีนี้ยังไม่ได้กำหนดห้องที่ปรึกษา หรือห้องยังไม่มีรายชื่อ กรุณาติดต่อผู้ดูแลระบบ', 'info');
  const rooms = [...new Set(allRows.map(r => roomNo(r.room)))].sort((a, b) => a - b);
  $id('roomFilter').innerHTML = '<option value="">ทุกห้อง</option>' +
    rooms.map(r => `<option value="${esc(r)}">ม.3/${esc(r)}</option>`).join('');
  $id('roomBar').classList.toggle('hidden', rooms.length < 2);
  applyRoom();
}

function applyRoom() {
  const room = $id('roomFilter').value;
  shown = allRows.filter(r => !room || roomNo(r.room) === room);
  const count = k => shown.filter(r => r.status === k).length;
  $id('statTotal').textContent = shown.length;
  $id('statNone').textContent = count('NONE');
  $id('statPending').textContent = count('PENDING');
  $id('statApproved').textContent = count('APPROVED');
  $id('statRejected').textContent = count('REJECTED');
  renderCharts();
  renderTable();
}

function renderCharts() {
  charts.forEach(c => c.destroy());
  const plans = {};
  shown.forEach(r => { if (r.primary_plan) plans[r.primary_plan] = (plans[r.primary_plan] || 0) + 1; });
  const keys = Object.keys(STATUS);
  const base = { responsive: true, maintainAspectRatio: false };
  charts = [
    new Chart($id('chartStatus'), {
      type: 'doughnut',
      data: { labels: keys.map(k => STATUS[k][0]), datasets: [{ data: keys.map(k => shown.filter(r => r.status === k).length), backgroundColor: keys.map(k => STATUS[k][2]) }] },
      options: { ...base, cutout: '70%', plugins: { legend: { position: 'bottom' } } },
    }),
    new Chart($id('chartPlans'), {
      type: 'bar',
      data: { labels: Object.keys(plans), datasets: [{ data: Object.values(plans), backgroundColor: Theme.rgb(500), borderRadius: 6, maxBarThickness: 60 }] },
      options: { ...base, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
    }),
  ];
}

function renderTable() {
  if (table) table.destroy();
  const seq = {};
  $id('classTableBody').innerHTML = shown.map(r => {
    const k = roomNo(r.room); seq[k] = (seq[k] || 0) + 1;
    const [label, cls] = STATUS[r.status] || STATUS.NONE;
    return `<tr>
      <td class="text-center">${seq[k]}</td>
      <td class="font-mono">${esc(r.student_code)}</td>
      <td class="font-mono">${esc(r.citizen_id)}</td>
      <td class="font-bold">${esc(r.full_name)}</td>
      <td class="text-center">${esc(k)}</td>
      <td class="text-center" data-search="${esc(r.status)}"><span class="px-2 py-1 rounded text-xs font-bold ${cls}">${label}</span></td>
      <td>${esc(r.primary_plan)}</td>
      <td>${esc(r.backup_plan)}</td></tr>`;
  }).join('');
  table = new DataTable('#classTable', {
    pageLength: 50, order: [[4, 'asc'], [0, 'asc']],
    language: { search: 'ค้นหา:', lengthMenu: 'แสดง _MENU_ รายการ', info: '_START_–_END_ จาก _TOTAL_ รายการ', infoEmpty: 'ไม่มีรายการ', zeroRecords: 'ไม่พบข้อมูล', emptyTable: 'ไม่มีรายชื่อ' },
  });
  filterStatus();
}

function filterStatus() {
  if (!table) return;
  const s = $id('statusFilter').value;
  table.column(5).search(s ? `^${s}$` : '', { regex: true, smart: false }).draw();
}

window.addEventListener('themechange', () => { if (allRows.length) renderCharts(); });
