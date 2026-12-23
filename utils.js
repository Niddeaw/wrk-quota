// ============================================================
// Utilities — ใช้ร่วมทุกหน้า
// ============================================================
const Utils = {
  // โหลดไลบรารี Excel เฉพาะตอนใช้งานจริง
  loadXLSX() {
    if (window.XLSX) return Promise.resolve();
    return this._xlsx || (this._xlsx = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = ok;
      s.onerror = () => { this._xlsx = null; s.remove(); fail(new Error('โหลดไลบรารี Excel ไม่สำเร็จ')); };
      document.head.appendChild(s);
    }));
  },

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

  formatGrade(v) {
    if (v === null || v === undefined || v === '') return '-';
    const n = Number(v);
    if (isNaN(n)) return '-';
    return n.toFixed(2);
  },
};
