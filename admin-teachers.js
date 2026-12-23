// admin-teachers.js — จัดการครูที่ปรึกษา (เฉพาะ Super Admin)
const user = Auth.requireAuth(['SUPERUSER']);
let teachers = [];
const $id = id => document.getElementById(id);
const esc = v => Utils.escapeHtml(v ?? '');
const HEAD = ['ชื่อ-นามสกุล', 'Username', 'เลขประชาชน', 'ห้อง'];
// client แยก เพื่อสร้างบัญชีโดยไม่ทำให้ session ของแอดมินหลุด
const signer = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'wrk_signup' } });

if (user) { $id('adminName').textContent = user.name; load(); }

async function load() {
  const { data, error } = await sb.rpc('admin_list_teachers');
  if (error) return Swal.fire('โหลดข้อมูลไม่สำเร็จ', error.message, 'error');
  // เรียงตามเลขห้องแบบตัวเลข (1, 2, ... 10) ครูหลายห้องใช้ห้องที่น้อยที่สุด
  const cmp = (a, b) => String(a).localeCompare(String(b), 'th', { numeric: true });
  teachers = (data || []).map(x => ({ ...x, rooms: parseRooms(x.rooms).sort(cmp).join(', ') }))
    .sort((a, b) => cmp(parseInt(a.rooms) || 999, parseInt(b.rooms) || 999) || cmp(a.full_name, b.full_name));
  renderTeachers();
}

function renderTeachers() {
  const q = $id('teacherSearch').value.trim().toLowerCase();
  const rows = teachers.filter(t => `${t.full_name} ${t.email} ${t.rooms}`.toLowerCase().includes(q));
  $id('teacherTableBody').innerHTML = rows.map(t => `<tr>
    <td class="px-6 py-3 font-bold">${esc(t.full_name)}</td>
    <td class="px-6 py-3 font-mono">${esc(t.email)}</td>
    <td class="px-6 py-3 text-center">${esc(t.rooms)}</td>
    <td class="px-6 py-3 text-center">${t.status === 'INACTIVE' ? '<span class="text-rose-600 font-bold">ระงับ</span>' : '<span class="text-emerald-600 font-bold">ใช้งาน</span>'}</td>
    <td class="px-6 py-3 text-center whitespace-nowrap">
      <button class="pill pill-blue" onclick="editRooms('${t.id}')">แก้ห้อง</button>
      <button class="pill pill-violet" onclick="toggleStatus('${t.id}')">${t.status === 'INACTIVE' ? 'เปิดใช้' : 'ระงับ'}</button>
      <button class="pill pill-red" onclick="removeTeacher('${t.id}')">นำออก</button>
    </td></tr>`).join('') || '<tr><td colspan="5" class="text-center py-8 text-gray-400">ไม่พบข้อมูล</td></tr>';
}

const parseRooms = s => [...new Set(String(s).split(',').map(x => x.split('/').pop().trim()).filter(Boolean))];

async function setRooms(email, rooms, name = null) {
  const { error } = await sb.rpc('admin_set_teacher', { p_email: email, p_rooms: rooms, p_name: name });
  if (error) throw new Error(error.message);
}

async function signUpWithRetry(payload) {
  for (let attempt = 0; ; attempt++) {
    const { error } = await signer.auth.signUp(payload);
    if (!error || error.status !== 429) return error;
    if (error.code === 'over_email_send_rate_limit') {
      throw Object.assign(new Error('เกินโควตาส่งอีเมล ให้ปิด Confirm email ใน Supabase แล้วลองใหม่'), { stop: true });
    }
    if (attempt >= 5) throw Object.assign(new Error('เกินโควตาสมัครบัญชี กรุณารอ 5 นาทีแล้วนำเข้าไฟล์เดิมอีกครั้ง'), { stop: true });
    Swal.update({ title: 'ถึงโควตาชั่วคราว กำลังรอ 60 วินาที...' });
    Swal.showLoading();
    await new Promise(r => setTimeout(r, 60000));
  }
}

async function createTeacher([name, username, cid, room]) {
  name = String(name || '').trim();
  username = String(username || '').trim().toLowerCase().split('@')[0];
  cid = String(cid || '').replace(/\D/g, '');
  const rooms = parseRooms(room || '');
  if (!name || !username || cid.length !== 13 || !rooms.length) throw new Error('ข้อมูลไม่ครบ หรือเลขประชาชนไม่ครบ 13 หลัก');
  const email = staffEmail(username);
  // ครูที่มีอยู่แล้วไม่ต้องสมัครซ้ำ (ไม่เปลืองโควตา)
  if (teachers.some(t => t.email.toLowerCase() === email)) return setRooms(email, rooms, name);
  const error = await signUpWithRetry({ email, password: cid, options: { data: { citizen_id: username, role: 'USER', full_name: name } } });
  // บัญชีมีอยู่แล้ว: กำหนดห้องให้ต่อ โดยไม่เปลี่ยนรหัสผ่านเดิม
  if (error && !/already registered/i.test(error.message)) throw new Error(error.message);
  await setRooms(email, rooms, name);
}

function openAddModal() { $id('addTeacherModal').classList.remove('hidden'); }
function closeAddModal() { $id('addTeacherModal').classList.add('hidden'); }
const busy = title => Swal.fire({ title, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

$id('addTeacherForm').onsubmit = async e => {
  e.preventDefault();
  busy('กำลังบันทึก...');
  try {
    await createTeacher(['tName', 'tUser', 'tCid', 'tRoom'].map(i => $id(i).value));
    await Utils.logAction('เพิ่มครูที่ปรึกษา', user.name, $id('tUser').value);
    e.target.reset(); closeAddModal(); await load();
    Swal.fire({ icon: 'success', title: 'บันทึกแล้ว', timer: 1200, showConfirmButton: false });
  } catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
};

async function editRooms(id) {
  const t = teachers.find(x => x.id === id);
  const r = await Swal.fire({ title: 'ห้องที่ปรึกษา', input: 'text', inputValue: t.rooms, showCancelButton: true,
    inputValidator: v => parseRooms(v).length ? null : 'กรุณาระบุห้อง' });
  if (!r.isConfirmed) return;
  try { await setRooms(t.email, parseRooms(r.value)); await load(); }
  catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
}

async function toggleStatus(id) {
  const t = teachers.find(x => x.id === id);
  const { error } = await sb.from('profiles').update({ status: t.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE' }).eq('id', id);
  if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
  load();
}

async function removeTeacher(id) {
  const t = teachers.find(x => x.id === id);
  const r = await Swal.fire({ icon: 'warning', title: 'นำออกจากครูที่ปรึกษา?', text: `${t.full_name} (บัญชีเข้าสู่ระบบยังอยู่ แต่จะไม่เห็นรายชื่อนักเรียน)`, showCancelButton: true, confirmButtonText: 'นำออก', cancelButtonText: 'ยกเลิก' });
  if (!r.isConfirmed) return;
  try { await setRooms(t.email, []); await load(); }
  catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
}

async function downloadTeacherTemplate() {
  try {
    await Utils.loadXLSX();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEAD]), 'Teachers');
    XLSX.writeFile(wb, 'template_teachers.xlsx');
  } catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
}

async function handleImportTeachers(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  try {
    await Utils.loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false })
      .slice(1).filter(r => r.some(Boolean));
    if (!rows.length) throw new Error('ไม่พบข้อมูลในไฟล์');
    busy(`กำลังนำเข้า ${rows.length} รายการ...`);
    const failed = [];
    for (let i = 0; i < rows.length; i++) {
      try { await createTeacher(rows[i]); } catch (err) { failed.push(`แถว ${i + 2}: ${err.message}`); if (err.stop) { failed.push(`ยังไม่ได้ทำอีก ${rows.length - i - 1} แถว`); for (let j = i + 1; j < rows.length; j++) failed.push(`แถว ${j + 2}`); break; } }
    }
    await load();
    await Utils.logAction('นำเข้าครูที่ปรึกษา', user.name, `สำเร็จ ${rows.length - failed.length}/${rows.length}`);
    Swal.fire(`สำเร็จ ${rows.length - failed.length}/${rows.length}`, failed.slice(0, 8).map(esc).join('<br>'), failed.length ? 'warning' : 'success');
  } catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
}