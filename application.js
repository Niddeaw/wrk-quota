// ============================================================
// Application CRUD
// ============================================================
// ============================================================
// UploadUI — SweetAlert แสดงความคืบหน้าอัปโหลด (ไม่มีปุ่ม OK)
// ============================================================
const UploadUI = {
  open(title = 'กำลังอัปโหลด') {
    const cancelErr = () => Object.assign(new Error('ยกเลิกการอัปโหลดแล้ว'), { code: 'UPLOAD_CANCELED' });
    const $id = id => document.getElementById(id);
    const ctl = {
      paused: false, canceled: false, locked: false, xhr: null, _wake: null, cancelErr,
      status(t) { const e = $id('upText'); if (e) e.textContent = t; },
      progress(f) {
        const p = Math.round(Math.max(0, Math.min(1, f)) * 100);
        const b = $id('upBar'), t = $id('upPct');
        if (b) b.style.width = p + '%';
        if (t) t.textContent = p + '%';
      },
      buttons() {
        const set = (id, dis) => { const e = $id(id); if (e) e.disabled = dis; };
        set('upPause', this.locked || this.paused);
        set('upResume', this.locked || !this.paused);
        set('upCancel', this.locked);
      },
      async gate() {
        while (this.paused && !this.canceled) await new Promise(r => { this._wake = r; });
        if (this.canceled) throw cancelErr();
      },
      pause() { if (this.locked || this.paused) return; this.paused = true; this.status('หยุดชั่วคราว — กด "อัปโหลดต่อ" เพื่อดำเนินการต่อ'); if (this.xhr) this.xhr.abort(); this.buttons(); },
      resume() { if (!this.paused) return; this.paused = false; this.status('กำลังอัปโหลดต่อ...'); this.buttons(); if (this._wake) this._wake(); },
      cancel() { if (this.locked) return; this.canceled = true; this.paused = false; if (this.xhr) this.xhr.abort(); if (this._wake) this._wake(); },
      lock(msg) { this.locked = true; this.progress(1); this.status(msg || 'กำลังบันทึกใบสมัคร...'); this.buttons(); },
    };
    const btn = 'px-4 h-10 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
    Swal.fire({
      title,
      html: `<div class="text-left">
        <div class="w-full h-3 bg-gray-100 rounded-full overflow-hidden mb-2"><div id="upBar" class="h-3 bg-[#465fff] rounded-full" style="width:0%;transition:width .2s"></div></div>
        <div class="flex justify-between text-sm text-gray-600 mb-4"><span id="upText">เตรียมอัปโหลด...</span><b id="upPct" class="text-[#465fff]">0%</b></div>
        <div class="flex gap-2 justify-center">
          <button type="button" id="upPause" class="${btn} bg-amber-500 hover:bg-amber-600 text-white"><i class="bx bx-pause mr-1"></i> หยุดชั่วคราว</button>
          <button type="button" id="upResume" disabled class="${btn} bg-[#465fff] hover:bg-[#3641f5] text-white"><i class="bx bx-play mr-1"></i> อัปโหลดต่อ</button>
          <button type="button" id="upCancel" class="${btn} bg-white border border-gray-300 hover:bg-gray-50 text-rose-600"><i class="bx bx-x mr-1"></i> ยกเลิก</button>
        </div></div>`,
      showConfirmButton: false, showCancelButton: false, allowOutsideClick: false, allowEscapeKey: false,
      didOpen: () => {
        $id('upPause').onclick = () => ctl.pause();
        $id('upResume').onclick = () => ctl.resume();
        $id('upCancel').onclick = () => ctl.cancel();
      }
    });
    return ctl;
  }
};

const App = {
  async checkDuplicate(citizenId, excludeAppId = null) {
    if (!excludeAppId) {
      // ผู้สมัครใหม่ยังไม่ได้ล็อกอิน (อ่านตาราง applications โดยตรงไม่ได้ เพราะ RLS) → ถามผ่านฟังก์ชันในฐานข้อมูล
      const { data: has, error: e } = await sb.rpc('citizen_has_application', { cid: citizenId });
      if (e) throw e;
      return !!has;
    }
    let q = sb.from('applications').select('app_id').eq('citizen_id', citizenId);
    if (excludeAppId) q = q.neq('app_id', excludeAppId);
    const { data, error } = await q;
    if (error) throw error;
    return data.length > 0;
  },

  // ---------- ตัวเลือก dropdown จากตาราง settings ----------
  async getSettings(category) {
    const { data, error } = await sb.from('settings').select('*')
      .eq('category', category).eq('is_active', true).order('sort_order', { ascending: true });
    if (error) throw error;
    return data || [];
  },

  // ---------- ค้นหาโรงเรียนจากตาราง schools (ค้นฝั่งฐานข้อมูล ไม่โหลดทั้งหมด) ----------
  // พิมพ์หลายคำได้ เช่น "บ้านหนองแซง นครราชสีมา" (ทุกคำต้องตรง ชื่อ/ตำบล/อำเภอ/จังหวัด)
  async searchSchools(term, limit = 30) {
    const parts = String(term || '').trim().split(/\s+/).filter(Boolean).slice(0, 5);
    if (!parts.length) return [];
    let q = sb.from('schools')
      .select('school_code,name,sub_district,district,province,zipcode')
      .order('name', { ascending: true }).limit(limit);
    parts.forEach(p => { q = q.ilike('search_text', `%${p.replace(/[\\%_]/g, m => '\\' + m)}%`); });
    const { data, error } = await q;
    if (error) throw error;
    return (data || []).map(s => ({
      value: s.school_code, text: s.name, name: s.name,
      sub_district: s.sub_district || '', district: s.district || '',
      province: s.province || '', zipcode: s.zipcode || '',
      addr: `ต.${s.sub_district || '-'} อ.${s.district || '-'} จ.${s.province || '-'}${s.zipcode ? ' ' + s.zipcode : ''}`,
    }));
  },

  // ---------- ตั้งค่า GAS (เก็บใน system_config) ----------
  GAS_KEYS: ['GAS_URL',
    'M1_UPLOAD_FOLDER', 'M1_PDF_TEMPLATE', 'M1_PDF_FOLDER',
    'M4_UPLOAD_FOLDER', 'M4_PDF_TEMPLATE', 'M4_PDF_FOLDER'],

  async getGasConfigAll() {
    const { data, error } = await sb.from('system_config').select('key,value').in('key', this.GAS_KEYS);
    if (error) throw error;
    const m = {};
    (data || []).forEach(r => { m[r.key] = (r.value || '').trim(); });
    return m;
  },

  // grade: 'ม.1' | 'ม.4'  → { url, folderId, templateId, pdfFolderId }
  async getGasConfig(grade) {
    const p = grade === 'ม.4' ? 'M4' : 'M1';
    const m = await this.getGasConfigAll();
    return {
      url: m.GAS_URL || '',
      folderId: m[p + '_UPLOAD_FOLDER'] || '',
      templateId: m[p + '_PDF_TEMPLATE'] || '',
      pdfFolderId: m[p + '_PDF_FOLDER'] || '',
    };
  },

  // ---------- บีบอัดรูปก่อนอัปโหลด (ลดขนาด/กัน GAS timeout) ----------
  compressImage(file, maxSize = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        let { width: w, height: h } = img;
        const scale = Math.min(1, maxSize / Math.max(w, h));
        w = Math.round(w * scale); h = Math.round(h * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้')); };
      img.src = url;
    });
  },

  async callGas(gasUrl, payload) {
    const res = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('เชื่อมต่อ GAS ไม่สำเร็จ (HTTP ' + res.status + ')');
    const json = await res.json();
    if (json.status !== 'success') throw new Error(json.message || 'GAS ตอบกลับผิดพลาด');
    return json;
  },

  async callGasAbortable(gasUrl, payload, ctl, onFrac) {
    const ac = new AbortController();
    ctl.xhr = { abort: () => ac.abort() };
    const body = JSON.stringify(payload);
    const t0 = Date.now();
    const tau = 3000 + body.length / 250;
    const tick = setInterval(() => onFrac(1 - Math.exp(-(Date.now() - t0) / tau)), 150);
    const killer = setTimeout(() => { ctl._timeout = true; ac.abort(); }, 180000);
    try {
      const res = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body, signal: ac.signal,
      });
      if (!res.ok) throw new Error('เชื่อมต่อ GAS ไม่สำเร็จ (HTTP ' + res.status + ')');
      const j = await res.json();
      if (j.status !== 'success') throw new Error(j.message || 'GAS ตอบกลับผิดพลาด');
      return j;
    } catch (e) {
      if (e.name === 'AbortError') {
        if (ctl._timeout) { ctl._timeout = false; throw new Error('การอัปโหลดหมดเวลา กรุณาลองใหม่'); }
        throw Object.assign(new Error('aborted'), { aborted: true });
      }
      throw e;
    } finally {
      clearInterval(tick); clearTimeout(killer); ctl.xhr = null;
    }
  },

  async uploadDocuments(citizenId, files, gas, ctl = null) {
    const defs = [
      { key: 'photo',      suffix: 'photo',      col: 'photo_url',      label: 'รูปนักเรียน' },
      { key: 'id_card',    suffix: 'idcard',     col: 'id_card_url',    label: 'รูปบัตรประชาชน' },
      { key: 'transcript', suffix: 'transcript', col: 'transcript_url', label: 'หลักฐานผลการเรียน' },
    ];
    const todo = defs.filter(d => files && files[d.key]);
    const out = {};
    for (let i = 0; i < todo.length; i++) {
      const d = todo[i];
      if (ctl) { await ctl.gate(); ctl.status(`กำลังอัปโหลด${d.label} (${i + 1}/${todo.length})`); ctl.progress(i / todo.length); }
      const { base64, mimeType } = await this.compressImage(files[d.key]);
      const payload = {
        action: 'upload',
        folderId: gas.folderId,
        fileName: `${citizenId}_${d.suffix}.jpg`,
        mimeType, base64,
      };
      let r;
      if (!ctl) {
        r = await this.callGas(gas.url, payload);
      } else {
        for (;;) {
          await ctl.gate();
          try {
            r = await this.callGasAbortable(gas.url, payload, ctl, f => ctl.progress((i + f * 0.9) / todo.length));
            break;
          } catch (e) {
            if (e.aborted) { if (ctl.canceled) throw ctl.cancelErr(); continue; }
            throw e;
          }
        }
      }
      out[d.col] = r.url;
      if (ctl) ctl.progress((i + 1) / todo.length);
    }
    return out;
  },

  buildPdfReplacements(d) {
    const r = {};
    Object.entries(d).forEach(([k, v]) => { r[`{{${k.toUpperCase()}}}`] = v == null ? '' : String(v); });
    const addr = (a) => `${a.h || '-'} ม.${a.m || '-'} ซ.${a.s || '-'} ต.${a.sd || '-'} อ.${a.d || '-'} จ.${a.p || '-'} ${a.z || ''}`.trim();
    r['{{FULL_NAME}}'] = `${d.prefix || ''}${d.first_name || ''} ${d.last_name || ''}`.trim();
    r['{{DOB_THAI}}'] = d.dob ? Utils.formatThaiDate(d.dob) : '-';
    r['{{CREATED_THAI}}'] = Utils.formatThaiDate(d.created_at || new Date().toISOString());
    r['{{ADDRESS}}'] = addr({ h: d.house_no, m: d.moo, s: d.soi, sd: d.sub_district, d: d.district, p: d.province, z: d.zipcode });
    r['{{CURRENT_ADDRESS}}'] = addr({ h: d.current_house_no, m: d.current_moo, s: d.current_soi, sd: d.current_sub_district, d: d.current_district, p: d.current_province, z: d.current_zipcode });
    r['{{PHOTO_IMAGE}}'] = d.photo_url || '';
    r['{{ID_CARD_IMAGE}}'] = d.id_card_url || '';
    r['{{TRANSCRIPT_IMAGE}}'] = d.transcript_url || '';
    return r;
  },

  async generatePdf(appData, gas) {
    return this.callGas(gas.url, {
      action: 'generate_pdf',
      templateId: gas.templateId,
      pdfFolderId: gas.pdfFolderId,
      fileName: appData.app_id,
      replacements: this.buildPdfReplacements(appData),
    });
  },

  async create(formData, files = null, gas = null, onProgress = null, ctl = null) {
    const say = (m) => { try { if (onProgress) onProgress(m); } catch (_) {} };
    const user = Auth.getUser();
    const fullName = `${formData.prefix||''}${formData.first_name} ${formData.last_name}`.trim();

    if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อน');

    let urls = {};
    if (files && gas) {
      if (!gas.url || !gas.folderId) throw new Error('ยังไม่ได้ตั้งค่า URL GAS หรือโฟลเดอร์อัปโหลด');
      say('กำลังอัปโหลดเอกสาร...');
      urls = await this.uploadDocuments(formData.citizen_id, files, gas, ctl);
      if (ctl) ctl.lock('กำลังบันทึกใบสมัคร...');
    }

    say('กำลังบันทึกใบสมัคร...');
    const payload = { ...formData, ...urls, status: 'PENDING', recorded_by: fullName };
    delete payload.role;

    const { data, error } = await sb.from('applications').insert(payload).select().single();
    if (error) throw new Error(error.message);

    await Utils.logAction('สมัครเรียนใหม่ (ออนไลน์)', fullName, `สร้างใบสมัคร: ${data.app_id}`);
    return data;
  },

  async updateOwn(appId, formData, files = null, gas = null, onProgress = null, ctl = null) {
    const say = (m) => { try { if (onProgress) onProgress(m); } catch (_) {} };
    const user = Auth.getUser();
    if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อน');

    const current = await this.getByAppId(appId);
    if (!current) throw new Error('ไม่พบใบสมัคร');
    if (current.citizen_id !== user.citizen_id) throw new Error('ไม่มีสิทธิ์แก้ไขใบสมัครนี้');
    if (current.status === 'APPROVED') throw new Error('ใบสมัครได้รับการอนุมัติแล้ว ไม่สามารถแก้ไขได้');

    let urls = {};
    if (files && Object.values(files).some(Boolean)) {
      if (!gas || !gas.url || !gas.folderId) throw new Error('ยังไม่ได้ตั้งค่า URL GAS หรือโฟลเดอร์อัปโหลด');
      say('กำลังอัปโหลดเอกสาร...');
      urls = await this.uploadDocuments(current.citizen_id, files, gas, ctl);
      if (ctl) ctl.lock('กำลังบันทึกการแก้ไข...');
    }

    const updates = { ...formData, ...urls, updated_at: new Date().toISOString() };
    ['id','app_id','created_at','role','citizen_id','grade_level','student_code','reading_eval',
     'reject_reason','exam_room','recorded_by','status','exam_result','exam_result_at'].forEach(k => delete updates[k]);
    if (current.status === 'REJECTED') updates.status = 'PENDING';

    say('กำลังบันทึกการแก้ไข...');
    const { data, error } = await sb.from('applications').update(updates).eq('app_id', appId).select().single();
    if (error) throw new Error(error.message);

    const fullName = `${data.prefix || ''}${data.first_name || ''} ${data.last_name || ''}`.trim();
    await Utils.logAction('แก้ไขใบสมัคร (ผู้สมัคร)', fullName, `อัปเดต: ${appId}`);
    return data;
  },

  async getByCitizen(citizenId) {
    const { data, error } = await sb.from('applications').select('*').eq('citizen_id', citizenId).maybeSingle();
    if (error) throw error;
    return data;
  },

  async getByAppId(appId) {
    const { data, error } = await sb.from('applications').select('*').eq('app_id', appId).maybeSingle();
    if (error) throw error;
    return data;
  },

  async getAll() {
    const { data, error } = await sb.from('applications').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async update(appId, formData, adminName) {
    const updates = { ...formData, updated_at: new Date().toISOString() };
    delete updates.id; delete updates.app_id; delete updates.created_at; delete updates.role;
    if (adminName) updates.recorded_by = adminName;

    const { data, error } = await sb.from('applications').update(updates).eq('app_id', appId).select().single();
    if (error) throw new Error(error.message);

    await Utils.logAction('แก้ไขใบสมัคร', adminName || 'SELF', `อัปเดต: ${appId}`);
    return data;
  },

  async updateStatus(appId, status, studentCode, readingEval, adminName, rejectReason = null) {
    const updates = { status, updated_at: new Date().toISOString() };
    if (adminName) updates.recorded_by = adminName;
    if (readingEval) updates.reading_eval = readingEval;

    if (status === 'REJECTED') {
      // 🌟 เคลียร์ข้อมูลการสอบทิ้ง เพื่อให้คนอื่นสามารถใช้เลขสอบนี้ได้
      updates.reject_reason = rejectReason;
      updates.student_code = null;
      updates.exam_room = null;
    } else if (status === 'APPROVED') {
      // 🌟 ล้างเหตุผลการไม่อนุมัติทิ้ง
      updates.reject_reason = null;
      updates.student_code = studentCode;
    }

    if (studentCode) {
      const { data: dup } = await sb.from('applications').select('app_id').eq('student_code', studentCode).neq('app_id', appId);
      if (dup && dup.length > 0) throw new Error(`เลขประจำตัวผู้เข้าสอบ "${studentCode}" ถูกใช้งานไปแล้ว`);
    }

    const { data, error } = await sb.from('applications').update(updates).eq('app_id', appId).select().single();
    if (error) throw new Error(error.message);

    const logDetail = status === 'REJECTED' ? `${appId} → ${status} (เหตุผล: ${rejectReason})` : `${appId} → ${status}`;
    await Utils.logAction('เปลี่ยนสถานะใบสมัคร', adminName || 'SYSTEM', logDetail);
    return data;
  },

  async setExamResults(appIds, result, adminName) {
    const now = new Date().toISOString();
    const upd = { exam_result: result || null, exam_result_at: result ? now : null, updated_at: now };
    if (adminName) upd.recorded_by = adminName;
    for (let i = 0; i < appIds.length; i += 100) {
      const { error } = await sb.from('applications').update(upd).in('app_id', appIds.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
    await Utils.logAction('บันทึกผลสอบ (หลายรายการ)', adminName || 'SYSTEM', `${result || 'ล้างผล'}: ${appIds.length} รายการ`);
  },

  async delete(appId, adminName) {
    const { error } = await sb.from('applications').delete().eq('app_id', appId);
    if (error) throw new Error(error.message);
    await Utils.logAction('ลบใบสมัคร', adminName || 'SUPERUSER', `ลบ: ${appId}`);
  }
};