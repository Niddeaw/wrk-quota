/* ============================================================
   apply-form.js — ฉบับสมบูรณ์ (แก้บั๊ก Select หลุด + Required ทุกช่อง)
   ============================================================ */

const AUTH_USER = Auth.requireAuth(null, ['STUDENT']);
const EDIT_MODE = new URLSearchParams(location.search).get('edit') === '1';
let editAppId = null;

const SUBJECTS = [
  { key: 'gpa',      label: 'GPA รวม' },
  { key: 'math',     label: 'คณิตศาสตร์' },
  { key: 'science',  label: 'วิทยาศาสตร์' },
  { key: 'computer', label: 'คอมพิวเตอร์' },
  { key: 'social',   label: 'สังคมศึกษาฯ' },
  { key: 'pe',       label: 'สุขศึกษาฯ' },
  { key: 'art',      label: 'ศิลปะ' },
  { key: 'career',   label: 'การงานอาชีพ' },
  { key: 'chinese',  label: 'ภาษาจีน' },
  { key: 'english',  label: 'ภาษาอังกฤษ' }
];

const SUBJECT_ALIASES = {
  gpa: ['gpa', 'gpax', 'grade_gpa', 'gpa_total', 'score_gpa'],
  math: ['math', 'score_math', 'math_score', 'grade_math'],
  science: ['science', 'score_science', 'science_score', 'grade_science'],
  computer: ['computer', 'score_computer', 'computer_score', 'grade_computer'],
  social: ['social', 'score_social', 'social_score', 'grade_social'],
  pe: ['pe', 'score_pe', 'pe_score', 'grade_pe'],
  art: ['art', 'score_art', 'art_score', 'grade_art'],
  career: ['career', 'score_career', 'career_score', 'grade_career'],
  chinese: ['chinese', 'score_chinese', 'chinese_score', 'grade_chinese'],
  english: ['english', 'score_english', 'english_score', 'grade_english']
};

const state = {
  student: null,
  plans: [],
  primaryPlan: null,
  backupPlan: null,
  photoBase64: null,
  gasUrl: null,
  gasFolderId: null,
  submitted: false
};

window.previewPhoto = previewPhoto;

if (AUTH_USER) init();

async function init() {
  try {
    if (!EDIT_MODE) {
      try {
        const isOpen = await Utils.getSystemStatus();
        if (!isOpen) {
          await Swal.fire({ icon: 'info', title: 'ระบบปิดรับสมัคร', text: 'กรุณาติดต่อฝ่ายทะเบียน', confirmButtonText: 'กลับหน้าหลัก' });
          return (window.location.href = 'dashboard.html');
        }
      } catch (e) { console.warn('getSystemStatus failed:', e); }
    }

    const student = await loadStudent();
    state.student = student;

    const _st = String(student.apply_status ?? student.status ?? '').toUpperCase();
    if (_st === 'BLOCK') {
      await Swal.fire({ icon: 'error', title: 'ไม่สามารถสมัครได้', text: student.apply_block_reason || student.block_reason || 'คุณถูกระงับสิทธิ์', confirmButtonText: 'กลับหน้าหลัก' });
      return (window.location.href = 'dashboard.html');
    }

    // ตรวจใบสมัครเดิมผ่าน RPC (ตาราง applications ปิดไม่ให้ anon อ่านตรงๆ แล้ว)
    const myApp = await fetchMyApplication();
    state.existingApp = myApp;
    const existingRows = myApp ? [myApp] : [];
    
    if (existingRows && existingRows.length > 0) {
      const existing = existingRows[0];
      if (!EDIT_MODE) {
        await Swal.fire({ icon: 'info', title: 'ส่งใบสมัครแล้ว', html: `คุณได้ส่งใบสมัครแล้ว (เลขที่: <b>${existing.app_id || '-'}</b>)`, confirmButtonText: 'ดูสถานะ' });
        return (window.location.href = 'dashboard.html');
      } else {
        if (existing.status === 'APPROVED') {
          await Swal.fire({ icon: 'warning', title: 'แก้ไขไม่ได้', text: 'ใบสมัครได้รับการอนุมัติแล้ว ไม่สามารถแก้ไขข้อมูลได้', confirmButtonText: 'กลับหน้าหลัก' });
          return (window.location.href = 'dashboard.html');
        }
        editAppId = existing.id;
      }
    } else if (EDIT_MODE) {
      await Swal.fire({ icon: 'warning', title: 'ไม่พบข้อมูล', text: 'ไม่พบใบสมัครของคุณในระบบ', confirmButtonText: 'กลับหน้าหลัก' });
      return (window.location.href = 'dashboard.html');
    }

    try {
      state.plans = await Utils.getStudyPlans(true);
      if (!state.plans || !state.plans.length) state.plans = await Utils.getStudyPlans(false);
    } catch (e) {
      state.plans = await Utils.getStudyPlans(false);
    }

    const { data: gasCfg } = await sb.from('system_config').select('key,value').in('key', ['GAS_URL', 'PHOTO_UPLOAD_FOLDER']);
    if (gasCfg) {
      gasCfg.forEach(c => {
        if (c.key === 'GAS_URL') state.gasUrl = c.value;
        if (c.key === 'PHOTO_UPLOAD_FOLDER') state.gasFolderId = c.value;
      });
    }

    await loadDisabilityOptions();
    
    renderScores();
    renderPlans();
    fillStudentInfo();
    await initTomSelects(); // 🌟 เติม await ตรงนี้
    initAddressAutocomplete();

    if (EDIT_MODE) {
      await loadExistingApplication();
      document.getElementById('submitBtn').innerHTML = '<i class="bx bx-save mr-2"></i> บันทึกการแก้ไข';
      document.title = "แก้ไขใบสมัคร | โรงเรียนวัดไร่ขิงวิทยา";
    }

  } catch (e) {
    console.error('[apply-form] init error:', e);
    Swal.fire('ผิดพลาด', e.message, 'error');
  }
}

/* ============================================================
   ดึงใบสมัครของตัวเองผ่าน RPC (ยืนยันตัวตนด้วยรหัสนักเรียน + เลขบัตร)
   ============================================================ */
async function fetchMyApplication() {
  const { data, error } = await sb.rpc('student_get_my_application', {
    p_student_code: String(AUTH_USER.student_code),
    p_citizen_id: String(AUTH_USER.citizen_id)
  });
  if (error) throw new Error(error.message);
  if (!data || !data.success) throw new Error((data && data.message) || 'ตรวจสอบใบสมัครไม่สำเร็จ');
  return data.application || null;
}

/* ============================================================
   โหลดตัวเลือกความพิการ
   ============================================================ */
async function loadDisabilityOptions() {
  try {
    const { data, error } = await sb.from('settings')
      .select('*')
      .eq('category', 'disability')
      .eq('is_active', true)
      .order('sort_order');

    if (error) throw error;

    const selectEl = document.getElementById('studentDisability');
    if (!selectEl) return;

    selectEl.innerHTML = '<option value="">-- เลือกความพิการ --</option>';

    if (data && data.length > 0) {
      data.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.value;
        opt.textContent = item.label || item.value;
        selectEl.appendChild(opt);
      });
    }
  } catch (e) {
    console.warn('Failed to load disability options:', e);
  }
}

/* ============================================================
   โหลดข้อมูลนักเรียน
   ============================================================ */
async function loadStudent() {
  const code = AUTH_USER.student_code;
  const cit  = AUTH_USER.citizen_id;

  if (!code) throw new Error('ไม่พบข้อมูลผู้ใช้ (student_code ว่าง)');

  try {
    const { data, error } = await sb.rpc('student_get_profile', { p_student_code: String(code), p_citizen_id: String(cit) });
    if (!error && data) return normalizeStudentData(data);
  } catch (e) { console.warn('RPC error:', e); }

  let { data: rows, error } = await sb.from('students').select('*').eq('student_code', code).limit(1);
  if ((!rows || rows.length === 0) && cit) {
    const r2 = await sb.from('students').select('*').eq('citizen_id', cit).limit(1);
    if (r2.data && r2.data.length) rows = r2.data;
  }

  if (!rows || rows.length === 0) {
    throw new Error(`ไม่พบข้อมูลนักเรียนในระบบ (รหัส: ${code})`);
  }
  return normalizeStudentData(rows[0]);
}

function normalizeStudentData(student) {
  if (!student) return student;
  const normalized = { ...student };
  for (const [key, aliases] of Object.entries(SUBJECT_ALIASES)) {
    if (normalized[key] == null) {
      for (const alias of aliases) {
        if (normalized[alias] != null) {
          normalized[key] = normalized[alias];
          break;
        }
      }
    }
  }
  return normalized;
}

/* ---------- Render คะแนน ---------- */
function renderScores() {
  const s = state.student;
  const grid = document.getElementById('scoresGrid');
  grid.innerHTML = SUBJECTS.map(sub => {
    const val = s[sub.key];
    const display = val != null && val !== '' ? Number(val).toFixed(2) : '-';
    const color = sub.key === 'gpa' ? 'text-amber-600' : 'text-gray-800';
    return `
      <div class="bg-gradient-to-br from-white to-gray-50 border border-gray-100 rounded-xl p-3">
        <p class="text-[10px] font-bold text-gray-500 mb-1">${sub.label}</p>
        <p class="text-xl font-extrabold ${color}">${display}</p>
      </div>`;
  }).join('');
}

/* ---------- จัดการแผนการเรียน ---------- */
function checkEligibility(plan, student) {
  const checks = [
    { key: 'min_gpa',      label: 'GPA',     score: student.gpa },
    { key: 'min_math',     label: 'คณิต',     score: student.math },
    { key: 'min_science',  label: 'วิทย์',     score: student.science },
    { key: 'min_computer', label: 'คอม',      score: student.computer },
    { key: 'min_social',   label: 'สังคม',    score: student.social },
    { key: 'min_pe',       label: 'สุขศึกษา', score: student.pe },
    { key: 'min_art',      label: 'ศิลปะ',     score: student.art },
    { key: 'min_career',   label: 'การงาน',   score: student.career },
    { key: 'min_chinese',  label: 'จีน',       score: student.chinese },
    { key: 'min_english',  label: 'อังกฤษ',    score: student.english }
  ];
  const failures = checks.filter(c => {
    const min = plan[c.key];
    if (min == null || min === '') return false;
    return (parseFloat(c.score) || 0) < parseFloat(min);
  });
  return { eligible: failures.length === 0, failures };
}

function renderPlans() {
  const primaryEl = document.getElementById('primaryPlanGrid');
  const backupEl  = document.getElementById('backupPlanGrid');

  if (!state.plans || !state.plans.length) {
    const empty = '<p class="text-gray-400 col-span-full text-center py-4">ไม่พบแผนการเรียนที่เปิดรับ</p>';
    primaryEl.innerHTML = empty; backupEl.innerHTML = empty; return;
  }

  const card = (plan, type) => {
    const { eligible, failures } = checkEligibility(plan, state.student);
    const disabled = !eligible && type === 'primary';
    const failText = failures.map(f => f.label).join(', ');
    
    return `
      <label class="radio-card ${disabled ? 'opacity-50 cursor-not-allowed' : ''} block border-2 border-gray-200 rounded-xl p-4 bg-white ${type}-plan-option"
             data-plan-id="${plan.id}" data-type="${type}">
        <div class="flex items-start gap-3">
          <input type="radio" name="${type}Plan" value="${plan.id}" ${disabled ? 'disabled' : ''} class="mt-1">
          <div class="flex-1">
            <div class="flex items-center gap-2 mb-1 flex-wrap">
              <span class="font-bold text-gray-800">${plan.name}</span>
              <span class="text-[10px] bg-gray-100 text-gray-500 px-2 py-0.5 rounded">${plan.code || ''}</span>
            </div>
            ${eligible
              ? '<span class="text-xs text-emerald-600 font-bold"><i class="bx bxs-check-circle"></i> คุณสมบัติผ่าน</span>'
              : `<span class="text-xs text-rose-500 font-bold"><i class="bx bxs-x-circle"></i> ไม่ผ่าน: ${failText || '-'}</span>`}
          </div>
        </div>
      </label>`;
  };

  primaryEl.innerHTML = state.plans.map(p => card(p, 'primary')).join('');
  backupEl.innerHTML  = state.plans.map(p => card(p, 'backup')).join('');

  document.querySelectorAll('input[name="primaryPlan"]').forEach(r => {
    r.addEventListener('change', e => {
      state.primaryPlan = e.target.value;
      document.querySelectorAll('.primary-plan-option').forEach(c => c.classList.remove('selected'));
      e.target.closest('.primary-plan-option')?.classList.add('selected');

      const selectedPlan = state.plans.find(p => String(p.id) === String(state.primaryPlan));
      const isEngChinese = selectedPlan && (
        selectedPlan.code === 'ENG_CHINESE' || 
        (selectedPlan.name && selectedPlan.name.includes('อังกฤษ') && selectedPlan.name.includes('จีน'))
      );

      const backupSec = document.getElementById('backupPlanSection');
      if (isEngChinese) {
        backupSec.classList.add('hidden');
        state.backupPlan = null;
        document.querySelectorAll('input[name="backupPlan"]').forEach(rb => { rb.checked = false; });
        document.querySelectorAll('.backup-plan-option').forEach(c => c.classList.remove('selected'));
      } else {
        backupSec.classList.remove('hidden');
      }
    });
  });

  document.querySelectorAll('input[name="backupPlan"]').forEach(r => {
    r.addEventListener('change', e => {
      state.backupPlan = e.target.value;
      document.querySelectorAll('.backup-plan-option').forEach(c => c.classList.remove('selected'));
      e.target.closest('.backup-plan-option')?.classList.add('selected');
    });
  });
}

/* ---------- เติมข้อมูลส่วนตัวนักเรียน ---------- */
function fillStudentInfo() {
  const s = state.student;
  const $ = id => document.getElementById(id);

  // ข้อมูลพื้นฐาน
  $('studentFullName').value = s.full_name || s.name || '';
  $('studentRoom').value     = s.room ? (String(s.room).includes('ม.') ? s.room : `ม.3/${s.room}`) : '';
  $('roStudentCode').value   = s.student_code || '';
  $('roCitizenId').value     = s.citizen_id || '';
  $('studentPhone').value    = s.phone || s.student_phone || '';

  // ข้อมูลเพิ่มเติม
  $('studentRace').value = s.ethnicity || s.race || 'ไทย';
  $('studentNationality').value = s.nationality || 'ไทย';
  $('studentReligion').value = s.religion || 'พุทธ';
  
  // ความพิการ
  if ($('studentDisability')) {
    $('studentDisability').value = s.disability_type || s.disability || '';
  }

  // ครอบครัว
  $('fatherName').value  = s.father_name || '';
  $('fatherPhone').value = s.father_phone || '';
  $('motherName').value  = s.mother_name || '';
  $('motherPhone').value = s.mother_phone || '';
  $('guardianName').value  = s.guardian_name || '';
  $('guardianPhone').value = s.guardian_phone || '';

  if (s.photo_url) {
    const img = $('photoPreview');
    Utils.setImage(img, s.photo_url, () => { img.classList.add('hidden'); $('photoPlaceholder').classList.remove('hidden'); });
    img.classList.remove('hidden');
    $('photoPlaceholder').classList.add('hidden');
    $('photoUrl').value = s.photo_url;
  }
}

/* ---------- TomSelect ---------- */
/* ---------- TomSelect ---------- */
async function initTomSelects() {
  let jobOptions = [];

  // 🌟 ดึงข้อมูลอาชีพจากฐานข้อมูล (Settings)
  try {
    const { data: jobs, error } = await sb.from('settings')
      .select('*')
      .eq('category', 'job')
      .eq('is_active', true)
      .order('sort_order');
      
    if (!error && jobs && jobs.length > 0) {
      jobOptions = jobs.map(j => ({ value: j.value, text: j.label || j.value }));
    }
  } catch (e) {
    console.warn('Failed to load job options:', e);
  }

  // ตั้งค่าให้ TomSelect มี Options ที่ดึงมา
  const commonConfig = { 
    options: jobOptions,
    create: true, 
    sortField: { field: "text", direction: "asc" }, 
    placeholder: "เลือกหรือพิมพ์เอง" 
  };
  
  new TomSelect("#fatherJob", commonConfig);
  new TomSelect("#motherJob", commonConfig);
  new TomSelect("#guardianJob", commonConfig);
  
  new TomSelect("#guardianRelation", {
    options: [
      { value: 'บิดา', text: 'บิดา' },
      { value: 'มารดา', text: 'มารดา' },
      { value: 'ปู่/ย่า/ตา/ยาย', text: 'ปู่/ย่า/ตา/ยาย' },
      { value: 'ลุง/ป้า/น้า/อา', text: 'ลุง/ป้า/น้า/อา' },
      { value: 'พี่/น้อง', text: 'พี่/น้อง' },
      { value: 'อื่นๆ', text: 'อื่นๆ' }
    ],
    create: true,
    placeholder: "เลือกหรือพิมพ์เอง"
  });

  // ส่วนของการคัดลอกข้อมูล (Copy Logic) ปล่อยไว้เหมือนเดิม
  const fCb = document.getElementById('copyFather');
  const mCb = document.getElementById('copyMother');

  const clearParent = () => {
    document.getElementById('guardianName').value = '';
    document.getElementById('guardianPhone').value = '';
    const relTS = document.getElementById('guardianRelation').tomselect;
    if (relTS) relTS.clear();
  };

  const copyFrom = (type) => {
    const prefix = type === 'father' ? 'father' : 'mother';
    document.getElementById('guardianName').value = document.getElementById(`${prefix}Name`).value;
    document.getElementById('guardianPhone').value = document.getElementById(`${prefix}Phone`).value;
    
    const jobTS = document.getElementById(`${prefix}Job`).tomselect;
    const parentJobTS = document.getElementById('guardianJob').tomselect;
    if (jobTS && parentJobTS) parentJobTS.setValue(jobTS.getValue(), true);

    const relTS = document.getElementById('guardianRelation').tomselect;
    if (relTS) relTS.setValue(type === 'father' ? 'บิดา' : 'มารดา', true);
  };

  if (fCb) fCb.addEventListener('change', () => {
    if (fCb.checked) { if (mCb) mCb.checked = false; copyFrom('father'); }
    else clearParent();
  });

  if (mCb) mCb.addEventListener('change', () => {
    if (mCb.checked) { if (fCb) fCb.checked = false; copyFrom('mother'); }
    else clearParent();
  });
}

/* ---------- ที่อยู่ AutoComplete ---------- */
function initAddressAutocomplete() {
  if (!window.jQuery || !jQuery.Thailand) {
    console.warn('jquery.Thailand.js ไม่ถูกโหลด');
    return;
  }

  jQuery.Thailand({
    database: 'https://earthchie.github.io/jquery.Thailand.js/jquery.Thailand.js/database/db.json',
    $search:   jQuery('#addrDistrict'), 
    $district: jQuery('#addrDistrict'),
    $amphoe:   jQuery('#addrAmphoe'),
    $province: jQuery('#addrProvince'),
    $zipcode:  jQuery('#addrZipcode')
  });

  jQuery('#addrDistrict').on('input', function() {
    if (this.value === '') {
      jQuery('#addrAmphoe').val('');
      jQuery('#addrProvince').val('');
      jQuery('#addrZipcode').val('');
    }
  });

  const s = state.student;
  if (!s) return;

  setTimeout(() => {
    const houseNo  = s.address_house_no || s.address_no || s.house_no || s.address_detail || '';
    const moo      = s.moo || s.moo_no || '';
    const street   = s.address_street || s.soi || s.street || '';
    const district = s.address_district || s.sub_district || s.subdistrict || s.tambon || s.district || '';
    const amphoe   = s.address_amphoe || s.amphoe || s.district || '';
    const province = s.address_province || s.province || '';
    const zipcode  = s.address_zipcode || s.zipcode || s.zip_code || s.postcode || s.postal_code || '';

    if (houseNo)  jQuery('#addrHouseNo').val(houseNo);
    if (moo)      jQuery('#addrMoo').val(moo);
    if (street)   jQuery('#addrStreet').val(street);
    if (district) jQuery('#addrDistrict').val(district);
    if (amphoe)   jQuery('#addrAmphoe').val(amphoe);
    if (province) jQuery('#addrProvince').val(province);
    if (zipcode)  jQuery('#addrZipcode').val(zipcode);
  }, 500); 
}

/* ---------- โหลดข้อมูลเดิม (โหมดแก้ไข) ---------- */
async function loadExistingApplication() {
  if (!editAppId) return;
  const app = state.existingApp;
  if (!app) return Swal.fire('ผิดพลาด', 'ไม่สามารถดึงข้อมูลใบสมัครเดิมได้', 'error');

  const $ = id => document.getElementById(id);

  // ที่อยู่
  $('addrHouseNo').value = app.address_house_no || '';
  $('addrMoo').value = app.moo || '';
  $('addrStreet').value = app.address_street || '';
  $('addrDistrict').value = app.address_district || '';
  $('addrAmphoe').value = app.address_amphoe || '';
  $('addrProvince').value = app.address_province || '';
  $('addrZipcode').value = app.address_zipcode || '';
  $('studentPhone').value = app.student_phone || '';

  // ข้อมูลเพิ่มเติม
  $('studentRace').value = app.ethnicity || app.race || '';
  $('studentNationality').value = app.nationality || '';
  $('studentReligion').value = app.religion || '';
  
  // 🌟 แก้บั๊ก Select แว็บแล้วหาย: ถ้าใบสมัครไม่มีค่า ให้ดึงจากข้อมูลนักเรียนตั้งต้นแทน
  if ($('studentDisability')) {
    const disVal = app.disability || state.student.disability_type || state.student.disability || '';
    $('studentDisability').value = disVal;
  }

  // ครอบครัว
  $('fatherName').value = app.father_name || '';
  $('fatherPhone').value = app.father_phone || '';
  $('motherName').value = app.mother_name || '';
  $('motherPhone').value = app.mother_phone || '';
  $('guardianName').value = app.guardian_name || '';
  $('guardianPhone').value = app.guardian_phone || '';
  
  const setTS = (id, val) => {
    const ts = document.getElementById(id).tomselect;
    if (ts && val) {
      if (!ts.options[val]) ts.addOption({ value: val, text: val });
      ts.setValue(val, true);
    }
  };
  setTS('fatherJob', app.father_job);
  setTS('motherJob', app.mother_job);
  setTS('guardianJob', app.guardian_job);
  setTS('guardianRelation', app.guardian_relation);

  // แผนการเรียน
  if (app.primary_plan_id) {
    const primaryRadio = document.querySelector(`input[name="primaryPlan"][value="${app.primary_plan_id}"]`);
    if (primaryRadio) { primaryRadio.checked = true; primaryRadio.dispatchEvent(new Event('change')); }
  }
  if (app.backup_plan_id) {
    const backupRadio = document.querySelector(`input[name="backupPlan"][value="${app.backup_plan_id}"]`);
    if (backupRadio) { backupRadio.checked = true; backupRadio.dispatchEvent(new Event('change')); }
  }

  // รูปภาพ
  if (app.photo_url) {
    Utils.setImage($('photoPreview'), app.photo_url, () => { $('photoPreview').classList.add('hidden'); $('photoPlaceholder').classList.remove('hidden'); });
    $('photoPreview').classList.remove('hidden');
    $('photoPlaceholder').classList.add('hidden');
    $('photoUrl').value = app.photo_url;
  }
}

/* ---------- จัดการรูปภาพ ---------- */
function previewPhoto(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) return Swal.fire('ไฟล์ไม่ถูกต้อง', 'กรุณาเลือกไฟล์รูปภาพ', 'warning');
  if (file.size > 2 * 1024 * 1024) return Swal.fire('ไฟล์ใหญ่เกินไป', 'ขนาดไม่เกิน 2MB', 'warning');

  const reader = new FileReader();
  reader.onload = (e) => {
    state.photoBase64 = e.target.result;
    const img = document.getElementById('photoPreview');
    img.src = e.target.result;
    img.classList.remove('hidden');
    document.getElementById('photoPlaceholder').classList.add('hidden');
    document.getElementById('photoData').value = e.target.result;
    document.getElementById('photoUrl').value = '';
  };
  reader.readAsDataURL(file);
}

async function uploadPhoto() {
  if (!state.photoBase64) return document.getElementById('photoUrl').value || null;
  
  if (!state.gasUrl || !state.gasFolderId) {
    console.error('ไม่พบ GAS URL หรือ Folder ID');
    return null;
  }
  
  try {
    const mime   = state.photoBase64.split(';')[0].split(':')[1];
    const base64 = state.photoBase64.split(',')[1];

    const payload = {
      action: 'upload',
      folderId: state.gasFolderId,
      fileName: `student_${state.student.student_code}_${Date.now()}.jpg`,
      mimeType: mime,
      base64: base64
    };

    const res = await fetch(state.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const result = await res.json();

    if (result && result.status === 'success' && result.url) {
      document.getElementById('photoUrl').value = result.url;
      document.getElementById('photoData').value = '';
      return result.url;
    }
    
    throw new Error(result?.message || 'Upload failed');
  } catch (e) {
    console.error('Photo upload failed:', e);
    return null;
  }
}

/* ---------- Submit Form ---------- */
document.getElementById('applyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.submitted) return;

  // 1. ตรวจสอบแผนการเรียนหลัก
  if (!state.primaryPlan) {
    Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบถ้วน', text: 'กรุณาเลือกแผนการเรียนหลัก (Primary Plan)', confirmButtonColor: '#2563eb' });
    document.getElementById('primaryPlanGrid').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (state.backupPlan && state.backupPlan === state.primaryPlan) {
    return Swal.fire('แจ้งเตือน', 'แผนสำรองต้องไม่ซ้ำกับแผนหลัก', 'warning');
  }
  
  // 2. ตรวจสอบ TomSelect ที่ติดตั้งบนช่อง Select (เพราะ required ของ HTML ใช้ไม่ได้)
  const tsRequired = [
    { id: 'fatherJob', name: 'อาชีพบิดา' },
    { id: 'motherJob', name: 'อาชีพมารดา' },
    { id: 'guardianJob', name: 'อาชีพผู้ปกครอง' },
    { id: 'guardianRelation', name: 'ความเกี่ยวข้องกับนักเรียน' }
  ];
  
  for (const item of tsRequired) {
    const el = document.getElementById(item.id);
    if (el && el.tomselect) {
      if (!el.tomselect.getValue()) {
        Swal.fire({ icon: 'warning', title: 'ข้อมูลไม่ครบถ้วน', text: `กรุณากรอก ${item.name}`, confirmButtonColor: '#2563eb' });
        el.closest('.glass-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
  }

  // 3. ตรวจสอบรูปภาพ
  if (!state.photoBase64 && !document.getElementById('photoUrl').value) {
    Swal.fire({ icon: 'warning', title: 'ยังไม่ได้อัปโหลดรูป', text: 'กรุณาอัปโหลดรูปถ่ายนักเรียนก่อนทำการส่งใบสมัคร', confirmButtonColor: '#2563eb' });
    document.getElementById('photoInput').closest('.glass-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  
  // 4. ยืนยันการบันทึก
  const ok = await Swal.fire({ icon: 'question', title: EDIT_MODE ? 'ยืนยันการบันทึกการแก้ไข?' : 'ยืนยันการส่งใบสมัคร?', text: 'กรุณาตรวจสอบข้อมูลให้ถูกต้องก่อนบันทึก', showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก' });
  if (!ok.isConfirmed) return;

  state.submitted = true;
  const btn = document.getElementById('submitBtn'); btn.disabled = true;
  Swal.fire({ title: 'กำลังบันทึกข้อมูล...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    let photoUrl = document.getElementById('photoUrl').value || null;
    if (state.photoBase64) {
      const up = await uploadPhoto(); 
      if (up) photoUrl = up;
      else throw new Error('ไม่สามารถอัปโหลดรูปภาพได้ กรุณาลองใหม่อีกครั้ง');
    }

    const s = state.student;
    const payload = {
      full_name:    document.getElementById('studentFullName').value.trim(),
      room:         document.getElementById('studentRoom').value.trim(),
      
      // ข้อมูลเพิ่มเติม
      race:         document.getElementById('studentRace').value.trim(),
      nationality:  document.getElementById('studentNationality').value.trim(),
      religion:     document.getElementById('studentReligion').value.trim(),
      disability:   document.getElementById('studentDisability').value,

      primary_plan_id: state.primaryPlan,
      backup_plan_id:  state.backupPlan || null,
      student_phone: document.getElementById('studentPhone').value.trim(),
      
      // ที่อยู่
      address_house_no: document.getElementById('addrHouseNo').value.trim(),
      moo:              document.getElementById('addrMoo').value.trim(),
      address_street:   document.getElementById('addrStreet').value.trim(),
      address_district: document.getElementById('addrDistrict').value.trim(),
      address_amphoe:   document.getElementById('addrAmphoe').value.trim(),
      address_province: document.getElementById('addrProvince').value.trim(),
      address_zipcode:  document.getElementById('addrZipcode').value.trim(),
      
      // ครอบครัว
      father_name: document.getElementById('fatherName').value.trim(),
      father_job:  document.getElementById('fatherJob').tomselect ? document.getElementById('fatherJob').tomselect.getValue() : '',
      father_phone: document.getElementById('fatherPhone').value.trim(),
      
      mother_name: document.getElementById('motherName').value.trim(),
      mother_job:  document.getElementById('motherJob').tomselect ? document.getElementById('motherJob').tomselect.getValue() : '',
      mother_phone: document.getElementById('motherPhone').value.trim(),
      
      guardian_name:  document.getElementById('guardianName').value.trim(),
      guardian_job:   document.getElementById('guardianJob').tomselect ? document.getElementById('guardianJob').tomselect.getValue() : '',
      guardian_phone: document.getElementById('guardianPhone').value.trim(),
      guardian_relation: document.getElementById('guardianRelation').tomselect ? document.getElementById('guardianRelation').tomselect.getValue() : '',
      
      photo_url: photoUrl
    };

    // ส่งผ่าน RPC — ฐานข้อมูลตรวจสิทธิ์ คะแนน และเกณฑ์แผนการเรียนเองฝั่งเซิร์ฟเวอร์
    const { data: res, error: rpcErr } = await sb.rpc(
      EDIT_MODE ? 'student_update_application' : 'student_submit_application',
      { p_student_code: String(s.student_code), p_citizen_id: String(s.citizen_id), p_data: payload }
    );
    if (rpcErr) throw new Error(rpcErr.message);
    if (!res || !res.success) throw new Error((res && res.message) || 'บันทึกใบสมัครไม่สำเร็จ');
    const result = res.application;

    if (EDIT_MODE) await Utils.logAction('แก้ไขใบสมัคร', payload.full_name, `เลขที่: ${result?.app_id || '-'}`);
    else await Utils.logAction('ส่งใบสมัคร', payload.full_name, `แผนหลัก: ${state.primaryPlan} | เลขที่: ${result?.app_id || '-'}`);

    await Swal.fire({ 
      icon: 'success', 
      title: EDIT_MODE ? 'บันทึกการแก้ไขสำเร็จ!' : 'ส่งใบสมัครสำเร็จ!', 
      html: EDIT_MODE ? 'ข้อมูลของคุณถูกอัปเดตเรียบร้อยแล้ว' : `เลขที่ใบสมัคร: <b>${result?.app_id || '-'}</b><br>สามารถติดตามสถานะได้ที่หน้าแดชบอร์ด`, 
      confirmButtonText: 'ไปที่แดชบอร์ด', 
      allowOutsideClick: false 
    });
    window.location.href = 'dashboard.html';

  } catch (err) {
    state.submitted = false; btn.disabled = false;
    console.error('[apply-form] submit error:', err);
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
});