const user = Auth.requireAuth(null, ['STUDENT']); // ต้องเป็นนักเรียนเท่านั้น

if (user) {
  initApplyForm(user.student_data);
}

async function initApplyForm(student) {
  // 1. แสดงข้อมูลนักเรียน
  document.getElementById('lblCode').textContent = student.student_code;
  document.getElementById('lblName').textContent = student.full_name;
  document.getElementById('lblRoom').textContent = 'ม.3/' + student.room;
  document.getElementById('lblGpa').textContent = Utils.formatGrade(student.gpa);

  // 2. แสดงเกรดรายวิชา
  const scores = [
    { label: 'คณิตศาสตร์', val: student.score_math },
    { label: 'วิทยาศาสตร์', val: student.score_science },
    { label: 'คอมพิวเตอร์', val: student.score_computer },
    { label: 'สังคมศึกษาฯ', val: student.score_social },
    { label: 'สุขศึกษาฯ', val: student.score_pe },
    { label: 'ศิลปะ', val: student.score_art },
    { label: 'การงานอาชีพ', val: student.score_career },
    { label: 'ภาษาจีน', val: student.score_chinese },
    { label: 'ภาษาอังกฤษ', val: student.score_english },
  ];
  document.getElementById('scoresGrid').innerHTML = scores.map(s => `
    <div class="bg-gray-50 p-2 rounded-lg border border-gray-100">
      <div class="text-[10px] text-gray-500 mb-1">${s.label}</div>
      <div class="font-bold text-gray-800">${Utils.formatGrade(s.val)}</div>
    </div>
  `).join('');

  // 3. โหลดแผนการเรียน
  const plans = await Utils.getStudyPlans();
  
  let selectedPrimary = null;
  let selectedBackup = null;

  const renderPlans = () => {
    // Primary
    document.getElementById('primaryPlanGrid').innerHTML = plans.map(p => {
      const check = Utils.checkPlanEligibility(student, p);
      const disabled = !check.eligible;
      const reason = disabled ? `<div class="text-[10px] text-rose-500 mt-1"><i class="fa-solid fa-xmark"></i> ไม่ผ่าน: ${check.fails.map(f => f.subject).join(', ')}</div>` : '';
      const selectedCls = selectedPrimary === p.id ? 'selected' : 'border-gray-200';
      const cursorCls = disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer';

      return `
        <label class="radio-card flex items-start gap-3 p-4 rounded-xl border ${selectedCls} ${cursorCls} ${!disabled ? 'hover:border-blue-400' : ''}">
          <input type="radio" name="primaryPlan" value="${p.id}" ${disabled ? 'disabled' : ''} ${selectedPrimary === p.id ? 'checked' : ''} onchange="selectPrimary('${p.id}', ${p.hides_backup}, '${p.name}')" class="mt-0.5 shrink-0">
          <div class="flex-1">
            <div class="font-bold text-sm text-gray-800">${p.name}</div>
            ${reason}
          </div>
        </label>
      `;
    }).join('');

    // Backup
    document.getElementById('backupPlanGrid').innerHTML = `
      <label class="radio-card flex items-start gap-3 p-4 rounded-xl border ${selectedBackup === null ? 'selected' : 'border-gray-200'} hover:border-blue-400">
        <input type="radio" name="backupPlan" value="" ${selectedBackup === null ? 'checked' : ''} onchange="selectBackup(null)" class="mt-0.5 shrink-0">
        <div class="flex-1"><div class="font-bold text-sm text-gray-800">ไม่ระบุแผนสำรอง</div></div>
      </label>
    ` + plans.map(p => {
      if (p.id === selectedPrimary) return ''; // ไม่ให้เลือกซ้ำกับ primary
      const check = Utils.checkPlanEligibility(student, p);
      const disabled = !check.eligible;
      const selectedCls = selectedBackup === p.id ? 'selected' : 'border-gray-200';
      const cursorCls = disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer';

      return `
        <label class="radio-card flex items-start gap-3 p-4 rounded-xl border ${selectedCls} ${cursorCls} ${!disabled ? 'hover:border-blue-400' : ''}">
          <input type="radio" name="backupPlan" value="${p.id}" ${disabled ? 'disabled' : ''} ${selectedBackup === p.id ? 'checked' : ''} onchange="selectBackup('${p.id}')" class="mt-0.5 shrink-0">
          <div class="flex-1">
            <div class="font-bold text-sm text-gray-800">${p.name}</div>
            ${disabled ? `<div class="text-[10px] text-rose-500 mt-1">ไม่ผ่านเงื่อนไข</div>` : ''}
          </div>
        </label>
      `;
    }).join('');
  };

  window.selectPrimary = (id, hidesBackup, name) => {
    selectedPrimary = id;
    if (hidesBackup) {
      document.getElementById('backupPlanSection').style.display = 'none';
      selectedBackup = null; // ซ่อนและล้างค่า
    } else {
      document.getElementById('backupPlanSection').style.display = 'block';
    }
    renderPlans();
    document.getElementById('errPrimary').classList.add('hidden');
  };

  window.selectBackup = (id) => {
    selectedBackup = id;
    renderPlans();
  };

  renderPlans();

  // 4. Submit
  document.getElementById('applyForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!selectedPrimary) {
      document.getElementById('errPrimary').classList.remove('hidden');
      return;
    }

    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ยืนยันการส่งใบสมัคร?',
      text: 'เมื่อส่งแล้วจะไม่สามารถแก้ไขได้',
      showCancelButton: true,
      confirmButtonColor: '#2563eb',
      confirmButtonText: 'ยืนยัน',
      cancelButtonText: 'ยกเลิก'
    });
    if (!confirm.isConfirmed) return;

    Swal.fire({ title: 'กำลังบันทึก...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    try {
      const { data, error } = await sb.rpc('student_submit_application', {
        p_student_code: student.student_code,
        p_citizen_id: student.citizen_id,
        p_primary_plan: selectedPrimary,
        p_backup_plan: selectedBackup
      });

      if (error) throw new Error(error.message);
      if (!data.success) throw new Error(data.message);

      Swal.fire({
        icon: 'success',
        title: 'สมัครเรียนสำเร็จ!',
        html: `เลขที่นั่งสอบของคุณคือ<br><span class="text-2xl font-bold text-blue-600 font-mono">${data.app_id}</span>`,
        confirmButtonText: 'ไปที่หน้าติดตามสถานะ',
        confirmButtonColor: '#2563eb'
      }).then(() => {
        window.location.href = 'dashboard.html';
      });

    } catch (err) {
      Swal.fire('ผิดพลาด', err.message, 'error');
    }
  };
}