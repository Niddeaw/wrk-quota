// ============================================================
// Utilities — ใช้ร่วมทุกหน้า
// ============================================================
const Utils = {
  // ==========================================================
  // DATE FORMAT
  // ==========================================================
  formatThaiDate(str) {
    if (!str) return '-';
    const d = new Date(str);
    if (isNaN(d)) return '-';
    const m = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.',
               'ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  formatThaiDateTime(str) {
    if (!str) return '-';
    const d = new Date(str);
    if (isNaN(d)) return '-';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${this.formatThaiDate(str)} ${hh}:${mm}`;
  },

  // ==========================================================
  // STATUS BADGE (FontAwesome)
  // ==========================================================
  statusBadge(s) {
    if (s === 'APPROVED') {
      return '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">'
           + '<i class="fa-solid fa-circle-check"></i> อนุมัติแล้ว</span>';
    }
    if (s === 'REJECTED') {
      return '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">'
           + '<i class="fa-solid fa-circle-xmark"></i> ไม่อนุมัติ</span>';
    }
    return '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">'
         + '<i class="fa-solid fa-hourglass-half"></i> รอตรวจสอบ</span>';
  },

  // ==========================================================
  // LOGGING
  // ==========================================================
  async logAction(action, userName, detail) {
    try {
      await sb.from('system_logs').insert({
        action,
        user_name: userName || 'SYSTEM',
        detail,
      });
    } catch (e) { console.warn('log error', e); }
  },

  // ==========================================================
  // SYSTEM STATUS (เปิด/ปิดรับสมัคร)
  // ==========================================================
  async getSystemStatus() {
    try {
      const { data } = await sb.from('system_config')
        .select('value').eq('key', 'SYSTEM_OPEN').single();
      return data?.value !== 'FALSE';
    } catch { return true; }
  },

  async setSystemStatus(isOpen) {
    await sb.from('system_config').upsert({
      key: 'SYSTEM_OPEN',
      value: isOpen ? 'TRUE' : 'FALSE',
      updated_at: new Date().toISOString(),
    });
  },

  // ==========================================================
  // STUDY PLAN HELPERS
  // ==========================================================
  /**
   * ตรวจว่า�student ผ่านเงื่อนไขของ plan หรือไม่
   * @param {object} student — object ที่มี field gpa, score_math, ...
   * @param {object} plan — row จากตาราง study_plans
   * @returns {{ eligible: boolean, fails: Array<{subject,required,actual}> }}
   */
  checkPlanEligibility(student, plan) {
    const checks = [
      ['min_gpa',      'gpa',            'GPA'],
      ['min_math',     'score_math',     'คณิตศาสตร์'],
      ['min_science',  'score_science',  'วิทยาศาสตร์'],
      ['min_computer', 'score_computer', 'คอมพิวเตอร์'],
      ['min_social',   'score_social',   'สังคมศึกษาฯ'],
      ['min_pe',       'score_pe',       'สุขศึกษาฯ'],
      ['min_art',      'score_art',      'ศิลปะ'],
      ['min_career',   'score_career',   'การงานอาชีพ'],
      ['min_chinese',  'score_chinese',  'ภาษาจีน'],
      ['min_english',  'score_english',  'ภาษาอังกฤษ'],
    ];
    const fails = [];
    for (const [minField, scoreField, label] of checks) {
      const minVal = plan[minField];
      if (minVal == null) continue;
      const sVal = Number(student[scoreField] ?? 0);
      if (sVal < Number(minVal)) {
        fails.push({ subject: label, required: Number(minVal), actual: sVal });
      }
    }
    return { eligible: fails.length === 0, fails };
  },

  /**
   * ดึงแผนการเรียนทั้งหมด (เฉพาะ is_active = true ถ้า onlyActive)
   */
  async getStudyPlans(onlyActive = true) {
    let q = sb.from('study_plans').select('*').order('sort_order');
    if (onlyActive) q = q.eq('is_active', true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data || [];
  },

  // ==========================================================
  // LEGACY / DEPRECATED
  // ==========================================================
  /**
   * @deprecated ใช้กับ Walk-in schema เก่า — ไม่ใช้แล้ว
   *   ระบบใหม่ gen เลขที่นั่งสอบจาก sequence ใน DB
   *   (Quota70-XXX ผ่าน RPC student_submit_application)
   */
  getPrefix(student) {
    const room = student.room_type || '';
    const applicant = student.applicant_type || '';
    const zone = student.zone_type || '';
    if (room.includes('วิทยาศาสตร์พลังสิบ')) return '13';
    if (applicant.includes('ความสามารถพิเศษ')) return '22';
    if (zone.includes('ในเขต')) return '11';
    if (zone.includes('นอกเขต')) return '12';
    return '';
  },

  // ==========================================================
  // MISC HELPERS
  // ==========================================================
  escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  },

  formatNumber(v) {
    if (v === null || v === undefined || v === '') return '-';
    const n = Number(v);
    if (isNaN(n)) return '-';
    return n.toLocaleString('th-TH');
  },

  formatGrade(v) {
    if (v === null || v === undefined || v === '') return '-';
    const n = Number(v);
    if (isNaN(n)) return '-';
    return n.toFixed(2);
  },

  /**
   * Debounce helper (ใช้กับ input search)
   */
  debounce(fn, wait = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  },
};