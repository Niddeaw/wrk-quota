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
  // MISC HELPERS
  // ==========================================================
  escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  },

  // ---------- รูปจาก Google Drive ----------
  driveFileId(url) {
    const u = String(url || '');
    if (!/drive\.google\.com|docs\.google\.com|googleusercontent\.com/.test(u)) return null;
    const m = u.match(/\/d\/([\w-]{10,})/) || u.match(/[?&]id=([\w-]{10,})/);
    return m ? m[1] : null;
  },

  // ลิงก์ที่ใช้แสดงเป็นรูปได้จริง (ลิงก์ /view ของ Drive เป็นหน้าเว็บ ไม่ใช่ไฟล์รูป)
  imageCandidates(url) {
    const id = this.driveFileId(url);
    if (!id) return url ? [url] : [];
    return [
      `https://drive.google.com/thumbnail?id=${id}&sz=w1000`,
      `https://lh3.googleusercontent.com/d/${id}=w1000`,
      `https://drive.google.com/uc?export=view&id=${id}`,
    ];
  },

  // ใส่รูปลงใน <img> พร้อมลองลิงก์สำรองตามลำดับ (onFail เรียกเมื่อล้มเหลวทุกแบบ)
  setImage(img, url, onFail) {
    const list = this.imageCandidates(url);
    if (!list.length) { if (onFail) onFail(); return; }
    let i = 0;
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      i++;
      if (i < list.length) img.src = list[i];
      else { img.onerror = null; if (onFail) onFail(); }
    };
    img.src = list[0];
  },

  formatGrade(v) {
    if (v === null || v === undefined || v === '') return '-';
    const n = Number(v);
    if (isNaN(n)) return '-';
    return n.toFixed(2);
  },
};
