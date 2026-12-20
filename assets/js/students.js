const user = Auth.requireAuth(['SUPERUSER']);
let allStudents = [];
let dtTable = null;
const STATUS_COL = 14; // ลำดับคอลัมน์ 'สถานะ' (นับจาก 0)

if (user) {
  document.getElementById('adminName').textContent = user.name;
  document.getElementById('adminRole').textContent = 'Super Admin';
  loadStudents();
}

async function loadStudents() {
  const tbody = document.getElementById('studentsTableBody');
  try {
    const { data, error } = await sb.from('students').select('*').order('student_code');
    if (error) throw error;
    allStudents = data || [];
    renderTable(allStudents);
  } catch (e) {
    if (dtTable) { dtTable.destroy(); dtTable = null; }
    tbody.innerHTML = `<tr><td colspan="16" class="text-center py-6 text-rose-500">โหลดข้อมูลไม่สำเร็จ: ${Utils.escapeHtml(e.message)}</td></tr>`;
  }
}

function renderTable(data) {
  const tbody = document.getElementById('studentsTableBody');
  if (dtTable) { dtTable.destroy(); dtTable = null; }

  const esc = Utils.escapeHtml;
  tbody.innerHTML = data.map(s => {
    const isBlocked = s.apply_status === 'BLOCK';
    const statusBadge = isBlocked
      ? `<span class="px-2 py-1 bg-rose-100 text-rose-700 rounded text-xs font-bold" title="${esc(s.apply_block_reason || '')}">❌ ห้ามสมัคร</span>`
      : `<span class="px-2 py-1 bg-emerald-100 text-emerald-700 rounded text-xs font-bold">✅ สมัครได้</span>`;
    const num = v => (v == null || v === '' || isNaN(Number(v))) ? -1 : Number(v);

    return `
      <tr class="hover:bg-blue-50 transition-colors">
        <td class="px-4 py-3 font-mono text-gray-600">${esc(s.student_code)}</td>
        <td class="px-4 py-3 font-bold">${esc(s.full_name)}</td>
        <td class="px-4 py-3 font-mono text-gray-600">${esc(s.citizen_id || '-')}</td>
        <td class="px-4 py-3 text-center">${esc(s.room ?? '-')}</td>
        <td class="px-4 py-3 text-center font-bold text-blue-600" data-order="${num(s.gpa)}">${Utils.formatGrade(s.gpa)}</td>
        ${['score_math','score_science','score_computer','score_social','score_pe','score_art','score_career','score_chinese','score_english']
          .map(k => `<td class="px-4 py-3 text-center" data-order="${num(s[k])}">${Utils.formatGrade(s[k])}</td>`).join('')}
        <td class="px-4 py-3 text-center sticky-status" data-search="${isBlocked ? 'BLOCK' : 'ALLOW'}" data-order="${isBlocked ? 1 : 0}">${statusBadge}</td>
        <td class="px-4 py-3 text-center sticky-action">
          <button onclick="openEditById('${esc(s.id)}')" class="px-3 py-1 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded text-xs font-bold transition-colors">
            <i class="bx bxs-pencil"></i> แก้ไข
          </button>
        </td>
      </tr>
    `;
  }).join('');

  dtTable = new DataTable('#studentsTable', {
    pageLength: 10,
    lengthMenu: [10, 25, 50, 100],
    order: [[0, 'asc']],
    columnDefs: [{ targets: -1, orderable: false, searchable: false }],
    layout: { topStart: 'pageLength', topEnd: null, bottomStart: 'info', bottomEnd: 'paging' }, // ซ่อนช่องค้นหาเดิมของ DataTables (ใช้ช่องค้นหาด้านบนแทน)
    language: {
      lengthMenu: 'แสดง _MENU_ รายการ',
      info: 'แสดง _START_ ถึง _END_ จาก _TOTAL_ รายการ',
      infoEmpty: 'ไม่มีรายการ',
      infoFiltered: '(กรองจากทั้งหมด _MAX_ รายการ)',
      zeroRecords: 'ไม่พบข้อมูลที่ตรงกับคำค้นหา',
      emptyTable: 'ยังไม่มีข้อมูลนักเรียน (กรุณานำเข้าไฟล์)',
      paginate: { previous: 'ก่อนหน้า', next: 'ถัดไป' }
    }
  });
  filterTable(); // คงคำค้นหา/ตัวกรองเดิมไว้หลังโหลดข้อมูลใหม่
}

function filterTable() {
  if (!dtTable) return;
  const q = document.getElementById('searchInput').value.trim();
  const st = document.getElementById('statusFilter').value;
  dtTable.column(STATUS_COL).search(st ? '^' + st + '$' : '', { regex: true, smart: false });
  dtTable.search(q).draw();
}

// ==========================================
// EXPORT EXCEL (ตามผลการค้นหา/ตัวกรอง และลำดับที่แสดงอยู่ในตาราง — ทุกหน้า)
// ==========================================
function exportStudentsToExcel() {
  if (!dtTable || !allStudents.length) return Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลสำหรับส่งออก', 'warning');

  const byCode = new Map(allStudents.map(s => [String(s.student_code), s]));
  const nodes = dtTable.rows({ search: 'applied', order: 'current' }).nodes().toArray();
  const list = nodes
    .map(tr => byCode.get(tr.cells[0].textContent.trim()))
    .filter(Boolean);
  if (!list.length) return Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลสำหรับส่งออก', 'warning');

  const g = v => (v == null || v === '' || isNaN(Number(v))) ? '' : Number(v);
  const data = list.map(s => ({
    'รหัสนักเรียน': s.student_code || '',
    'ชื่อ-สกุล': s.full_name || '',
    'เลขประจำตัวประชาชน': s.citizen_id || '',
    'ห้อง': s.room ?? '',
    'GPA': g(s.gpa),
    'คณิตศาสตร์': g(s.score_math),
    'วิทยาศาสตร์': g(s.score_science),
    'คอมพิวเตอร์': g(s.score_computer),
    'สังคมศึกษาฯ': g(s.score_social),
    'สุขศึกษาฯ': g(s.score_pe),
    'ศิลปะ': g(s.score_art),
    'การงานอาชีพ': g(s.score_career),
    'ภาษาจีน': g(s.score_chinese),
    'ภาษาอังกฤษ': g(s.score_english),
    'สถานะการสมัคร': s.apply_status === 'BLOCK' ? 'ห้ามสมัคร' : 'สมัครได้',
    'เหตุผลที่ห้ามสมัคร': s.apply_block_reason || ''
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 18 }, { wch: 7 }, ...Array(10).fill({ wch: 11 }), { wch: 14 }, { wch: 28 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'รายชื่อนักเรียน ม.3');
  XLSX.writeFile(wb, `รายชื่อนักเรียน_ม3_${new Date().toISOString().slice(0, 10)}.xlsx`);
  Utils.logAction('ส่งออกรายชื่อนักเรียน', user.name, `ส่งออก ${list.length} รายการ`);
}

function openEditById(id) {
  const s = allStudents.find(x => String(x.id) === String(id));
  if (s) openEditModal(s);
}

// ==========================================
// IMPORT EXCEL / CSV
// ==========================================
async function handleImportFile(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;

  Swal.fire({ title: 'กำลังอ่านไฟล์...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
    
    if (rows.length < 2) throw new Error('ไม่พบข้อมูลในไฟล์');

    // Mapping คอลัมน์ (ลำดับตาม Template)
    // 0: เลขประจำตัว(5), 1: เลขบัตร(13), 2: ห้อง, 3: ชื่อ-สกุล, 4: เชื้อชาติ, 5: สัญชาติ, 6: ศาสนา, 7: โทร, 8: ความพิการ,
    // 9: บ้านเลขที่, 10: หมู่, 11: ตำบล, 12: อำเภอ, 13: จังหวัด, 14: รหัสไปรษณีย์,
    // 15: ชื่อบิดา, 16: อาชีพบิดา, 17: โทรบิดา, 18: ชื่อมารดา, 19: อาชีพมารดา, 20: โทรมารดา,
    // 21: ผู้ปกครอง, 22: อาชีพผู้ปกครอง, 23: โทรผู้ปกครอง, 24: ความเกี่ยวข้อง,
    // 25: GPA, 26: คณิต, 27: วิทย์, 28: คอม, 29: สังคม, 30: พละ, 31: ศิลปะ, 32: การงาน, 33: จีน, 34: อังกฤษ,
    // 35: แผนหลัก, 36: แผนสำรอง, 37: PDF URL, 38: สถานะ, 39: เหตุผลห้าม
    
    const plans = await Utils.getStudyPlans();
    const findPlanId = (name) => plans.find(p => p.name === name || p.code === name)?.id || null;

    const toInsert = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r[0] || !r[1]) continue; // ข้ามแถวว่าง

      toInsert.push({
        student_code: String(r[0]).trim(),
        citizen_id: String(r[1]).trim(),
        room: parseInt(r[2]) || null,
        full_name: String(r[3]).trim(),
        ethnicity: r[4], nationality: r[5], religion: r[6], phone: r[7], disability_type: r[8],
        house_no: r[9], moo: r[10], subdistrict: r[11], district: r[12], province: r[13], postal_code: r[14],
        father_name: r[15], father_job: r[16], father_phone: r[17],
        mother_name: r[18], mother_job: r[19], mother_phone: r[20],
        guardian_name: r[21], guardian_job: r[22], guardian_phone: r[23], guardian_relation: r[24],
        gpa: parseFloat(r[25]) || null,
        score_math: parseFloat(r[26]) || null, score_science: parseFloat(r[27]) || null,
        score_computer: parseFloat(r[28]) || null, score_social: parseFloat(r[29]) || null,
        score_pe: parseFloat(r[30]) || null, score_art: parseFloat(r[31]) || null,
        score_career: parseFloat(r[32]) || null, score_chinese: parseFloat(r[33]) || null,
        score_english: parseFloat(r[34]) || null,
        primary_plan_id: findPlanId(String(r[35]).trim()),
        backup_plan_id: findPlanId(String(r[36]).trim()),
        pdf_url: r[37],
        apply_status: r[38] === 'ห้ามสมัคร' || r[38] === 'BLOCK' ? 'BLOCK' : 'ALLOW',
        apply_block_reason: r[39] || null,
        ...(r[40] ? { class_no: parseInt(r[40]) || null } : {})   // คอลัมน์ที่ 41: เลขที่ในห้อง (ไม่บังคับ)
      });
    }

    if (!toInsert.length) throw new Error('ไม่พบข้อมูลที่ถูกต้อง');

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้า',
      html: `พบข้อมูลนักเรียน <b>${toInsert.length}</b> รายการ<br><span class="text-xs text-rose-500">* หากมีรหัสซ้ำ ระบบจะอัปเดตข้อมูลเดิมทับ</span>`,
      showCancelButton: true,
      confirmButtonText: 'นำเข้าข้อมูล',
      confirmButtonColor: '#2563eb'
    });
    if (!confirm.isConfirmed) return;

    Swal.fire({ title: 'กำลังนำเข้า...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const { error } = await sb.from('students').upsert(toInsert, { onConflict: 'student_code' });
    if (error) throw error;

    await Utils.logAction('นำเข้ารายชื่อนักเรียน', user.name, `เพิ่ม/อัปเดต ${toInsert.length} รายการ`);
    Swal.fire('สำเร็จ', `นำเข้าข้อมูลนักเรียนจำนวน ${toInsert.length} รายการ`, 'success');
    loadStudents();

  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

function downloadStudentTemplate() {
  const headers = [
    'เลขประจำตัว(5)', 'เลขบัตร(13)', 'ห้อง', 'ชื่อ-สกุล', 'เชื้อชาติ', 'สัญชาติ', 'ศาสนา', 'โทรศัพท์', 'ความพิการ(1-9)',
    'บ้านเลขที่', 'หมู่', 'ตำบล', 'อำเภอ', 'จังหวัด', 'รหัสไปรษณีย์',
    'ชื่อบิดา', 'อาชีพบิดา', 'โทรบิดา', 'ชื่อมารดา', 'อาชีพมารดา', 'โทรมารดา',
    'ผู้ปกครอง', 'อาชีพผู้ปกครอง', 'โทรผู้ปกครอง', 'ความเกี่ยวข้อง',
    'GPA', 'คณิตศาสตร์', 'วิทยาศาสตร์', 'คอมพิวเตอร์', 'สังคมศึกษาฯ', 'สุขศึกษาฯ', 'ศิลปะ', 'การงานอาชีพ', 'ภาษาจีน', 'ภาษาอังกฤษ',
    'แผนหลัก', 'แผนสำรอง', 'PDF URL', 'สถานะ(ALLOW/BLOCK)', 'เหตุผลห้าม', 'เลขที่(ไม่บังคับ)'
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, ['12345', '1234567890123', '1', 'นายทดสอบ ระบบ', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '3.50', '3.50', '3.50', '3.50', '3.50', '3.50', '3.50', '3.50', '3.50', '3.50', 'วิทยาศาสตร์-คณิตศาสตร์', 'ภาษาอังกฤษ-คณิตศาสตร์', '', 'ALLOW', '', '1']]);
  ws['!cols'] = new Array(headers.length).fill({ wch: 15 });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'template_students.xlsx');
}

// ==========================================
// EDIT MODAL
// ==========================================
const editModal = document.getElementById('editModal');
const editForm = document.getElementById('editForm');
const editStatus = document.getElementById('editStatus');
const blockReasonBox = document.getElementById('blockReasonBox');

function openEditModal(student) {
  document.getElementById('editId').value = student.id;
  document.getElementById('editStudentName').textContent = `${student.full_name} (${student.student_code})`;
  document.getElementById('editGpa').value = student.gpa || '';
  document.getElementById('editStatus').value = student.apply_status;
  document.getElementById('editBlockReason').value = student.apply_block_reason || '';
  
  document.getElementById('editMath').value = student.score_math || '';
  document.getElementById('editScience').value = student.score_science || '';
  document.getElementById('editComputer').value = student.score_computer || '';
  document.getElementById('editSocial').value = student.score_social || '';
  document.getElementById('editPe').value = student.score_pe || '';
  document.getElementById('editArt').value = student.score_art || '';
  document.getElementById('editCareer').value = student.score_career || '';
  document.getElementById('editChinese').value = student.score_chinese || '';
  document.getElementById('editEnglish').value = student.score_english || '';

  toggleReasonBox();
  editModal.classList.remove('hidden');
}

function closeEditModal() { editModal.classList.add('hidden'); }

editStatus.addEventListener('change', toggleReasonBox);
function toggleReasonBox() {
  blockReasonBox.style.display = editStatus.value === 'BLOCK' ? 'block' : 'none';
}

editForm.onsubmit = async (e) => {
  e.preventDefault();
  const id = document.getElementById('editId').value;
  const payload = {
    gpa: parseFloat(document.getElementById('editGpa').value) || null,
    score_math: parseFloat(document.getElementById('editMath').value) || null,
    score_science: parseFloat(document.getElementById('editScience').value) || null,
    score_computer: parseFloat(document.getElementById('editComputer').value) || null,
    score_social: parseFloat(document.getElementById('editSocial').value) || null,
    score_pe: parseFloat(document.getElementById('editPe').value) || null,
    score_art: parseFloat(document.getElementById('editArt').value) || null,
    score_career: parseFloat(document.getElementById('editCareer').value) || null,
    score_chinese: parseFloat(document.getElementById('editChinese').value) || null,
    score_english: parseFloat(document.getElementById('editEnglish').value) || null,
    apply_status: editStatus.value,
    apply_block_reason: editStatus.value === 'BLOCK' ? document.getElementById('editBlockReason').value.trim() : null,
    updated_at: new Date().toISOString()
  };

  Swal.fire({ title: 'กำลังบันทึก...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  const { error } = await sb.from('students').update(payload).eq('id', id);
  
  if (error) {
    Swal.fire('ผิดพลาด', error.message, 'error');
  } else {
    await Utils.logAction('แก้ไขข้อมูลนักเรียน', user.name, `ID: ${id}`);
    Swal.fire({ icon: 'success', title: 'บันทึกแล้ว', timer: 1000, showConfirmButton: false });
    closeEditModal();
    loadStudents();
  }
};