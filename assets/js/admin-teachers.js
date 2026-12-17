// ============================================================
// admin-teachers.js — จัดการครูที่ปรึกษา (เฉพาะ Super Admin)
// ============================================================
const user = Auth.requireAuth(['SUPERUSER']);
const esc = Utils.escapeHtml;
const teacherCache = new Map();
let teachers = [];

if (user) {
  document.getElementById('adminName').textContent = user.name || user.citizen_id;
  loadTeachers();
}

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------
// "ม.3/1", "3/1", "1", "1,2", "ม.3/1, ม.3/2" → "1" / "1,2"
function parseRooms(text) {
  const nums = String(text == null ? '' : text)
    .split(/[,;،]|\s+และ\s+/)
    .map(tok => {
      tok = tok.trim();
      if (!tok) return null;
      const part = tok.includes('/') ? tok.split('/').pop() : tok;
      const m = part.match(/\d+/);
      return m ? String(parseInt(m[0], 10)) : null;
    })
    .filter(Boolean);
  return [...new Set(nums)].sort((a, b) => a - b).join(',');
}

const cleanUsername = v => String(v == null ? '' : v).trim().toLowerCase().replace(/@wrk\.ac\.th$/i, '');
const cleanCid = v => (typeof v === 'number' ? String(Math.round(v)) : String(v == null ? '' : v)).replace(/\D/g, '');

function validateTeacher(t) {
  if (!t.fullName) return 'ไม่มีชื่อ-นามสกุล';
  if (!t.username) return 'ไม่มี Username';
  if (!/^[a-z0-9._-]+$/.test(t.username)) return 'Username ใช้ได้เฉพาะ a-z, 0-9, . _ -';
  if (/^\d{5}$/.test(t.username)) return 'Username 5 หลักล้วนซ้ำกับรูปแบบรหัสนักเรียน';
  if (!/^\d{13}$/.test(t.password)) return 'เลขประชาชนต้องมี 13 หลัก';
  if (!t.homeroom) return 'ไม่ระบุห้องที่ปรึกษา';
  return null;
}

// สร้างบัญชีด้วย client แยก (ไม่ใช้ session ร่วม) → Session ของ Super Admin ไม่ถูกแตะต้อง
async function createTeacherAccount({ username, fullName, password, homeroom }) {
  const tmp = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'wrk-teacher-signup' }
  });

  const email = staffEmail(username);
  const { data, error } = await tmp.auth.signUp({
    email,
    password,
    options: { data: { citizen_id: username, role: 'USER', full_name: fullName } }
  });

  let id = null;
  const exists = (error && /already|registered/i.test(error.message)) ||
                 (!error && data && data.user && data.user.identities && data.user.identities.length === 0);
  if (exists) {
    // มีบัญชีอยู่แล้ว (เช่น นำเข้าซ้ำหลังล้มเหลว) → ยืนยันตัวตนด้วยรหัสผ่านที่ตั้งไว้ แล้วกำหนดสิทธิ์ต่อ
    const { data: si, error: siErr } = await tmp.auth.signInWithPassword({ email, password });
    if (siErr || !si || !si.user) throw new Error('มี Username นี้อยู่แล้ว แต่เข้าสู่ระบบเพื่อกำหนดสิทธิ์ไม่ได้ [' + ((siErr && (siErr.code || siErr.message)) || 'no user') + ']');
    id = si.user.id;
  } else if (error) {
    throw new Error(error.message + ' [' + (error.code || error.status || '') + ']');
  } else {
    id = data && data.user && data.user.id;
  }
  if (!id) throw new Error('ไม่พบรหัสบัญชีที่สร้าง (ตรวจว่าปิด Confirm email ใน Supabase Auth แล้ว)');

  const { error: e2 } = await sb.rpc('admin_set_teacher', { target_id: id, p_homeroom: homeroom, p_full_name: fullName });
  if (e2) throw new Error('กำหนดสิทธิ์ครูไม่สำเร็จ: ' + e2.message);
  return id;
}

// ------------------------------------------------------------
// รายชื่อครู
// ------------------------------------------------------------
async function loadTeachers() {
  const tbody = document.getElementById('teacherTableBody');
  try {
    const { data, error } = await sb.from('profiles').select('*').eq('role', 'TEACHER').order('created_at', { ascending: true });
    if (error) throw error;
    teachers = data || [];
    teachers.forEach(t => teacherCache.set(t.id, t));
    renderTeachers();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-rose-500">Error: ${esc(err.message)}</td></tr>`;
  }
}

function renderTeachers() {
  const tbody = document.getElementById('teacherTableBody');
  const term = (document.getElementById('teacherSearch').value || '').trim().toLowerCase();
  const rows = teachers.filter(t => !term ||
    String(t.full_name || '').toLowerCase().includes(term) ||
    String(t.citizen_id || '').toLowerCase().includes(term) ||
    String(t.homeroom || '').toLowerCase().includes(term));

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-8 text-gray-400">${teachers.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีครูที่ปรึกษา — กดเพิ่ม หรือนำเข้าจาก Excel'}</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(t => {
    const active = t.status !== 'INACTIVE';
    const status = active
      ? '<span class="text-emerald-600 font-bold text-xs"><i class="bx bxs-check-circle"></i> ใช้งาน</span>'
      : '<span class="text-rose-600 font-bold text-xs"><i class="bx bxs-x-circle"></i> ระงับ</span>';
    const rooms = String(t.homeroom || '').split(',').filter(Boolean)
      .map(r => `<span class="px-2 py-0.5 pill pill-blue">ม.3/${esc(r.trim())}</span>`).join(' ') || '<span class="text-gray-400 text-xs">ยังไม่กำหนด</span>';
    const id = esc(t.id);
    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors">
      <td class="px-6 py-3 font-bold text-gray-800 dark:text-gray-100">${esc(t.full_name || '-')}</td>
      <td class="px-6 py-3 font-mono text-gray-600 dark:text-gray-300">${esc(t.citizen_id)}@${esc(CONFIG.EMAIL_DOMAIN)}</td>
      <td class="px-6 py-3 text-center">${rooms}</td>
      <td class="px-6 py-3 text-center">${status}</td>
      <td class="px-6 py-3 text-center">
        <div class="flex gap-2 justify-center">
          <button class="w-8 h-8 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-600" title="แก้ไขห้องที่ปรึกษา" onclick="editHomeroom('${id}')"><i class="bx bxs-edit"></i></button>
          <button class="w-8 h-8 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600" title="รีเซ็ตรหัสผ่าน" onclick="resetTeacherPw('${id}')"><i class="bx bxs-key"></i></button>
          ${active
            ? `<button class="w-8 h-8 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-600" title="ระงับการใช้งาน" onclick="toggleTeacher('${id}')"><i class="bx bxs-lock"></i></button>`
            : `<button class="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600" title="เปิดใช้งาน" onclick="toggleTeacher('${id}')"><i class="bx bxs-lock-open"></i></button>`}
          <button class="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-500" title="ลบบัญชี" onclick="deleteTeacher('${id}')"><i class="bx bxs-trash"></i></button>
        </div>
      </td></tr>`;
  }).join('');
}

// ------------------------------------------------------------
// เพิ่มทีละคน
// ------------------------------------------------------------
function openAddModal() { document.getElementById('addTeacherModal').classList.remove('hidden'); }
function closeAddModal() { document.getElementById('addTeacherModal').classList.add('hidden'); }

document.getElementById('addTeacherForm').onsubmit = async (e) => {
  e.preventDefault();
  const t = {
    fullName: document.getElementById('tName').value.trim(),
    username: cleanUsername(document.getElementById('tUser').value),
    password: cleanCid(document.getElementById('tCid').value),
    homeroom: parseRooms(document.getElementById('tRoom').value),
  };
  const bad = validateTeacher(t);
  if (bad) return Swal.fire('ข้อมูลไม่ถูกต้อง', bad, 'warning');

  Swal.fire({ title: 'กำลังสร้างบัญชี...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  try {
    await createTeacherAccount(t);
    await Utils.logAction('สร้างบัญชีครูที่ปรึกษา', user.name, `Username: ${t.username} (${t.fullName}) ห้อง ${t.homeroom}`);
    Swal.fire({ icon: 'success', title: 'สร้างบัญชีสำเร็จ', text: `เพิ่มครู ${t.fullName} เรียบร้อยแล้ว`, timer: 1800, showConfirmButton: false });
    closeAddModal();
    e.target.reset();
    loadTeachers();
  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
};

// ------------------------------------------------------------
// แก้ไข / ระงับ / ลบ / รีเซ็ตรหัสผ่าน
// ------------------------------------------------------------
async function editHomeroom(id) {
  const t = teacherCache.get(id); if (!t) return;
  const r = await Swal.fire({
    title: 'ห้องที่ปรึกษา',
    html: `<p style="font-size:14px;margin-bottom:8px">${esc(t.full_name || '')}</p>`,
    input: 'text',
    inputValue: t.homeroom || '',
    inputPlaceholder: 'เช่น 1 หรือ 1,2',
    showCancelButton: true,
    confirmButtonText: 'บันทึก',
    cancelButtonText: 'ยกเลิก',
    preConfirm: v => { const p = parseRooms(v); if (!p) { Swal.showValidationMessage('กรุณาระบุเลขห้อง'); return false; } return p; }
  });
  if (!r.isConfirmed) return;
  const { error } = await sb.rpc('admin_set_teacher', { target_id: id, p_homeroom: r.value, p_full_name: null });
  if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
  await Utils.logAction('แก้ไขห้องที่ปรึกษา', user.name, `${t.citizen_id} → ห้อง ${r.value}`);
  Swal.fire({ icon: 'success', title: 'บันทึกแล้ว', timer: 1200, showConfirmButton: false });
  loadTeachers();
}

function resetTeacherPw(id) {
  const t = teacherCache.get(id);
  if (t) Auth.resetPasswordDialog(t);
}

async function toggleTeacher(id) {
  const t = teacherCache.get(id); if (!t) return;
  const deactivating = t.status !== 'INACTIVE';
  const r = await Swal.fire({
    icon: 'warning',
    title: deactivating ? 'ระงับการใช้งาน?' : 'เปิดใช้งานอีกครั้ง?',
    text: deactivating ? 'ครูท่านนี้จะไม่สามารถเข้าสู่ระบบได้' : 'ครูท่านนี้จะเข้าสู่ระบบได้ตามปกติ',
    showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก'
  });
  if (!r.isConfirmed) return;
  const next = deactivating ? 'INACTIVE' : 'ACTIVE';
  const { error } = await sb.from('profiles').update({ status: next }).eq('id', id);
  if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
  await Utils.logAction('เปลี่ยนสถานะครูที่ปรึกษา', user.name, `${t.citizen_id} เป็น ${next}`);
  loadTeachers();
}

async function deleteTeacher(id) {
  const t = teacherCache.get(id); if (!t) return;
  const r = await Swal.fire({
    icon: 'error', title: 'ยืนยันการลบ?',
    html: `ลบบัญชีของ <b>${esc(t.full_name || t.citizen_id)}</b> ใช่หรือไม่?<br><span style="font-size:12px;color:#e11d48">ไม่สามารถกู้คืนได้</span>`,
    showCancelButton: true, confirmButtonColor: '#e11d48', confirmButtonText: 'ลบถาวร', cancelButtonText: 'ยกเลิก'
  });
  if (!r.isConfirmed) return;
  const { error } = await sb.from('profiles').delete().eq('id', id);
  if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
  await Utils.logAction('ลบครูที่ปรึกษา', user.name, `ลบ ${t.citizen_id} (${t.full_name || '-'})`);
  Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', timer: 1200, showConfirmButton: false });
  loadTeachers();
}

// ------------------------------------------------------------
// นำเข้า / แม่แบบ Excel
// ------------------------------------------------------------
function downloadTeacherTemplate() {
  const headers = ['Username', 'ชื่อ-นามสกุล', 'เลขประชาชน', 'ห้องที่ปรึกษา'];
  const ws = XLSX.utils.aoa_to_sheet([
    headers,
    ['somchai.j', 'นายสมชาย ใจดี', '1234567890123', 'ม.3/1'],
    ['somying.r', 'นางสาวสมหญิง รักเรียน', '3210987654321', '2'],
  ]);
  ws['!cols'] = [{ wch: 18 }, { wch: 28 }, { wch: 18 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Teachers');
  XLSX.writeFile(wb, 'template_teachers.xlsx');
}

function pick(row, names) {
  const map = {};
  Object.keys(row).forEach(k => { map[String(k).replace(/\s+/g, '').toLowerCase()] = row[k]; });
  for (const n of names) {
    const v = map[n.replace(/\s+/g, '').toLowerCase()];
    if (v !== undefined && v !== '') return v;
  }
  return '';
}

async function handleImportTeachers(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;

  Swal.fire({ title: 'กำลังอ่านไฟล์...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true });
    if (!json.length) throw new Error('ไม่พบข้อมูลในไฟล์');

    const valid = [], invalid = [], seen = new Set();
    json.forEach((row, i) => {
      const t = {
        username: cleanUsername(pick(row, ['Username', 'ชื่อผู้ใช้', 'อีเมล', 'Email'])),
        fullName: String(pick(row, ['ชื่อ-นามสกุล', 'ชื่อ-สกุล', 'ชื่อนามสกุล', 'ชื่อ', 'FullName'])).trim(),
        password: cleanCid(pick(row, ['เลขประชาชน', 'เลขบัตรประชาชน', 'เลขบัตร', 'CitizenID', 'Password'])),
        homeroom: parseRooms(pick(row, ['ห้องที่ปรึกษา', 'ห้อง', 'Homeroom', 'Room'])),
      };
      if (!t.username && !t.fullName && !t.password) return; // แถวว่าง
      let bad = validateTeacher(t);
      if (!bad && seen.has(t.username)) bad = 'Username ซ้ำในไฟล์';
      if (bad) invalid.push(`แถว ${i + 2}: ${bad}`); else { seen.add(t.username); valid.push(t); }
    });

    if (!valid.length) throw new Error('ไม่มีแถวที่ถูกต้อง\n' + invalid.slice(0, 8).join('\n'));

    const c = await Swal.fire({
      icon: 'question', title: 'ยืนยันการนำเข้าครู',
      html: `พบข้อมูลที่ถูกต้อง <b>${valid.length}</b> รายการ` +
        (invalid.length ? `<br><span style="color:#e11d48;font-size:13px">ข้าม ${invalid.length} แถวที่ข้อมูลไม่ถูกต้อง</span>` : '') +
        `<br><span style="font-size:12px;color:#6b7280">Username = xxx@${esc(CONFIG.EMAIL_DOMAIN)} | รหัสผ่าน = เลขประชาชน</span>`,
      showCancelButton: true, confirmButtonText: 'เริ่มนำเข้า', cancelButtonText: 'ยกเลิก'
    });
    if (!c.isConfirmed) return;

    Swal.fire({
      title: 'กำลังนำเข้า...', allowOutsideClick: false, showConfirmButton: false,
      html: '<div id="impText" style="font-size:14px"></div>',
      didOpen: () => Swal.showLoading()
    });

    // ข้ามครูที่มีบัญชีอยู่แล้ว (ประหยัดโควตา Auth ของ Supabase)
    const { data: exRows } = await sb.from('profiles').select('citizen_id').eq('role', 'TEACHER');
    const have = new Set((exRows || []).map(r => String(r.citizen_id).toLowerCase()));
    const todo = valid.filter(t => !have.has(t.username));
    const skipped = valid.length - todo.length;

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const say = m => { const el = document.getElementById('impText'); if (el) el.textContent = m; };

    let ok = 0; const failed = [];
    for (let i = 0; i < todo.length; i++) {
      const t = todo[i];
      for (let attempt = 0; ; attempt++) {
        say(`${i + 1} / ${todo.length} — ${t.username}`);
        try { await createTeacherAccount(t); ok++; break; }
        catch (e) {
          if (/rate.?limit/i.test(e.message) && attempt < 4) {
            // ชนโควตา Supabase → รอแล้วลองใหม่
            for (let s = 45; s > 0; s--) { say(`ชนโควตาของ Supabase — รอ ${s} วินาที แล้วทำต่อ (${i + 1} / ${todo.length})`); await sleep(1000); }
            continue;
          }
          failed.push(`${t.username}: ${e.message}`);
          break;
        }
      }
      await sleep(400);
    }

    await Utils.logAction('นำเข้าครูที่ปรึกษา', user.name, `สำเร็จ ${ok} / ข้าม ${skipped} / ล้มเหลว ${failed.length + invalid.length}`);
    const problems = [...invalid, ...failed];
    Swal.fire({
      icon: problems.length ? (ok ? 'warning' : 'error') : 'success',
      title: 'นำเข้าเสร็จสิ้น',
      html: `สร้างสำเร็จ <b>${ok}</b> รายการ` + (skipped ? `<br>ข้าม (มีบัญชีครูอยู่แล้ว) <b>${skipped}</b> รายการ` : '') +
        (problems.length
          ? `<br>ไม่สำเร็จ <b>${problems.length}</b> รายการ<div style="text-align:left;font-size:12px;margin-top:10px;max-height:180px;overflow:auto;color:#e11d48">${problems.slice(0, 30).map(esc).join('<br>')}${problems.length > 30 ? '<br>...' : ''}</div>`
          : '')
    });
    loadTeachers();
  } catch (err) {
    Swal.fire('ผิดพลาด', esc(err.message).replace(/\n/g, '<br>'), 'error');
  }
}