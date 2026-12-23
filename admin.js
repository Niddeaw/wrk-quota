const user = Auth.requireAuth(['ADMIN', 'SUPERUSER']);
const isSuper = !!user && user.role === 'SUPERUSER';
let dtTable = null;
let chartStatusInstance = null;
let chartPlansInstance = null;

if (user) {
  document.getElementById('adminName').textContent = user.name;
  document.getElementById('adminRole').textContent = user.role === 'SUPERUSER' ? 'Super Admin' : 'เจ้าหน้าที่';
  loadDashboardData();
}

async function loadDashboardData() {
  try {
    // 🌟 ดึงข้อมูลใบสมัคร + ชื่อแผนหลักและแผนสำรอง (Join)
    const { data: apps, error } = await sb.from('applications')
      .select(`
        app_id, student_code, full_name, room, status, exam_result, reserve_rank,
        gpa, pdf_url, exam_room, exam_seat, created_at,
        primary_plan:study_plans!applications_primary_plan_id_fkey(name),
        backup_plan:study_plans!applications_backup_plan_id_fkey(name)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    window._apps = apps;
    updateStats(apps);
    renderCharts(apps);
    renderTable(apps);

  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

function updateStats(apps) {
  document.getElementById('statTotal').textContent = apps.length;
  document.getElementById('statApproved').textContent = apps.filter(a => a.status === 'APPROVED').length;
  document.getElementById('statPending').textContent = apps.filter(a => a.status === 'PENDING').length;
  document.getElementById('statRejected').textContent = apps.filter(a => a.status === 'REJECTED').length;
}

function renderCharts(apps) {
  const pending = apps.filter(a => a.status === 'PENDING').length;
  const approved = apps.filter(a => a.status === 'APPROVED').length;
  const rejected = apps.filter(a => a.status === 'REJECTED').length;

  if (chartStatusInstance) chartStatusInstance.destroy();
  chartStatusInstance = new Chart(document.getElementById('chartStatus'), {
    type: 'doughnut',
    data: {
      labels: ['รอตรวจสอบ', 'อนุมัติ', 'ไม่อนุมัติ'],
      datasets: [{
        data: [pending, approved, rejected],
        backgroundColor: ['#FBBF24', '#10B981', '#F43F5E'],
        borderWidth: 2, borderColor: '#ffffff', hoverOffset: 4
      }]
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: '75%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, padding: 15, font: { family: 'Anuphan' } } } } }
  });

  const planCounts = {};
  apps.forEach(a => {
    const pName = a.primary_plan?.name || 'ไม่ระบุ';
    planCounts[pName] = (planCounts[pName] || 0) + 1;
  });

  if (chartPlansInstance) chartPlansInstance.destroy();
  chartPlansInstance = new Chart(document.getElementById('chartPlans'), {
    type: 'bar',
    data: {
      labels: Object.keys(planCounts),
      datasets: [{ label: 'จำนวนผู้สมัคร', data: Object.values(planCounts), backgroundColor: Theme.rgb(500), borderRadius: 6, maxBarThickness: 60, barPercentage: 0.6 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0, font: { family: 'Anuphan' } }, grid: { color: Theme.rgb(100) } }, x: { grid: { display: false }, ticks: { font: { family: 'Anuphan' } } } } }
  });
}

function renderTable(apps) {
  if (dtTable) { dtTable.destroy(); }
  if (!isSuper) { const th = document.getElementById('thSelect'); if (th) th.remove(); }
  const chkAll = document.getElementById('chkAll'); if (chkAll) { chkAll.checked = false; chkAll.indeterminate = false; }
  const tbody = document.querySelector('#appsTable tbody');
  
  tbody.innerHTML = apps.map(a => {
    // Badge สถานะ
    let badge = '';
    if (a.status === 'APPROVED') badge = `<span class="px-2 py-1 bg-emerald-100 text-emerald-700 rounded text-xs font-bold"><i class="bx bx-check"></i> อนุมัติ</span>`;
    else if (a.status === 'REJECTED') badge = `<span class="px-2 py-1 bg-rose-100 text-rose-700 rounded text-xs font-bold"><i class="bx bx-x"></i> ไม่อนุมัติ</span>`;
    else badge = `<span class="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs font-bold"><i class="bx bxs-time"></i> รอตรวจ</span>`;

    // Badge ผลสอบ
    let examBadge = '';
    if (a.exam_result === 'PASS') examBadge = `<span class="block mt-1 px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[10px] font-bold">ผ่าน</span>`;
    else if (a.exam_result === 'FAIL') examBadge = `<span class="block mt-1 px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-bold">ไม่ผ่าน</span>`;
    else if (a.exam_result === 'RESERVE') examBadge = `<span class="block mt-1 px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-[10px] font-bold">สำรอง ${a.reserve_rank || ''}</span>`;

    const appIdEsc = Utils.escapeHtml(a.app_id);
    const pPlan = a.primary_plan?.name || '-';
    const bPlan = a.backup_plan?.name || '-';
    
    const pdfActions = a.pdf_url
      ? `<a href="${Utils.escapeHtml(a.pdf_url)}" target="_blank" rel="noopener" title="ดูไฟล์ PDF" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 transition-colors"><i class="bx bx-show"></i></a>
         <button type="button" onclick="printPdf('${appIdEsc}')" title="รีเฟรช (สร้าง PDF ใหม่)" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-600 transition-colors"><i class="bx bx-refresh"></i></button>`
      : `<button type="button" onclick="printPdf('${appIdEsc}')" title="พิมพ์ PDF" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-600 transition-colors"><i class="bx bx-printer"></i></button>`;

    // 🗑️ เฉพาะ Super Admin: Checkbox เลือกแถว + ปุ่มถังขยะ
    const selectCell = isSuper
      ? `<td class="text-center"><input type="checkbox" class="row-chk w-4 h-4 cursor-pointer" value="${appIdEsc}"></td>`
      : '';
    const trashBtn = isSuper
      ? `<button type="button" onclick="deleteApps(['${appIdEsc}'])" title="ลบใบสมัคร" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"><i class="bx bxs-trash"></i></button>`
      : '';

    return `
      <tr class="hover:bg-blue-50 transition-colors">
        ${selectCell}
        <td class="font-mono font-bold text-blue-600">${appIdEsc}</td>
        <td class="font-mono text-gray-600">${a.student_code || '-'}</td>
        <td class="font-bold">${Utils.escapeHtml(a.full_name || '')}</td>
        <td class="text-center">${a.room || '-'}</td>
        <td>${pPlan}</td>
        <td>${bPlan}</td>
        <td class="text-center font-bold">${Utils.formatGrade(a.gpa)}</td>
        <td class="text-center">
          ${badge}
          ${examBadge}
        </td>
        <td>
          <div class="flex items-center gap-1.5 flex-wrap justify-center">
            <button onclick="openModal('${appIdEsc}')" class="px-3 py-1.5 pill pill-blue transition-colors">
              <i class="bx bx-detail"></i> รายละเอียด
            </button>
            ${pdfActions}
            ${trashBtn}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  dtTable = new DataTable('#appsTable', {
    pageLength: 10,
    order: [[isSuper ? 1 : 0, 'asc']], // เรียงตามเลขสอบ (ข้ามคอลัมน์ Checkbox)
    columnDefs: [
      ...(isSuper ? [{ targets: 0, orderable: false, searchable: false }] : []), // Checkbox
      { targets: -1, orderable: false, searchable: false }                       // จัดการ
    ],
    language: {
      search: 'ค้นหา:', lengthMenu: 'แสดง _MENU_ รายการ',
      info: 'แสดง _START_ ถึง _END_ จาก _TOTAL_ รายการ', infoEmpty: 'ไม่มีรายการ',
      infoFiltered: '(กรองจาก _MAX_ รายการ)', zeroRecords: 'ไม่พบข้อมูล', emptyTable: 'ยังไม่มีข้อมูล',
      paginate: { previous: 'ก่อนหน้า', next: 'ถัดไป' }
    },
    // language: { search: "ค้นหา:", lengthMenu: "แสดง _MENU_ รายการ", info: "แสดง _START_ ถึง _END_ จาก _TOTAL_ รายการ", paginate: { previous: "ก่อนหน้า", next: "ถัดไป" } }
  });

  bindSelection();
  updateSelectionUI();
}

/* ==========================================================
   🗑️ ลบใบสมัคร (เฉพาะ Super Admin) — เลือกหลายแถว / เลือกทั้งหมด
   ========================================================== */
function allChecks(filteredOnly) {
  if (!dtTable) return $();
  const rows = filteredOnly ? dtTable.rows({ search: 'applied' }) : dtTable.rows();
  return rows.nodes().to$().find('.row-chk'); // รวมทุกหน้า (ไม่เฉพาะหน้าที่แสดง)
}

function selectedIds() {
  return allChecks(false).filter(':checked').map((_, el) => el.value).get();
}

function updateSelectionUI() {
  if (!isSuper) return;
  const ids = selectedIds();
  const btn = document.getElementById('btnBulkDelete');
  const cnt = document.getElementById('bulkCount');
  if (btn) btn.disabled = ids.length === 0;
  if (cnt) cnt.textContent = ids.length;

  const head = document.getElementById('chkAll');
  if (head) {
    const f = allChecks(true);
    const n = f.filter(':checked').length;
    head.checked = f.length > 0 && n === f.length;
    head.indeterminate = n > 0 && n < f.length;
  }
}

function bindSelection() {
  if (!isSuper) return;
  $('#appsTable tbody').off('change.sel').on('change.sel', '.row-chk', updateSelectionUI);
  $('#chkAll').off('change.sel').on('change.sel', function () {
    allChecks(true).prop('checked', this.checked); // เลือก/ยกเลิก ทุกแถวที่ตรงกับการค้นหา (ทุกหน้า)
    updateSelectionUI();
  });
  dtTable.on('search.dt', updateSelectionUI);
}

function deleteSelectedApps() {
  deleteApps(selectedIds());
}

async function deleteApps(ids) {
  if (!isSuper) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่ลบใบสมัครได้', 'error');
  if (!ids || !ids.length) return Swal.fire('แจ้งเตือน', 'กรุณาเลือกรายการที่ต้องการลบ', 'warning');

  const multi = ids.length > 1;
  const list = (window._apps || []).filter(a => ids.includes(a.app_id));
  const preview = list.slice(0, 5)
    .map(a => `• ${Utils.escapeHtml(a.app_id)} — ${Utils.escapeHtml(a.full_name || '-')}`).join('<br>');
  const more = list.length > 5 ? `<br>...และอีก ${list.length - 5} รายการ` : '';

  const r = await Swal.fire({
    icon: 'warning',
    title: multi ? `ลบใบสมัคร ${ids.length} รายการ?` : 'ลบใบสมัคร?',
    html: `<div style="text-align:left;font-size:14px;line-height:1.7">${preview}${more}
      <p style="color:#e11d48;font-size:12px;margin-top:10px">ข้อมูลจะถูกลบถาวรและไม่สามารถกู้คืนได้</p></div>`,
    input: multi ? 'text' : undefined,
    inputPlaceholder: multi ? 'พิมพ์ "ลบ" เพื่อยืนยัน' : undefined,
    inputValidator: multi ? (v) => (v.trim() === 'ลบ' ? null : 'กรุณาพิมพ์คำว่า "ลบ" ให้ถูกต้อง') : undefined,
    showCancelButton: true,
    confirmButtonColor: '#e11d48',
    confirmButtonText: '<i class="bx bxs-trash"></i> ลบถาวร',
    cancelButtonText: 'ยกเลิก'
  });
  if (!r.isConfirmed) return;

  Swal.fire({ title: 'กำลังลบข้อมูล...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  try {
    let deleted = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { data, error } = await sb.from('applications').delete().in('app_id', chunk).select('app_id');
      if (error) throw error;
      deleted += (data || []).length;
    }
    if (deleted === 0) throw new Error('ไม่สามารถลบได้ (อาจไม่มีสิทธิ์ลบในฐานข้อมูล — ตรวจสอบนโยบาย RLS)');

    await Utils.logAction('ลบใบสมัคร', user.name,
      multi ? `ลบ ${deleted} รายการ: ${ids.slice(0, 20).join(', ')}${ids.length > 20 ? ' ...' : ''}` : `ลบ: ${ids[0]}`);
    await Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', text: `ลบใบสมัครแล้ว ${deleted} รายการ`, timer: 1500, showConfirmButton: false });
    loadDashboardData();
  } catch (err) {
    console.error(err);
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

/* ==========================================================
   ระบบส่งออก Excel (Export)
   ========================================================== */
async function exportDataToExcel() {
  try { await Utils.loadXLSX(); } catch (e) { return Swal.fire('ผิดพลาด', e.message, 'error'); }
  if (!window._apps || window._apps.length === 0) {
    return Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลสำหรับส่งออก', 'warning');
  }

  // แปลงข้อมูลให้อยู่ในรูปแบบที่อ่านง่าย
  const exportData = window._apps.map(a => ({
    'เลขสอบ': a.app_id || '',
    'เลขประจำตัวนักเรียน': a.student_code || '',
    'ชื่อ-สกุล': a.full_name || '',
    'ห้องเรียน': a.room || '',
    'แผนการเรียนหลัก': a.primary_plan?.name || '',
    'แผนการเรียนสำรอง': a.backup_plan?.name || '',
    'GPA': a.gpa || '',
    'สถานะการสมัคร': a.status === 'APPROVED' ? 'อนุมัติ' : a.status === 'REJECTED' ? 'ไม่อนุมัติ' : 'รอตรวจ',
    'ผลการสอบ': a.exam_result === 'PASS' ? 'ผ่าน' : a.exam_result === 'FAIL' ? 'ไม่ผ่าน' : a.exam_result === 'RESERVE' ? 'สำรอง' : 'รอประกาศ',
    'ลำดับสำรอง': a.reserve_rank || '',
    'ห้องสอบ': a.exam_room || '',
    'ที่นั่งสอบ': a.exam_seat || ''
  }));

  const ws = XLSX.utils.json_to_sheet(exportData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "รายชื่อผู้สมัคร");
  
  // ปรับความกว้างคอลัมน์
  ws['!cols'] = [
    { wch: 15 }, { wch: 15 }, { wch: 25 }, { wch: 10 }, { wch: 25 }, { wch: 25 }, { wch: 8 }, { wch: 15 }, { wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 10 }
  ];

  XLSX.writeFile(wb, `ข้อมูลผู้สมัคร_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/* ==========================================================
   ระบบนำเข้าผลสอบ Excel (Import)
   ========================================================== */
async function handleImportExamFile(input) {
  const file = input.files[0];
  if (!file) return;

  const fileReader = new FileReader();
  fileReader.onload = async (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      await Utils.loadXLSX();
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const json = XLSX.utils.sheet_to_json(worksheet);

      if (json.length === 0) throw new Error('ไม่พบข้อมูลในไฟล์ Excel');

      // ยืนยันการนำเข้า
      const confirm = await Swal.fire({
        icon: 'question',
        title: 'ยืนยันการนำเข้าผลสอบ',
        text: `พบข้อมูลทั้งหมด ${json.length} แถว ระบบจะจับคู่ด้วย "เลขประจำตัวนักเรียน" (หากไม่พบจะข้าม)`,
        showCancelButton: true,
        confirmButtonText: 'เริ่มนำเข้า',
        cancelButtonText: 'ยกเลิก'
      });

      if (!confirm.isConfirmed) return;

      Swal.fire({ title: 'กำลังนำเข้าข้อมูล...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

      let successCount = 0;
      let skipCount = 0;

      const importRow = async (row) => {
        // ค้นหาคีย์ที่ยืดหยุ่น (รองรับหัวตารางที่อาจมีช่องว่างหรือชื่อต่างกัน)
        const studentCode = String(row['เลขประจำตัวนักเรียน'] || row['student_code'] || row['รหัสนักเรียน'] || '').trim();
        if (!studentCode) { skipCount++; return; }

        let rawResult = String(row['ผลการสอบ'] || row['exam_result'] || '').trim();
        let result = null;
        if (rawResult === 'ผ่าน' || rawResult.toUpperCase() === 'PASS') result = 'PASS';
        else if (rawResult === 'ไม่ผ่าน' || rawResult.toUpperCase() === 'FAIL') result = 'FAIL';
        else if (rawResult === 'สำรอง' || rawResult.toUpperCase() === 'RESERVE') result = 'RESERVE';

        if (!result) { skipCount++; return; } // ถ้าไม่มีผลสอบที่ถูกต้องให้ข้าม

        const rankRaw = row['ลำดับสำรอง'] || row['reserve_rank'] || row['ลำดับ'];
        const reserveRank = (result === 'RESERVE' && rankRaw) ? parseInt(rankRaw) : null;

        // อัปเดตลง Supabase (จับคู่ด้วย student_code)
        const { error } = await sb.from('applications')
          .update({ exam_result: result, reserve_rank: reserveRank })
          .eq('student_code', studentCode);

        if (error) {
          console.warn(`Failed to update student ${studentCode}:`, error.message);
          skipCount++;
        } else {
          successCount++;
        }
      };
      // รหัสนักเรียนซ้ำในไฟล์: รอบเดียวกันจะไม่ทับลำดับกัน
      const byCode = new Map();
      json.forEach((row, i) => {
        const code = String(row['เลขประจำตัวนักเรียน'] || row['student_code'] || row['รหัสนักเรียน'] || '').trim() || `#${i}`;
        byCode.set(code, [...(byCode.get(code) || []), row]);
      });
      const groups = [...byCode.values()];
      for (let i = 0; i < groups.length; i += 10) {
        await Promise.all(groups.slice(i, i + 10).map(async g => { for (const row of g) await importRow(row); }));
      }

      input.value = ''; // Reset input
      Swal.fire({
        icon: 'success',
        title: 'นำเข้าข้อมูลเสร็จสิ้น',
        html: `อัปเดตสำเร็จ: <b>${successCount}</b> รายการ<br>ข้าม/ไม่พบรหัส: <b>${skipCount}</b> รายการ`,
        confirmButtonText: 'ตกลง'
      });

      loadDashboardData(); // รีเฟรชตาราง

    } catch (err) {
      input.value = '';
      console.error(err);
      Swal.fire('ผิดพลาด', 'ไม่สามารถอ่านไฟล์ได้: ' + err.message, 'error');
    }
  };
  fileReader.readAsArrayBuffer(file);
}

/* ==========================================================
   Modal & อื่นๆ (คงเดิม)
   ========================================================== */
async function openModal(appId) {
  if (typeof appId === 'object' && appId !== null) appId = appId.app_id || appId.id;

  document.getElementById('appModal').classList.remove('hidden');
  document.getElementById('modalTitle').textContent = `รายละเอียดใบสมัคร: ${appId}`;
  document.getElementById('modalBody').innerHTML = '<div class="text-center py-10"><i class="bx bx-loader-alt bx-spin text-4xl text-blue-500"></i><p class="mt-2 text-gray-500">กำลังโหลดข้อมูล...</p></div>';

  try {
    const [
      { data: app, error }, { data: plans }, { data: jobs }, { data: disabilities }
    ] = await Promise.all([
      sb.from('applications').select('*').eq('app_id', appId).single(),
      sb.from('study_plans').select('id, name'),
      sb.from('settings').select('value, label').eq('category', 'job'),
      sb.from('settings').select('value, label').eq('category', 'disability'),
    ]);
    if (error) throw error;

    const planOptions = (plans || []).map(p => `<option value="${p.id}" ${app.primary_plan_id === p.id ? 'selected' : ''}>${p.name}</option>`).join('');
    const backupOptions = `<option value="">-- ไม่มี --</option>` + (plans || []).map(p => `<option value="${p.id}" ${app.backup_plan_id === p.id ? 'selected' : ''}>${p.name}</option>`).join('');
    const jobOptions = (jobs || []).map(j => `<option value="${j.value}">${j.label || j.value}</option>`).join('');
    const disOptions = (disabilities || []).map(d => `<option value="${d.value}">${d.label || d.value}</option>`).join('');

    const html = `
      <form id="adminEditForm" class="space-y-8">
        <input type="hidden" id="edit_app_id" value="${app.app_id}">
        <!-- ... เนื้อหาฟอร์ม Modal เหมือนเดิมเป๊ะๆ ... -->
        <!-- (คัดลอกส่วน html ในฟังก์ชัน openModal ของเดิมมาวางตรงนี้) -->
        
        <div class="bg-gray-50 dark:bg-gray-900/50 p-5 rounded-2xl border border-gray-100 dark:border-gray-700">
          <h4 class="font-bold text-blue-700 dark:text-blue-400 mb-4 border-b pb-2"><i class="bx bxs-user-detail mr-2"></i>ข้อมูลส่วนตัวนักเรียน</h4>
          <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div><label class="block text-xs font-bold mb-1">ชื่อ-นามสกุล</label><input type="text" id="edit_full_name" value="${app.full_name || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">ห้องเรียน</label><input type="text" id="edit_room" value="${app.room || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">เลขบัตรประชาชน</label><input type="text" id="edit_citizen_id" value="${app.citizen_id || ''}" readonly class="w-full px-3 py-2 rounded-lg border bg-gray-100 cursor-not-allowed"></div>
            <div><label class="block text-xs font-bold mb-1">เบอร์โทรศัพท์</label><input type="text" id="edit_student_phone" value="${app.student_phone || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">เชื้อชาติ</label><input type="text" id="edit_race" value="${app.race || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">สัญชาติ</label><input type="text" id="edit_nationality" value="${app.nationality || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">ศาสนา</label><input type="text" id="edit_religion" value="${app.religion || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">ความพิการ</label><select id="edit_disability" class="w-full px-3 py-2 rounded-lg border"><option value="">-- ไม่ระบุ --</option>${disOptions}</select></div>
          </div>
        </div>
        <div class="bg-gray-50 dark:bg-gray-900/50 p-5 rounded-2xl border border-gray-100 dark:border-gray-700">
          <h4 class="font-bold text-blue-700 dark:text-blue-400 mb-4 border-b pb-2"><i class="bx bxs-home mr-2"></i>ที่อยู่ตามทะเบียนบ้าน</h4>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div><label class="block text-xs font-bold mb-1">เลขที่</label><input type="text" id="edit_house_no" value="${app.address_house_no || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">หมู่</label><input type="text" id="edit_moo" value="${app.moo || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div class="md:col-span-2"><label class="block text-xs font-bold mb-1">ถนน/ซอย</label><input type="text" id="edit_street" value="${app.address_street || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">ตำบล</label><input type="text" id="edit_district" value="${app.address_district || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">อำเภอ</label><input type="text" id="edit_amphoe" value="${app.address_amphoe || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">จังหวัด</label><input type="text" id="edit_province" value="${app.address_province || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
            <div><label class="block text-xs font-bold mb-1">รหัสไปรษณีย์</label><input type="text" id="edit_zipcode" value="${app.address_zipcode || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="bg-gray-50 dark:bg-gray-900/50 p-5 rounded-2xl border border-gray-100 dark:border-gray-700">
            <h4 class="font-bold text-blue-700 dark:text-blue-400 mb-4 border-b pb-2"><i class="bx bxs-group mr-2"></i>ข้อมูลครอบครัว</h4>
            <div class="space-y-4">
              <div class="grid grid-cols-3 gap-2">
                <div class="col-span-3"><label class="block text-xs font-bold mb-1">ชื่อบิดา</label><input type="text" id="edit_father_name" value="${app.father_name || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
                <div class="col-span-2"><label class="block text-xs font-bold mb-1">อาชีพ</label><select id="edit_father_job" class="w-full px-3 py-2 rounded-lg border"><option value="">-- เลือก --</option>${jobOptions}</select></div>
                <div><label class="block text-xs font-bold mb-1">โทร</label><input type="text" id="edit_father_phone" value="${app.father_phone || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
              </div>
              <div class="grid grid-cols-3 gap-2 pt-3 border-t">
                <div class="col-span-3"><label class="block text-xs font-bold mb-1">ชื่อมารดา</label><input type="text" id="edit_mother_name" value="${app.mother_name || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
                <div class="col-span-2"><label class="block text-xs font-bold mb-1">อาชีพ</label><select id="edit_mother_job" class="w-full px-3 py-2 rounded-lg border"><option value="">-- เลือก --</option>${jobOptions}</select></div>
                <div><label class="block text-xs font-bold mb-1">โทร</label><input type="text" id="edit_mother_phone" value="${app.mother_phone || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
              </div>
              <div class="grid grid-cols-3 gap-2 pt-3 border-t">
                <div class="col-span-3"><label class="block text-xs font-bold mb-1">ชื่อผู้ปกครอง</label><input type="text" id="edit_guardian_name" value="${app.guardian_name || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
                <div class="col-span-2"><label class="block text-xs font-bold mb-1">อาชีพ</label><select id="edit_guardian_job" class="w-full px-3 py-2 rounded-lg border"><option value="">-- เลือก --</option>${jobOptions}</select></div>
                <div><label class="block text-xs font-bold mb-1">โทร</label><input type="text" id="edit_guardian_phone" value="${app.guardian_phone || ''}" class="w-full px-3 py-2 rounded-lg border"></div>
              </div>
            </div>
          </div>
          <div class="bg-gray-50 dark:bg-gray-900/50 p-5 rounded-2xl border border-gray-100 dark:border-gray-700">
            <h4 class="font-bold text-blue-700 dark:text-blue-400 mb-4 border-b pb-2"><i class="bx bxs-bookmark mr-2"></i>แผนการเรียน & รูปภาพ</h4>
            <div class="space-y-4">
              <div><label class="block text-xs font-bold mb-1">แผนการเรียนหลัก</label><select id="edit_primary_plan" class="w-full px-3 py-2 rounded-lg border">${planOptions}</select></div>
              <div><label class="block text-xs font-bold mb-1">แผนการเรียนสำรอง</label><select id="edit_backup_plan" class="w-full px-3 py-2 rounded-lg border">${backupOptions}</select></div>
              <div class="mt-4">
                <label class="block text-xs font-bold mb-1">รูปถ่ายนักเรียน</label>
                ${app.photo_url ? `<a href="${app.photo_url}" target="_blank"><img src="${app.photo_url}" class="h-32 rounded-lg border object-cover mt-1 hover:opacity-80 transition-opacity"></a>` : '<p class="text-gray-400 italic mt-2">ไม่มีรูปถ่าย</p>'}
              </div>
            </div>
          </div>
        </div>
        <div class="bg-amber-50 dark:bg-amber-900/20 p-5 rounded-2xl border-2 border-amber-200 dark:border-amber-800">
          <h4 class="font-bold text-amber-800 dark:text-amber-400 mb-4 border-b border-amber-200 pb-2"><i class="bx bxs-shield-alt-2 mr-2"></i>การจัดการของเจ้าหน้าที่ (สถานะ, การสอบ, ประกาศผล)</h4>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label class="block text-xs font-bold text-amber-800 mb-1">สถานะการรับสมัคร</label>
              <select id="edit_status" onchange="toggleRejectReason()" class="w-full px-3 py-2 rounded-lg border-amber-300 font-bold">
                <option value="PENDING" ${app.status === 'PENDING' ? 'selected' : ''}>⏳ รอตรวจสอบเอกสาร</option>
                <option value="APPROVED" ${app.status === 'APPROVED' ? 'selected' : ''}>✅ เอกสารถูกต้อง (อนุมัติ)</option>
                <option value="REJECTED" ${app.status === 'REJECTED' ? 'selected' : ''}>❌ เอกสารไม่ถูกต้อง (ไม่อนุมัติ)</option>
              </select>
            </div>
            <div><label class="block text-xs font-bold text-amber-800 mb-1">ห้องสอบ</label><input type="text" id="edit_exam_room" value="${app.exam_room || ''}" class="w-full px-3 py-2 rounded-lg border-amber-300"></div>
            <div><label class="block text-xs font-bold text-amber-800 mb-1">ลำดับที่นั่งสอบ</label><input type="text" id="edit_exam_seat" value="${app.exam_seat || ''}" class="w-full px-3 py-2 rounded-lg border-amber-300"></div>
          </div>
          <div id="rejectReasonBox" class="${app.status === 'REJECTED' ? '' : 'hidden'} mb-4">
            <label class="block text-xs font-bold text-rose-700 dark:text-rose-400 mb-1">เหตุผลที่ไม่อนุมัติเอกสาร <span class="text-rose-500">*</span></label>
            <textarea id="edit_reject_reason" rows="2" class="w-full px-3 py-2 rounded-lg border-rose-300 focus:ring-rose-500">${app.reject_reason || ''}</textarea>
          </div>
          <div class="bg-white dark:bg-gray-800 p-4 rounded-xl border border-amber-100 mt-4">
            <label class="block text-sm font-bold text-blue-700 dark:text-blue-400 mb-3"><i class="bx bx-award mr-1"></i> ประกาศผลการสอบ</label>
            <div class="flex flex-col md:flex-row gap-4 items-end">
              <div class="flex-1">
                <select id="edit_exam_result" onchange="toggleReserveRank()" class="w-full px-3 py-2 rounded-lg border font-bold text-blue-800">
                  <option value="" ${!app.exam_result ? 'selected' : ''}>⏳ รอประกาศผล</option>
                  <option value="PASS" ${app.exam_result === 'PASS' ? 'selected' : ''}>✅ ผ่านการคัดเลือก</option>
                  <option value="FAIL" ${app.exam_result === 'FAIL' ? 'selected' : ''}>❌ ไม่ผ่านการคัดเลือก</option>
                  <option value="RESERVE" ${app.exam_result === 'RESERVE' ? 'selected' : ''}>⏰ เป็นตัวสำรอง (ลำดับที่)</option>
                </select>
              </div>
              <div id="reserveRankBox" class="flex-1 ${app.exam_result === 'RESERVE' ? '' : 'hidden'}">
                <label class="block text-xs font-bold text-amber-700 mb-1">ลำดับสำรองที่</label>
                <input type="number" id="edit_reserve_rank" value="${app.reserve_rank || ''}" min="1" class="w-full px-3 py-2 rounded-lg border-amber-300">
              </div>
            </div>
          </div>
        </div>
      </form>
    `;

    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('edit_disability').value = app.disability || '';
    document.getElementById('edit_father_job').value = app.father_job || '';
    document.getElementById('edit_mother_job').value = app.mother_job || '';
    document.getElementById('edit_guardian_job').value = app.guardian_job || '';
    toggleRejectReason();
    toggleReserveRank();

  } catch (err) {
    console.error(err);
    document.getElementById('modalBody').innerHTML = `<div class="text-center py-10 text-rose-500"><i class="bx bxs-error-circle text-4xl mb-2"></i><p>ไม่สามารถโหลดข้อมูลได้: ${err.message}</p></div>`;
  }
}

function toggleRejectReason() {
  const status = document.getElementById('edit_status').value;
  document.getElementById('rejectReasonBox').classList.toggle('hidden', status !== 'REJECTED');
}

function toggleReserveRank() {
  const result = document.getElementById('edit_exam_result').value;
  const box = document.getElementById('reserveRankBox');
  if (result === 'RESERVE') {
    box.classList.remove('hidden');
    document.getElementById('edit_reserve_rank').focus();
  } else {
    box.classList.add('hidden');
    document.getElementById('edit_reserve_rank').value = '';
  }
}

async function saveAdminChanges() {
  const appId = document.getElementById('edit_app_id').value;
  const status = document.getElementById('edit_status').value;
  const rejectReason = document.getElementById('edit_reject_reason').value.trim();
  const examResult = document.getElementById('edit_exam_result').value;
  const reserveRank = document.getElementById('edit_reserve_rank').value;

  if (status === 'REJECTED' && !rejectReason) return Swal.fire('แจ้งเตือน', 'กรุณาระบุเหตุผลที่ไม่อนุมัติเอกสาร', 'warning');
  if (examResult === 'RESERVE' && !reserveRank) return Swal.fire('แจ้งเตือน', 'กรุณาระบุลำดับที่สำรอง', 'warning');

  const payload = {
    full_name: document.getElementById('edit_full_name').value.trim(),
    room: document.getElementById('edit_room').value.trim(),
    student_phone: document.getElementById('edit_student_phone').value.trim(),
    race: document.getElementById('edit_race').value.trim(),
    nationality: document.getElementById('edit_nationality').value.trim(),
    religion: document.getElementById('edit_religion').value.trim(),
    disability: document.getElementById('edit_disability').value,
    address_house_no: document.getElementById('edit_house_no').value.trim(),
    moo: document.getElementById('edit_moo').value.trim(),
    address_street: document.getElementById('edit_street').value.trim(),
    address_district: document.getElementById('edit_district').value.trim(),
    address_amphoe: document.getElementById('edit_amphoe').value.trim(),
    address_province: document.getElementById('edit_province').value.trim(),
    address_zipcode: document.getElementById('edit_zipcode').value.trim(),
    father_name: document.getElementById('edit_father_name').value.trim(),
    father_job: document.getElementById('edit_father_job').value,
    father_phone: document.getElementById('edit_father_phone').value.trim(),
    mother_name: document.getElementById('edit_mother_name').value.trim(),
    mother_job: document.getElementById('edit_mother_job').value,
    mother_phone: document.getElementById('edit_mother_phone').value.trim(),
    guardian_name: document.getElementById('edit_guardian_name').value.trim(),
    guardian_job: document.getElementById('edit_guardian_job').value,
    guardian_phone: document.getElementById('edit_guardian_phone').value.trim(),
    primary_plan_id: document.getElementById('edit_primary_plan').value,
    backup_plan_id: document.getElementById('edit_backup_plan').value || null,
    status: status,
    reject_reason: status === 'REJECTED' ? rejectReason : null,
    exam_room: document.getElementById('edit_exam_room').value.trim(),
    exam_seat: document.getElementById('edit_exam_seat').value.trim(),
    exam_result: examResult || null,
    reserve_rank: examResult === 'RESERVE' ? parseInt(reserveRank) : null
  };

  const btn = document.getElementById('btnSaveAdmin');
  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="bx bx-loader-alt bx-spin mr-1"></i> กำลังบันทึก...';

  try {
    const { error } = await sb.from('applications').update(payload).eq('app_id', appId);
    if (error) throw error;

    await Utils.logAction('แอดมินแก้ไขข้อมูล/ประกาศผล', Auth.getUser().name, `อัปเดตใบสมัคร: ${appId}`);
    Swal.fire({ icon: 'success', title: 'บันทึกข้อมูลสำเร็จ', timer: 1500, showConfirmButton: false });
    closeModal();
    loadDashboardData();

  } catch (err) {
    console.error(err);
    Swal.fire('ผิดพลาด', err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalText;
  }
}

function closeModal() {
  document.getElementById('appModal').classList.add('hidden');
  document.getElementById('appModal').classList.remove('flex');
}

function printPdf(appId) {
  const w = window.open('print.html?id=' + encodeURIComponent(appId), '_blank');
  if (!w) return Swal.fire('ถูกบล็อก', 'เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up', 'warning');
  window.addEventListener('focus', () => setTimeout(loadDashboardData, 800), { once: true });
}

window.addEventListener('themechange', () => { if (window._apps) renderCharts(window._apps); });