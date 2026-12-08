// ============================================================
// pdf_generator.js — ระบบสร้าง PDF ใบสมัครผ่าน GAS
// ============================================================

window.generateAdmissionPDF = async function(appId) {
  const Swal = window.Swal;
  
  // 1. ดึงข้อมูลใบสมัคร
  const { data: app, error: appError } = await sb.from('applications').select('*').eq('app_id', appId).single();
  if (appError || !app) {
    Swal.fire('ผิดพลาด', 'ไม่พบข้อมูลใบสมัคร', 'error');
    return false;
  }

  const isM1 = (app.grade_level || 'ม.1') === 'ม.1';

  // 2. ดึงการตั้งค่า GAS จาก system_config
  const gasKeys = ['GAS_URL', 'PDF_TEMPLATE', 'PDF_FOLDER', 'M1_PDF_TEMPLATE', 'M4_PDF_TEMPLATE', 'M1_PDF_FOLDER', 'M4_PDF_FOLDER'];
  const { data: configData, error: configError } = await sb.from('system_config').select('key, value').in('key', gasKeys);
  
  if (configError) {
    Swal.fire('ผิดพลาด', 'ไม่สามารถดึงการตั้งค่าระบบได้', 'error');
    return false;
  }

  const settings = configData.reduce((acc, row) => ({ ...acc, [row.key]: row.value }), {});
  const gasUrl = settings['GAS_URL'];
  const templateId = settings['PDF_TEMPLATE'] || settings[isM1 ? 'M1_PDF_TEMPLATE' : 'M4_PDF_TEMPLATE'];
  const folderId = settings['PDF_FOLDER'] || settings[isM1 ? 'M1_PDF_FOLDER' : 'M4_PDF_FOLDER'];

  if (!gasUrl || !templateId || !folderId) {
    let missing = [];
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
    
    // ฟังก์ชันแปลงวันที่เป็นไทย (แบบเต็ม)
    const formatThaiDate = (dateStr) => {
      if (!dateStr) return '-';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '-';
      return `${d.getDate()} ${thMonths[d.getMonth()]} ${d.getFullYear() + 543}`;
    };

    // ฟังก์ชันดึงปี พ.ศ. สำหรับวันที่พิมพ์
    const today = new Date();
    const printDate = `${today.getDate()} ${thMonths[today.getMonth()]} ${today.getFullYear() + 543}`;

    // 🌟 4.1 แยกวัน/เดือน/ปีเกิด สำหรับแบบฟอร์มที่มีช่องแยก
    let dobDay = '-', dobMonth = '-', dobYear = '-';
    if (app.dob) {
      const dObj = new Date(app.dob);
      if (!isNaN(dObj.getTime())) {
        dobDay = dObj.getDate().toString();
        dobMonth = thMonths[dObj.getMonth()];
        dobYear = (dObj.getFullYear() + 543).toString();
      }
    }

    const fullName = app.full_name || `${app.prefix || ''}${app.first_name || ''} ${app.last_name || ''}`.trim();
    
    // Mapping ตัวแปร (ต้องตรงกับ {{TAG}} ใน Google Slides)
    const replacements = {
      // ข้อมูลทั่วไป
      "{{APP_ID}}": app.app_id,
      "{{STUDENT_CODE}}": app.student_code || '-',
      "{{PRINT_DATE}}": printDate,
      
      // ข้อมูลส่วนตัว
      "{{FULL_NAME}}": fullName,
      "{{PREFIX}}": app.prefix || '',
      "{{FIRST_NAME}}": app.first_name || '',
      "{{LAST_NAME}}": app.last_name || '',
      "{{CITIZEN_ID}}": app.citizen_id || '-',
      
      // 🌟 วันเดือนปีเกิด (ทั้งแบบเต็ม และแบบแยกช่อง)
      "{{DOB}}": formatThaiDate(app.dob),
      "{{DOB_D}}": dobDay,
      "{{DOB_M}}": dobMonth,
      "{{DOB_Y}}": dobYear,

      "{{RACE}}": app.race || 'ไทย',
      "{{NATIONALITY}}": app.nationality || 'ไทย',
      "{{RELIGION}}": app.religion || 'พุทธ',
      
      // ที่อยู่ตามทะเบียนบ้าน
      "{{HOUSE_NO}}": app.house_no || app.address_house_no || '-',
      "{{MOO}}": app.moo || '-',
      "{{SOI}}": app.soi || app.address_street || '-',
      "{{SUB_DISTRICT}}": app.sub_district || app.address_district || '-',
      "{{DISTRICT}}": app.district || app.address_amphoe || '-',
      "{{PROVINCE}}": app.province || app.address_province || '-',
      "{{ZIPCODE}}": app.zipcode || app.address_zipcode || '-',
      "{{STUDENT_PHONE}}": app.student_phone || '-',
      
      // ที่อยู่ปัจจุบัน
      "{{CUR_HOUSE_NO}}": app.current_house_no || '-',
      "{{CUR_MOO}}": app.current_moo || '-',
      "{{CUR_SOI}}": app.current_soi || '-',
      "{{CUR_SUB_DISTRICT}}": app.current_sub_district || '-',
      "{{CUR_DISTRICT}}": app.current_district || '-',
      "{{CUR_PROVINCE}}": app.current_province || '-',
      "{{CUR_ZIPCODE}}": app.current_zipcode || '-',
      
      // โรงเรียนเดิม
      "{{OLD_SCHOOL}}": app.old_school || '-',
      "{{OLD_SCHOOL_TYPE}}": app.old_school_type || '-',
      "{{OLD_SUB_DISTRICT}}": app.old_school_sub_district || '-',
      "{{OLD_DISTRICT}}": app.old_school_district || '-',
      "{{OLD_PROVINCE}}": app.old_school_province || '-',
      "{{OLD_ZIPCODE}}": app.old_school_zipcode || '-',
      "{{GPA_TOTAL}}": app.gpa_total || app.gpa || '-',
      "{{GPA_MATH}}": app.gpa_math || app.score_math || app.math || '-',
      "{{GPA_SCIENCE}}": app.gpa_science || app.score_science || app.science || '-',
      "{{GPA_ENGLISH}}": app.gpa_english || app.score_english || app.english || '-',
      
      // ผู้ปกครอง
      "{{FATHER_NAME}}": app.father_name || '-',
      "{{FATHER_JOB}}": app.father_job || '-',
      "{{FATHER_INCOME}}": app.father_income ? Number(app.father_income).toLocaleString('th-TH') : '-',
      "{{FATHER_PHONE}}": app.father_phone || '-',
      
      "{{MOTHER_NAME}}": app.mother_name || '-',
      "{{MOTHER_JOB}}": app.mother_job || '-',
      "{{MOTHER_INCOME}}": app.mother_income ? Number(app.mother_income).toLocaleString('th-TH') : '-',
      "{{MOTHER_PHONE}}": app.mother_phone || '-',
      
      "{{PARENT_NAME}}": app.parent_name || app.guardian_name || '-',
      "{{PARENT_JOB}}": app.parent_job || app.guardian_job || '-',
      "{{PARENT_RELATION}}": app.parent_relation || '-',
      "{{PARENT_INCOME}}": app.parent_income ? Number(app.parent_income).toLocaleString('th-TH') : '-',
      "{{PARENT_PHONE}}": app.parent_phone || app.guardian_phone || '-',
      
      // ข้อมูลการสมัคร
      "{{GRADE_LEVEL}}": app.grade_level || '-',
      "{{ZONE_TYPE}}": app.zone_type || '-',
      "{{EXAM_ROOM}}": app.exam_room || '-',
      "{{READING_EVAL}}": app.reading_eval || '-',
      
      // 🖼️ รูปภาพ — ส่งเป็น URL ให้ GAS แทนที่กล่อง/ข้อความ {{..._IMAGE}} ใน Google Slides ด้วยรูป
      // (ถ้าไม่มีรูป จะส่งค่าว่าง GAS จะลบข้อความ tag ออก)
      "{{PHOTO_IMAGE}}": app.photo_url || '',
      "{{ID_CARD_IMAGE}}": app.id_card_url || '',
      "{{TRANSCRIPT_IMAGE}}": app.transcript_url || ''
    };

    // 5. ส่งข้อมูลไปยัง GAS
    const payload = {
      action: 'generate_pdf',
      templateId: templateId,
      pdfFolderId: folderId,
      fileName: `ใบสมัคร_${app.app_id}_${fullName}`,
      existingPdfUrl: app.pdf_url || null,   // ให้ GAS ลบ/ทับไฟล์เดิม ไม่สร้างซ้ำ (เหมือนระบบเยี่ยมบ้าน)
      replacements: replacements
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // Timeout 30 วิ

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
      // บันทึกลิงก์ PDF ลงใบสมัคร เพื่อให้แอดมินเปิดดูจากหน้าแก้ไขได้
      try {
        const { error: saveErr } = await sb.from('applications').update({ pdf_url: result.url }).eq('app_id', appId);
        if (saveErr) console.warn('บันทึก pdf_url ไม่สำเร็จ:', saveErr.message);
      } catch (e) { console.warn('บันทึก pdf_url ไม่สำเร็จ', e); }
      Swal.close();
      const w = window.open(result.url, '_blank'); // เปิด PDF
      window.lastPdfUrl = result.url;
      window.lastPdfOpened = !!w;                  // false = ถูก popup blocker บล็อก
      return true;
    } else {
      throw new Error(result.message || 'ประมวลผล PDF ไม่สำเร็จ');
    }

  } catch (err) {
    console.error('generateAdmissionPDF Error:', err);
    let errorMsg = err.message;
    if (err.name === 'AbortError') errorMsg = 'การเชื่อมต่อหมดเวลา (30 วินาที) กรุณาลองใหม่อีกครั้ง';
    Swal.fire('ผิดพลาด', errorMsg, 'error');
    return false;
  }
};