// ============================================================
// teacher.js — แดชบอร์ดครูที่ปรึกษา (อ่านอย่างเดียว)
// ข้อมูลมาจาก RPC teacher_get_class() ซึ่งฐานข้อมูลกรองเฉพาะห้องของครูคนนั้นให้
// ============================================================
const user = Auth.requireAuth(['TEACHER'], ['STAFF']);
const esc = Utils.escapeHtml;

const STATUS_COL = 5;   // คอลัมน์ "ผลการสมัคร"
const ROOM_COL = 4;     // คอลัมน์ "ห้อง"
let allRows = [];
let viewRows = [];
let dtTable = null;
let chartStatusInstance = null;
let chartPlansInstance = null;

if (user) {
  document.getElementById('adminName').textContent = user.name || user.citizen_id;
  loadClass();
}

async function loadClass() {
  try {
    const { data, error } = await sb.rpc('teacher_get_class');
    if (error) throw new Error(error.message);

    allRows = numberRows(Array.isArray(data) ? data : []);

    // ห้องที่ดูแล
    const rooms = [...new Set(allRows.map(r => r.room))].sort((a, b) => Number(a) - Number(b));
    const roleEl = document.getElementById('adminRole');
    roleEl.textContent = rooms.length ? `ครูที่ปรึกษา ม.3/${rooms.join(', ')}` : 'ครูที่ปรึกษา';

    const sel = document.getElementById('roomFilter');
    if (rooms.length > 1) {
      sel.innerHTML = '<option value="">ทุกห้อง</option>' + rooms.map(r => `<option value="${esc(r)}">ม.3/${esc(r)}</option>`).join('');
      document.getElementById('roomBar').classList.remove('hidden');
    }
    document.getElementById('roomSubtitle').textContent = rooms.length
      ? `ห้อง ม.3/${rooms.join(', ม.3/')} • ปีการศึกษา 2570`
      : 'ยังไม่ได้กำหนดห้องที่ปรึกษา กรุณาติดต่อผู้ดูแลระบบ';

    applyRoom();
  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

// เลขที่: ใช้ class_no ถ้ามี ไม่มีให้รันตามลำดับรหัสนักเรียนในแต่ละห้อง
function numberRows(rows) {
  const byRoom = {};
  rows.forEach(r => { (byRoom[r.room] = byRoom[r.room] || []).push(r); });
  Object.values(byRoom).forEach(list => {
    list.sort((a, b) =>
      (a.class_no ?? 1e9) - (b.class_no ?? 1e9) ||
      String(a.student_code).localeCompare(String(b.student_code)));
    list.forEach((r, i) => { r._no = r.class_no ?? (i + 1); });
  });
  return rows;
}

function applyRoom() {
  const room = document.getElementById('roomFilter').value;
  viewRows = room ? allRows.filter(r => r.room === room) : allRows;
  updateStats(viewRows);
  renderCharts(viewRows);
  renderTable(viewRows);
}

const statusOf = r => r.status || 'NONE';

function updateStats(rows) {
  const n = s => rows.filter(r => statusOf(r) === s).length;
  document.getElementById('statTotal').textContent = rows.length;
  document.getElementById('statNone').textContent = n('NONE');
  document.getElementById('statPending').textContent = n('PENDING');
  document.getElementById('statApproved').textContent = n('APPROVED');
  document.getElementById('statRejected').textContent = n('REJECTED');
}

function renderCharts(rows) {
  const n = s => rows.filter(r => statusOf(r) === s).length;

  if (chartStatusInstance) chartStatusInstance.destroy();
  chartStatusInstance = new Chart(document.getElementById('chartStatus'), {
    type: 'doughnut',
    data: {
      labels: ['ยังไม่สมัคร', 'รอตรวจสอบ', 'อนุมัติ', 'ไม่อนุมัติ'],
      datasets: [{
        data: [n('NONE'), n('PENDING'), n('APPROVED'), n('REJECTED')],
        backgroundColor: ['#94A3B8', '#FBBF24', '#10B981', '#F43F5E'],
        borderWidth: 2, borderColor: '#ffffff', hoverOffset: 4
      }]
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: '70%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, padding: 15, font: { family: 'Anuphan' } } } } }
  });

  const planCounts = {};
  rows.filter(r => r.primary_plan).forEach(r => { planCounts[r.primary_plan] = (planCounts[r.primary_plan] || 0) + 1; });

  if (chartPlansInstance) chartPlansInstance.destroy();
  chartPlansInstance = new Chart(document.getElementById('chartPlans'), {
    type: 'bar',
    data: {
      labels: Object.keys(planCounts),
      datasets: [{ label: 'จำนวนนักเรียน', data: Object.values(planCounts), backgroundColor: Theme.rgb(500), borderRadius: 6, maxBarThickness: 60, barPercentage: 0.6 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0, font: { family: 'Anuphan' } }, grid: { color: Theme.rgb(100) } }, x: { grid: { display: false }, ticks: { font: { family: 'Anuphan' } } } } }
  });
}

function statusBadge(r) {
  const st = statusOf(r);
  let badge;
  if (st === 'APPROVED') badge = '<span class="px-2 py-1 bg-emerald-100 text-emerald-700 rounded text-xs font-bold"><i class="bx bx-check"></i> อนุมัติ</span>';
  else if (st === 'REJECTED') badge = '<span class="px-2 py-1 bg-rose-100 text-rose-700 rounded text-xs font-bold"><i class="bx bx-x"></i> ไม่อนุมัติ</span>';
  else if (st === 'PENDING') badge = '<span class="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs font-bold"><i class="bx bxs-time"></i> รอตรวจ</span>';
  else badge = '<span class="px-2 py-1 bg-slate-100 text-slate-500 rounded text-xs font-bold">ยังไม่สมัคร</span>';

  let exam = '';
  if (r.exam_result === 'PASS') exam = '<span class="block mt-1 px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[10px] font-bold">สอบผ่าน</span>';
  else if (r.exam_result === 'FAIL') exam = '<span class="block mt-1 px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-bold">สอบไม่ผ่าน</span>';
  else if (r.exam_result === 'RESERVE') exam = `<span class="block mt-1 px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-[10px] font-bold">สำรอง ${esc(r.reserve_rank || '')}</span>`;
  return badge + exam;
}

function renderTable(rows) {
  if (dtTable) { dtTable.destroy(); dtTable = null; }
  const tbody = document.getElementById('classTableBody');

  const sorted = [...rows].sort((a, b) => Number(a.room) - Number(b.room) || a._no - b._no);
  tbody.innerHTML = sorted.map(r => `
    <tr class="hover:bg-blue-50 transition-colors">
      <td class="text-center font-bold" data-order="${r._no}">${r._no}</td>
      <td class="font-mono text-gray-600 dark:text-gray-300">${esc(r.student_code)}</td>
      <td class="font-mono text-gray-600 dark:text-gray-300">${esc(r.citizen_id || '-')}</td>
      <td class="font-bold">${esc(r.full_name)}</td>
      <td class="text-center">ม.3/${esc(r.room)}</td>
      <td class="text-center" data-search="${statusOf(r)}">${statusBadge(r)}</td>
      <td>${esc(r.primary_plan || '-')}</td>
      <td>${esc(r.backup_plan || '-')}</td>
    </tr>`).join('');

  dtTable = new DataTable('#classTable', {
    pageLength: 50,
    lengthMenu: [25, 50, 100],
    order: [],   // คงลำดับ ห้อง → เลขที่
    language: {
      search: 'ค้นหา:',
      lengthMenu: 'แสดง _MENU_ รายการ',
      info: 'แสดง _START_ ถึง _END_ จาก _TOTAL_ รายการ',
      infoEmpty: 'ไม่มีรายการ',
      infoFiltered: '(กรองจากทั้งหมด _MAX_ รายการ)',
      zeroRecords: 'ไม่พบข้อมูลที่ตรงกับคำค้นหา',
      emptyTable: 'ยังไม่มีรายชื่อนักเรียนในห้องนี้',
      paginate: { previous: 'ก่อนหน้า', next: 'ถัดไป' }
    }
  });

  // ห้องเดียว → ซ่อนคอลัมน์ห้อง
  const multiRoom = new Set(rows.map(r => r.room)).size > 1;
  dtTable.column(ROOM_COL).visible(multiRoom);
  filterStatus();
}

function filterStatus() {
  if (!dtTable) return;
  const st = document.getElementById('statusFilter').value;
  dtTable.column(STATUS_COL).search(st ? '^' + st + '$' : '', { regex: true, smart: false }).draw();
}

window.addEventListener('themechange', () => { if (viewRows.length || allRows.length) renderCharts(viewRows); });
