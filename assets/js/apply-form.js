/* ============================================================
   apply-form.js — ฉบับสมบูรณ์ (SweetAlert & บังคับอัปโหลดรูป)
   ============================================================ */

const AUTH_USER = Auth.requireAuth(null, ['STUDENT']);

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
  submitted: false
};

window.previewPhoto = previewPhoto;

if (AUTH_USER) init();

async function init() {
  try {
    try {
      const isOpen = await Utils.getSystemStatus();
      if (!isOpen) {
        await Swal.fire({ icon: 'info', title: 'ระบบปิดรับสมัคร', text: 'กรุณาติดต่อฝ่ายทะเบียน', confirmButtonText: 'กลับหน้าหลัก' });
        return (window.location.href = 'dashboard.html');
      }
    } catch (e) { console.warn('getSystemStatus failed:', e); }

    const student = await loadStudent();
    state.student = student;

    if (student.status === 'BLOCK') {
      await Swal.fire({ icon: 'error', title: 'ไม่สามารถสมัครได้', text: student.block_reason || 'คุณถูกระงับสิทธิ์', confirmButtonText: 'กลับหน้าหลัก' });
      return (window.location.href = 'dashboard.html');
    }

    const { data: existingRows } = await sb.from('applications').select('id,app_id').eq('student_code', student.student_code).limit(1);
    if (existingRows && existingRows.length > 0) {
      await Swal.fire({ icon: 'info', title: 'ส่งใบสมัครแล้ว', html: `คุณได้ส่งใบสมัครแล้ว (เลขที่: <b>${existingRows[0].app_id || '-'}</b>)`, confirmButtonText: 'ดูสถานะ' });
      return (window.location.href = 'dashboard.html');
    }

    try {
      state.plans = await Utils.getStudyPlans(true);
      if (!state.plans || !state.plans.length) state.plans = await Utils.getStudyPlans(false);
    } catch (e) {
      state.plans = await Utils.getStudyPlans(false);
    }

    const { data: gasCfg } = await sb.from('system_config').select('value').eq('key', 'GAS_URL').limit(1);
    state.gasUrl = gasCfg && gasCfg[0] ? gasCfg[0].value : null;

    renderScores();
    renderPlans();
    fillStudentInfo();        
    initAddressAutocomplete(); 
    await initGuardianTools();

  } catch (e) {
    console.error('[apply-form] init error:', e);
    Swal.fire('ผิดพลาด', e.message, 'error');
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

/* ---------- Scores ---------- */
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

/* ---------- Eligibility & Plans ---------- */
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
      
      // ซ่อนข้อความแจ้งเตือนเมื่อผู้ใช้เลือกแผนแล้ว (ถึงแม้จะเปลี่ยนไปใช้ SweetAlert แต่ซ่อนไว้เพื่อความสะอาด)
      const errEl = document.getElementById('errPrimary');
      if (errEl) errEl.classList.add('hidden');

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

/* ---------- Fill Student Info (ข้อมูลทั่วไป) ---------- */
function fillStudentInfo() {
  const s = state.student;
  const $ = id => document.getElementById(id);

  // ข้อมูลส่วนตัว
  $('studentFullName').value = s.full_name || s.name || '';
  $('studentRoom').value     = s.room ? `ม.3/${s.room}` : '';
  $('roStudentCode').value   = s.student_code || '';
  $('roCitizenId').value     = s.citizen_id || '';
  $('studentPhone').value    = s.phone || s.student_phone || '';

  // ข้อมูลครอบครัว
  $('fatherName').value  = s.father_name || '';
  $('fatherJob').value   = s.father_job || '';
  $('fatherPhone').value = s.father_phone || '';

  $('motherName').value  = s.mother_name || '';
  $('motherJob').value   = s.mother_job || '';
  $('motherPhone').value = s.mother_phone || '';

  $('guardianName').value  = s.guardian_name || '';
  $('guardianJob').value   = s.guardian_job || '';
  $('guardianPhone').value = s.guardian_phone || '';

  if (s.photo_url) {
    const img = $('photoPreview');
    img.src = s.photo_url;
    img.classList.remove('hidden');
    $('photoPlaceholder').classList.add('hidden');
    $('photoUrl').value = s.photo_url;
  }
}

/* ---------- ผู้ปกครอง: คัดลอกจากบิดา/มารดา + ความเกี่ยวข้อง (Tom Select) ---------- */
let relationTS = null;
const jobTS = {};

async function loadSettingOptions(cat) {
  try {
    const { data, error } = await sb.from('settings').select('value,label')
      .eq('category', cat).eq('is_active', true).order('sort_order', { ascending: true });
    if (error) throw error;
    return [...new Set((data || []).map(o => (o.label || o.value || '').trim()).filter(Boolean))];
  } catch (e) { console.warn('โหลดตัวเลือก ' + cat + ' ไม่สำเร็จ:', e); return []; }
}

// dropdownParent:'body' + z-index สูง → รายการไม่ถูกการ์ด/ส่วนอื่นบัง
function makeTS(id, opts) {
  return new TomSelect('#' + id, {
    options: opts.map(t => ({ value: t, text: t })),
    create: true,            // พิมพ์เพิ่มเองได้
    maxItems: 1,
    persist: false,
    placeholder: 'เลือกหรือพิมพ์เอง',
    dropdownParent: 'body',
    createFilter: v => v.trim().length > 0
  });
}

function setTS(ts, v) {
  if (!v) return ts.clear(true);
  if (!ts.options[v]) ts.addOption({ value: v, text: v });
  ts.setValue(v, true);
}

async function initGuardianTools() {
  const $ = id => document.getElementById(id);
  const s = state.student || {};

  const [relOpts, jobOpts] = await Promise.all([loadSettingOptions('relation'), loadSettingOptions('job')]);

  relationTS = makeTS('guardianRelation', relOpts);
  jobTS.father = makeTS('fatherJob', jobOpts);
  jobTS.mother = makeTS('motherJob', jobOpts);
  jobTS.guardian = makeTS('guardianJob', jobOpts);

  // ค่าเริ่มต้นจากข้อมูลนักเรียน
  setTS(relationTS, s.guardian_relation || '');
  setTS(jobTS.father, s.father_job || '');
  setTS(jobTS.mother, s.mother_job || '');
  setTS(jobTS.guardian, s.guardian_job || '');

  // ติ๊กคัดลอกข้อมูลบิดา/มารดา
  const GN = $('guardianName'), GP = $('guardianPhone');
  const src = {
    father: { name: $('fatherName'), phone: $('fatherPhone'), rel: 'บิดา' },
    mother: { name: $('motherName'), phone: $('motherPhone'), rel: 'มารดา' }
  };
  const cbF = $('copyFather'), cbM = $('copyMother');
  let backup = null, active = null;

  const lock = on => {
    [GN, GP].forEach(el => { el.readOnly = on; el.classList.toggle('readonly-field', on); });
    [jobTS.guardian, relationTS].forEach(ts => {
      on ? ts.lock() : ts.unlock();
      ts.wrapper.classList.toggle('locked', on);
    });
  };
  const sync = () => {
    if (!active) return;
    GN.value = src[active].name.value;
    GP.value = src[active].phone.value;
    setTS(jobTS.guardian, jobTS[active].getValue());
  };
  const apply = which => {
    if (!active) backup = { name: GN.value, phone: GP.value, job: jobTS.guardian.getValue(), rel: relationTS.getValue() };
    active = which; sync(); setTS(relationTS, src[which].rel); lock(true);
  };
  const release = () => {
    active = null; lock(false);
    if (backup) { GN.value = backup.name; GP.value = backup.phone; setTS(jobTS.guardian, backup.job); setTS(relationTS, backup.rel); }
    backup = null;
  };

  cbF.addEventListener('change', () => { if (cbF.checked) { cbM.checked = false; apply('father'); } else release(); });
  cbM.addEventListener('change', () => { if (cbM.checked) { cbF.checked = false; apply('mother'); } else release(); });

  // แก้ข้อมูลบิดา/มารดาหลังติ๊ก → ผู้ปกครองตามทันที
  ['father', 'mother'].forEach(k => {
    src[k].name.addEventListener('input', () => { if (active === k) sync(); });
    src[k].phone.addEventListener('input', () => { if (active === k) sync(); });
    jobTS[k].on('change', () => { if (active === k) sync(); });
  });
}

/* ---------- Address Auto Complete & Fill Address ---------- */
function initAddressAutocomplete() {
  if (!window.jQuery || !jQuery.Thailand) {
    console.warn('jquery.Thailand.js ไม่ถูกโหลด');
    return;
  }

  // 1. ผูก AutoComplete กับช่องตำบล
  jQuery.Thailand({
    database: 'https://earthchie.github.io/jquery.Thailand.js/jquery.Thailand.js/database/db.json',
    $search:   jQuery('#addrDistrict'), 
    $district: jQuery('#addrDistrict'),
    $amphoe:   jQuery('#addrAmphoe'),
    $province: jQuery('#addrProvince'),
    $zipcode:  jQuery('#addrZipcode')
  });

  // 2. ถ้านักเรียนลบข้อความในช่องตำบล ให้ล้างช่องอื่นด้วย
  jQuery('#addrDistrict').on('input', function() {
    if (this.value === '') {
      jQuery('#addrAmphoe').val('');
      jQuery('#addrProvince').val('');
      jQuery('#addrZipcode').val('');
    }
  });

  // 3. หน่วงเวลาเพื่อรอให้ Plugin เคลียร์ค่าช่องค้นหาเสร็จก่อน แล้วค่อยเติมข้อมูลจาก DB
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

/* ---------- Photo Preview & Upload ---------- */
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
  if (!state.gasUrl) return null;
  try {
    const mime   = state.photoBase64.split(';')[0].split(':')[1];
    const base64 = state.photoBase64.split(',')[1];
    const res = await fetch(state.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'upload_photo', student_code: state.student.student_code, filename: `student_${state.student.student_code}_${Date.now()}.jpg`, mimeType: mime, data: base64 })
    });
    const result = await res.json();
    if (result && result.success && result.fileUrl) {
      document.getElementById('photoUrl').value = result.fileUrl;
      document.getElementById('photoData').value = '';
      return result.fileUrl;
    }
    throw new Error(result?.message || 'Upload failed');
  } catch (e) { console.error('Photo upload failed:', e); return null; }
}

/* ---------- Submit ---------- */
document.getElementById('applyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.submitted) return;

  // 🌟 1. ตรวจสอบแผนการเรียนหลัก (ใช้ SweetAlert)
  if (!state.primaryPlan) {
    Swal.fire({
      icon: 'warning',
      title: 'ข้อมูลไม่ครบถ้วน',
      text: 'กรุณาเลือกแผนการเรียนหลัก (Primary Plan)',
      confirmButtonColor: '#2563eb'
    });
    
    // เลื่อนหน้าจอไปที่ส่วนเลือกแผนเพื่อให้เห็นชัดเจน
    const planSection = document.getElementById('primaryPlanGrid');
    if (planSection) planSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (state.backupPlan && state.backupPlan === state.primaryPlan) {
    return Swal.fire('แจ้งเตือน', 'แผนสำรองต้องไม่ซ้ำกับแผนหลัก', 'warning');
  }
  
  // 🌟 2. บังคับอัปโหลดรูปภาพ (ห้ามข้าม)
  if (!state.photoBase64 && !document.getElementById('photoUrl').value) {
    Swal.fire({
      icon: 'warning',
      title: 'ยังไม่ได้อัปโหลดรูป',
      text: 'กรุณาอัปโหลดรูปถ่ายนักเรียนก่อนทำการส่งใบสมัคร',
      confirmButtonColor: '#2563eb'
    });
    
    // เลื่อนหน้าจอไปที่ส่วนรูปภาพ
    const photoSection = document.getElementById('photoInput');
    if (photoSection) photoSection.closest('.glass-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  
  const ok = await Swal.fire({ icon: 'question', title: 'ยืนยันการส่งใบสมัคร?', text: 'เมื่อส่งแล้วจะไม่สามารถแก้ไขข้อมูลได้', showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก' });
  if (!ok.isConfirmed) return;

  state.submitted = true;
  const btn = document.getElementById('submitBtn'); btn.disabled = true;
  Swal.fire({ title: 'กำลังส่งใบสมัคร...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    let photoUrl = document.getElementById('photoUrl').value || null;
    if (state.photoBase64) {
      const up = await uploadPhoto(); if (up) photoUrl = up;
    }

    const s = state.student;
    const payload = {
      student_code: s.student_code,
      citizen_id:   s.citizen_id,
      full_name:    document.getElementById('studentFullName').value.trim(),
      room:         document.getElementById('studentRoom').value.trim(),
      primary_plan_id: state.primaryPlan,
      backup_plan_id:  state.backupPlan || null,
      status: 'PENDING',
      gpa: s.gpa, math: s.math, science: s.science, computer: s.computer,
      social: s.social, pe: s.pe, art: s.art, career: s.career, chinese: s.chinese, english: s.english,
      student_phone: document.getElementById('studentPhone').value.trim(),
      
      // ที่อยู่
      address_house_no: document.getElementById('addrHouseNo').value.trim(),
      moo:              document.getElementById('addrMoo').value.trim(),
      address_street:   document.getElementById('addrStreet').value.trim(),
      address_district: document.getElementById('addrDistrict').value.trim(),
      address_amphoe:   document.getElementById('addrAmphoe').value.trim(),
      address_province: document.getElementById('addrProvince').value.trim(),
      address_zipcode:  document.getElementById('addrZipcode').value.trim(),
      
      father_name: document.getElementById('fatherName').value.trim(),
      father_job:  document.getElementById('fatherJob').value.trim(),
      father_phone: document.getElementById('fatherPhone').value.trim(),
      mother_name: document.getElementById('motherName').value.trim(),
      mother_job:  document.getElementById('motherJob').value.trim(),
      mother_phone: document.getElementById('motherPhone').value.trim(),
      guardian_name:  document.getElementById('guardianName').value.trim(),
      guardian_job:   document.getElementById('guardianJob').value.trim(),
      guardian_phone: document.getElementById('guardianPhone').value.trim(),
      guardian_relation: document.getElementById('guardianRelation').value.trim(),
      photo_url: photoUrl
    };

    const { data: insertedArr, error } = await sb.from('applications').insert(payload).select('id,app_id').limit(1);
    if (error) throw error;
    const inserted = insertedArr && insertedArr[0];

    await Utils.logAction('ส่งใบสมัคร', payload.full_name, `แผนหลัก: ${state.primaryPlan} | เลขที่: ${inserted?.app_id || '-'}`);

    await Swal.fire({ icon: 'success', title: 'ส่งใบสมัครสำเร็จ!', html: `เลขที่ใบสมัคร: <b>${inserted?.app_id || '-'}</b><br>สามารถติดตามสถานะได้ที่หน้าแดชบอร์ด`, confirmButtonText: 'ไปที่แดชบอร์ด', allowOutsideClick: false });
    window.location.href = 'dashboard.html';

  } catch (err) {
    state.submitted = false; btn.disabled = false;
    console.error('[apply-form] submit error:', err);
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
});