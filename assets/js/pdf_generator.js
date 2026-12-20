// ============================================================
// pdf_generator.js — ระบบสร้าง PDF ใบสมัครผ่าน GAS
// (แก้ไข: ดึงข้อมูลจาก applications เป็นหลักก่อน students)
// ============================================================

window.generateAdmissionPDF = async function (appId) {
  const Swal = window.Swal;

  // 1. ดึงข้อมูลใบสมัคร
  //    - เจ้าหน้าที่ (มี Supabase session): อ่านตารางตรงๆ ตามสิทธิ์ RLS
  //    - นักเรียน (ไม่มี session): ใช้ RPC ยืนยันตัวตนด้วยรหัสนักเรียน + เลขบัตร (ได้เฉพาะใบสมัครของตัวเอง)
  let app = null;
  let viaStudent = false;
  let studentAuth = null;

  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    const r = await sb.from('applications').select('*').eq('app_id', appId).maybeSingle();
    app = r.data || null;
  }
  if (!app) {
    try { studentAuth = JSON.parse(sessionStorage.getItem('wrk_user')); } catch (_) {}
    if (studentAuth && studentAuth.type === 'STUDENT') {
      const r = await sb.rpc('student_get_my_application', {
        p_student_code: String(studentAuth.student_code),
        p_citizen_id: String(studentAuth.citizen_id)
      });
      const mine = r.data && r.data.success ? r.data.application : null;
      if (mine && String(mine.app_id) === String(appId)) { app = mine; viaStudent = true; }
    }
  }
  if (!app) {
    Swal.fire('ผิดพลาด', 'ไม่พบข้อมูลใบสมัคร หรือไม่มีสิทธิ์เข้าถึง (กรุณาเปิดจากปุ่มพิมพ์ในระบบ)', 'error');
    return false;
  }

  // 2. ดึงการตั้งค่า GAS จาก system_config
  const gasKeys = ['GAS_URL', 'PDF_TEMPLATE', 'PDF_FOLDER'];
  const { data: configData, error: configError } = await sb.from('system_config').select('key, value').in('key', gasKeys);

  if (configError) {
    Swal.fire('ผิดพลาด', 'ไม่สามารถดึงการตั้งค่าระบบได้', 'error');
    return false;
  }

  const settings = (configData || []).reduce((acc, row) => ({ ...acc, [row.key]: (row.value || '').trim() }), {});
  const gasUrl = settings['GAS_URL'];
  const templateId = settings['PDF_TEMPLATE'];
  const folderId = settings['PDF_FOLDER'];

  if (!gasUrl || !templateId || !folderId) {
    const missing = [];
    if (!gasUrl) missing.push('URL GAS');
    if (!templateId) missing.push('ID Slide Template PDF');
    if (!folderId) missing.push('ID โฟลเดอร์เก็บไฟล์ PDF');

    Swal.fire('ตั้งค่าไม่สมบูรณ์', `กรุณาตั้งค่า ${missing.join(', ')} ในเมนู "ตั้งค่าระบบ" ก่อนพิมพ์`, 'warning');
    return false;
  }

  // 3. แสดง Loading
  Swal.fire({
    title: 'กำลังสร้างไฟล์ PDF...',
    html: 'ระบบกำลังดึงข้อมูลและประมวลผลผ่านระบบส่วนกลาง<br><span class="text-xs text-gray-400">อาจใช้เวลา 5-10 วินาที</span>',
    didOpen: () => Swal.showLoading(),
    allowOutsideClick: false,
    showConfirmButton: false
  });

  try {
    // 4. เตรียมข้อมูลสำหรับแทนที่ (Replacements)
    const thMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

    const formatThaiDate = (dateStr) => {
      if (!dateStr) return '-';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '-';
      return `${d.getDate()} ${thMonths[d.getMonth()]} ${d.getFullYear() + 543}`;
    };

    const today = new Date();
    const printDate = `${today.getDate()} ${thMonths[today.getMonth()]} ${today.getFullYear() + 543}`;

    // helper: ค่าว่าง → '-'
    const v = (x) => (x == null || String(x).trim() === '' ? '-' : String(x).trim());
    // helper: คะแนน/เกรด → ทศนิยม 2 ตำแหน่ง (รองรับทั้งชื่อคอลัมน์ที่ฟอร์มบันทึก และ score_*)
    const grade = (...vals) => {
      for (const x of vals) {
        if (x !== null && x !== undefined && x !== '' && !isNaN(Number(x))) return Number(x).toFixed(2);
      }
      return '-';
    };

    // ชื่อแผนการเรียน (หลัก/สำรอง)
    const planIds = [app.primary_plan_id, app.backup_plan_id].filter(Boolean);
    const planMap = {};
    if (planIds.length) {
      const { data: plans } = await sb.from('study_plans').select('id,name,code').in('id', planIds);
      (plans || []).forEach(p => { planMap[p.id] = p; });
    }
    const primaryPlan = planMap[app.primary_plan_id];
    const backupPlan = planMap[app.backup_plan_id];

    // ดึงข้อมูลนักเรียนเดิม (เพื่อเป็น Fallback)
    let stu = {};
    if (app.student_code) {
      const { data: sRows } = await sb.from('students').select('*').eq('student_code', app.student_code).limit(1);
      if (sRows && sRows[0]) stu = sRows[0];
    }

    // 🌟 ประเภทความพิการ: ดึงจากใบสมัคร (app) ก่อน ถ้าไม่มีค่อยดึงจากนักเรียน (stu)
    let disabilityText = '-';
    const disRaw = app.disability || stu.disability_type;
    if (disRaw != null && String(disRaw).trim() !== '') {
      disabilityText = String(disRaw).trim();
      try {
        // แปลงรหัสเป็นชื่อ (ถ้ามีใน Settings)
        const { data: dOpts } = await sb.from('settings').select('value,label').eq('category', 'disability');
        const hit = (dOpts || []).find(o => String(o.value).trim() === disabilityText);
        if (hit && hit.label) disabilityText = hit.label;
      } catch (e) { /* ใช้ค่าเดิม */ }
    }

    // ห้องเรียน: ฟอร์มบันทึกเป็น "ม.3/1" → แยกเอาเฉพาะเลขห้อง
    const roomRaw = String(app.room || stu.room || '').trim();
    const roomNo = roomRaw.includes('/') ? roomRaw.split('/').pop().trim() : roomRaw.replace(/^ม\.?\s*3\s*/, '');

    const fullName = (app.full_name || '').trim() || '-';

    // ที่อยู่ตามทะเบียนบ้าน (ประกอบเป็นบรรทัดเดียว)
    const addressFull = [
      app.address_house_no ? `เลขที่ ${app.address_house_no}` : '',
      app.moo ? `หมู่ ${app.moo}` : '',
      app.address_street ? `ถ./ซ. ${app.address_street}` : '',
      app.address_district ? `ต.${app.address_district}` : '',
      app.address_amphoe ? `อ.${app.address_amphoe}` : '',
      app.address_province ? `จ.${app.address_province}` : '',
      app.address_zipcode || ''
    ].filter(Boolean).join(' ') || '-';

    // Mapping ตัวแปร (ต้องตรงกับ {{TAG}} ใน Google Slides)
    const replacements = {
      // ข้อมูลทั่วไป
      "{{APP_ID}}": v(app.app_id),
      "{{STUDENT_CODE}}": v(app.student_code),
      "{{CREATED_DATE}}": formatThaiDate(app.created_at),
      "{{PRINT_DATE}}": printDate,
      "{{SCHOOL_YEAR}}": (window.CONFIG && CONFIG.SCHOOL_YEAR) || '',
      "{{SCHOOL_NAME}}": (window.CONFIG && CONFIG.SCHOOL_NAME) || '',

      // ข้อมูลส่วนตัวนักเรียน
      "{{FULL_NAME}}": fullName,
      "{{CITIZEN_ID}}": v(app.citizen_id),
      "{{ROOM}}": v(app.room),
      "{{ROOM_NO}}": v(roomNo),
      "{{STUDENT_PHONE}}": v(app.student_phone),
      
      // 🌟 แก้ไขให้ดึงจาก app ก่อน stu
      "{{ETHNICITY}}": v(app.race || stu.ethnicity),
      "{{NATIONALITY}}": v(app.nationality || stu.nationality),
      "{{RELIGION}}": v(app.religion || stu.religion),
      "{{DISABILITY}}": disabilityText,

      // แผนการเรียน
      "{{PRIMARY_PLAN}}": primaryPlan ? primaryPlan.name : '-',
      "{{PRIMARY_PLAN_CODE}}": primaryPlan ? (primaryPlan.code || '-') : '-',
      "{{BACKUP_PLAN}}": backupPlan ? backupPlan.name : '-',
      "{{BACKUP_PLAN_CODE}}": backupPlan ? (backupPlan.code || '-') : '-',

      // ที่อยู่ตามทะเบียนบ้าน
      "{{HOUSE_NO}}": v(app.address_house_no),
      "{{MOO}}": v(app.moo),
      "{{SOI}}": v(app.address_street),
      "{{SUB_DISTRICT}}": v(app.address_district),
      "{{DISTRICT}}": v(app.address_amphoe),
      "{{PROVINCE}}": v(app.address_province),
      "{{ZIPCODE}}": v(app.address_zipcode),
      "{{ADDRESS}}": addressFull,

      // ผลการเรียน
      "{{GPA}}": grade(app.gpa),
      "{{GPA_TOTAL}}": grade(app.gpa),
      "{{GPA_MATH}}": grade(app.math, app.score_math),
      "{{GPA_SCIENCE}}": grade(app.science, app.score_science),
      "{{GPA_COMPUTER}}": grade(app.computer, app.score_computer),
      "{{GPA_SOCIAL}}": grade(app.social, app.score_social),
      "{{GPA_PE}}": grade(app.pe, app.score_pe),
      "{{GPA_ART}}": grade(app.art, app.score_art),
      "{{GPA_CAREER}}": grade(app.career, app.score_career),
      "{{GPA_CHINESE}}": grade(app.chinese, app.score_chinese),
      "{{GPA_ENGLISH}}": grade(app.english, app.score_english),

      // บิดา
      "{{FATHER_NAME}}": v(app.father_name),
      "{{FATHER_JOB}}": v(app.father_job),
      "{{FATHER_PHONE}}": v(app.father_phone),

      // มารดา
      "{{MOTHER_NAME}}": v(app.mother_name),
      "{{MOTHER_JOB}}": v(app.mother_job),
      "{{MOTHER_PHONE}}": v(app.mother_phone),

      // ผู้ปกครอง
      "{{GUARDIAN_NAME}}": v(app.guardian_name),
      "{{GUARDIAN_JOB}}": v(app.guardian_job),
      "{{GUARDIAN_PHONE}}": v(app.guardian_phone),
      "{{GUARDIAN_RELATION}}": v(app.guardian_relation),
      "{{PARENT_NAME}}": v(app.guardian_name),
      "{{PARENT_JOB}}": v(app.guardian_job),
      "{{PARENT_PHONE}}": v(app.guardian_phone),
      "{{PARENT_RELATION}}": v(app.guardian_relation),

      // ข้อมูลการสอบ (ถ้ามี)
      "{{EXAM_ROOM}}": v(app.exam_room),

      // 🖼️ รูปภาพ
      "{{PHOTO_IMAGE}}": app.photo_url || ''
    };

    // 5. ส่งข้อมูลไปยัง GAS
    const payload = {
      action: 'generate_pdf',
      templateId: templateId,
      pdfFolderId: folderId,
      fileName: `ใบสมัคร_${app.app_id}_${fullName}`,
      existingPdfUrl: app.pdf_url || null,
      replacements: replacements
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const response = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

    const rawText = await response.text();
    let result;
    try {
      result = JSON.parse(rawText);
    } catch (e) {
      throw new Error('GAS ตอบกลับไม่ใช่ JSON: ' + rawText.substring(0, 200));
    }

    if (result && result.status === 'success' && result.url) {
      try {
        let saveErr = null;
        if (viaStudent) {
          const r = await sb.rpc('student_set_pdf_url', {
            p_student_code: String(studentAuth.student_code),
            p_citizen_id: String(studentAuth.citizen_id),
            p_app_id: String(appId),
            p_url: result.url
          });
          saveErr = r.error;
        } else {
          const r = await sb.from('applications').update({ pdf_url: result.url }).eq('app_id', appId);
          saveErr = r.error;
        }
        if (saveErr) console.warn('บันทึก pdf_url ไม่สำเร็จ:', saveErr.message);
      } catch (e) { console.warn('บันทึก pdf_url ไม่สำเร็จ', e); }
      
      Swal.close();
      const w = window.open(result.url, '_blank');
      window.lastPdfUrl = result.url;
      window.lastPdfOpened = !!w;
      return true;
    } else {
      throw new Error((result && result.message) || 'ประมวลผล PDF ไม่สำเร็จ');
    }

  } catch (err) {
    console.error('generateAdmissionPDF Error:', err);
    let errorMsg = err.message;
    if (err.name === 'AbortError') errorMsg = 'การเชื่อมต่อหมดเวลา (30 วินาที) กรุณาลองใหม่อีกครั้ง';
    Swal.fire('ผิดพลาด', errorMsg, 'error');
    return false;
  }
};