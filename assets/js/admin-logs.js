// ============================================================
// admin-logs.js — บันทึกการใช้งาน (เฉพาะ Super Admin)
// ============================================================
const user = Auth.requireAuth(['SUPERUSER']);

// ✅ เปลี่ยนชื่อตารางให้ตรงกับฐานข้อมูล
const LOG_TABLE = 'system_logs';

// ✅ แก้ชื่อคอลัมน์ให้ตรงกับใน Supabase ของคุณ
const COL = { 
  time: 'created_at', 
  actor: 'user_name',  // <-- เปลี่ยนจาก actor เป็น user_name
  action: 'action', 
  detail: 'detail', 
  id: 'id' 
};

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let allLogs = [];
let currentPage = 1;
const PAGE_SIZE = 50;

if (user) {
  const nameEl = document.getElementById('adminName');
  if (nameEl) nameEl.textContent = user.name || user.citizen_id;
  const roleEl = document.getElementById('adminRole');
  if (roleEl) roleEl.textContent = user.role === 'SUPERUSER' ? 'Super Admin' : 'ผู้ดูแลระบบ';
  
  loadLogs();
}

async function loadLogs() {
  const tbody = document.getElementById('logsTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="5" class="text-center py-6 text-gray-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i> กำลังโหลด...</td></tr>';
  try {
    const { data, error } = await sb.from(LOG_TABLE)
      .select('*')
      .order(COL.time, { ascending: false })
      .limit(2000);
    if (error) throw error;
    allLogs = data || [];
    renderStats();
    populateActionFilter();
    renderLogs();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-rose-500">เกิดข้อผิดพลาด: ${esc(e.message)}</td></tr>`;
  }
}

function renderStats() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('statTotal', allLogs.length);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  set('statToday', allLogs.filter(l => new Date(l[COL.time]) >= today).length);
  set('statActors', new Set(allLogs.map(l => l[COL.actor]).filter(Boolean)).size);
}

function populateActionFilter() {
  const sel = document.getElementById('logActionFilter');
  if (!sel) return;
  const actions = [...new Set(allLogs.map(l => l[COL.action]).filter(Boolean))].sort();
  const current = sel.value;
  sel.innerHTML = '<option value="">ทั้งหมด</option>' +
    actions.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  sel.value = current;
}

function renderLogs() {
  const tbody = document.getElementById('logsTableBody');
  if (!tbody) return;

  const term = (document.getElementById('logSearch')?.value || '').trim().toLowerCase();
  const actionFilter = document.getElementById('logActionFilter')?.value || '';

  let rows = allLogs;
  if (term) rows = rows.filter(l =>
    String(l[COL.action] || '').toLowerCase().includes(term) ||
    String(l[COL.actor]  || '').toLowerCase().includes(term) ||
    String(l[COL.detail] || '').toLowerCase().includes(term));
  if (actionFilter) rows = rows.filter(l => l[COL.action] === actionFilter);

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-8 text-gray-400">ไม่พบบันทึก</td></tr>';
    updatePagination(0);
    return;
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);

  tbody.innerHTML = pageRows.map(l => `
    <tr class="hover:bg-gray-50 transition-colors border-b border-gray-50">
      <td class="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">${Utils.formatThaiDateTime(l[COL.time])}</td>
      <td class="px-4 py-3 font-bold text-gray-800 text-sm">${esc(l[COL.actor] || '-')}</td>
      <td class="px-4 py-3">
        <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100">${esc(l[COL.action] || '-')}</span>
      </td>
      <td class="px-4 py-3 text-gray-700 text-sm">${esc(l[COL.detail] || '-')}</td>
      <td class="px-4 py-3 text-center text-xs text-gray-400 font-mono">${esc(l[COL.id])}</td>
    </tr>`).join('');

  updatePagination(rows.length, totalPages);
}

function updatePagination(total, pages = 0) {
  const info = document.getElementById('logPageInfo');
  if (info) info.textContent = `ทั้งหมด ${total} รายการ`;
  const nav = document.getElementById('logPagination');
  if (!nav) return;
  if (pages <= 1) { nav.innerHTML = ''; return; }
  const btn = (p, label, disabled, active) =>
    `<button class="w-9 h-9 rounded-lg text-sm font-bold ${active ? 'bg-blue-600 text-white' : disabled ? 'bg-gray-100 text-gray-300 cursor-not-allowed' : 'bg-white border border-gray-300 hover:bg-gray-50 text-gray-700'}" ${disabled ? 'disabled' : ''} onclick="gotoPage(${p})">${label}</button>`;
  let h = btn(currentPage - 1, '‹', currentPage <= 1, false);
  const win = 2, start = Math.max(1, currentPage - win), end = Math.min(pages, currentPage + win);
  if (start > 1) h += btn(1, '1', false, currentPage === 1) + '<span class="px-2 text-gray-400">…</span>';
  for (let p = start; p <= end; p++) h += btn(p, p, false, p === currentPage);
  if (end < pages) h += '<span class="px-2 text-gray-400">…</span>' + btn(pages, pages, false, currentPage === pages);
  h += btn(currentPage + 1, '›', currentPage >= pages, false);
  nav.innerHTML = h;
}

function gotoPage(p) { currentPage = p; renderLogs(); }
function applyLogFilter() { currentPage = 1; renderLogs(); }
function clearLogFilters() {
  const s = document.getElementById('logSearch'); if (s) s.value = '';
  const a = document.getElementById('logActionFilter'); if (a) a.value = '';
  currentPage = 1; renderLogs();
}

function exportLogsCsv() {
  if (!allLogs.length) return Swal.fire('ไม่มีข้อมูล', 'ยังไม่มีบันทึกให้ส่งออก', 'info');
  const rows = allLogs.map(l => [l[COL.time], l[COL.actor] || '', l[COL.action] || '', l[COL.detail] || '', l[COL.id]]);
  const csv = [['วันที่', 'ผู้ใช้', 'การกระทำ', 'รายละเอียด', 'ID']]
    .concat(rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `system_logs_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click(); URL.revokeObjectURL(a.href);
}