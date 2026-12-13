const user = Auth.requireAuth(['SUPERUSER']);
const userCache = new Map();
const escHtml = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

if (user) {
  const nameEl = document.getElementById('adminName');
  if (nameEl) nameEl.textContent = user.name || user.citizen_id;
  const roleEl = document.getElementById('adminRole');
  if (roleEl) roleEl.textContent = user.role === 'SUPERUSER' ? 'Super Admin' : 'ผู้ดูแลระบบ';
  
  loadStaffList();
}

// ============================================================
// 1. โหลดรายชื่อเจ้าหน้าที่
// ============================================================
async function loadStaffList() {
  const tbody = document.getElementById('staffTableBody');
  try {
    const { data, error } = await sb.from('profiles')
      .select('*')
      .in('role', ['ADMIN', 'SUPERUSER'])
      .order('created_at', { ascending: true });

    if (error) throw error;

    if (!data || data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center py-6 text-gray-400">ไม่พบข้อมูลเจ้าหน้าที่</td></tr>';
      return;
    }

    tbody.innerHTML = data.map(staff => {
      const isSuper = staff.role === 'SUPERUSER';
      const roleBadge = isSuper 
        ? '<span class="px-2 py-1 bg-purple-100 text-purple-700 rounded-lg text-xs font-bold border border-purple-200"><i class="bx bxs-crown mr-1"></i> Super Admin</span>'
        : '<span class="px-2 py-1 bg-blue-100 text-blue-700 rounded-lg text-xs font-bold border border-blue-200"><i class="bx bxs-user-check mr-1"></i> เจ้าหน้าที่</span>';
      
      const isActive = staff.status !== 'INACTIVE';
      const statusBadge = isActive 
        ? '<span class="text-emerald-600 font-bold text-xs"><i class="bx bxs-check-circle"></i> ใช้งาน</span>'
        : '<span class="text-rose-600 font-bold text-xs"><i class="bx bxs-x-circle"></i> ระงับ</span>';

      const isSelf = staff.id === user.id;
      
      // ปุ่มจัดการ (ถ้าเป็นตัวเองจะไม่แสดงปุ่มลบและปุ่มระงับ)
      let actionButtons = '';
      if (isSelf) {
        actionButtons = '<span class="text-xs text-gray-400 italic font-medium">(บัญชีของคุณ)</span>';
      } else {
        const toggleBtn = isActive 
          ? `<button class="w-8 h-8 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-600 transition-colors" onclick="toggleStaffStatus('${staff.id}', 'ACTIVE')" title="ระงับการใช้งาน"><i class="bx bxs-lock"></i></button>`
          : `<button class="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 transition-colors" onclick="toggleStaffStatus('${staff.id}', 'INACTIVE')" title="เปิดใช้งาน"><i class="bx bxs-lock-open"></i></button>`;
        
        const deleteBtn = `<button class="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 transition-colors" onclick="deleteStaff('${staff.id}', '${staff.full_name}')" title="ลบบัญชี"><i class="bx bxs-trash"></i></button>`;
        
        const resetBtn = `<button class="w-8 h-8 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 transition-colors" onclick="resetPw('${staff.id}')" title="รีเซ็ตรหัสผ่าน"><i class="bx bxs-key"></i></button>`;
        actionButtons = `<div class="flex gap-2 justify-center">${resetBtn} ${toggleBtn} ${deleteBtn}</div>`;
      }

      userCache.set(staff.id, staff);
      return `
        <tr class="hover:bg-gray-50 transition-colors">
          <td class="px-6 py-3 font-bold text-gray-800">${staff.full_name || '-'}</td>
          <td class="px-6 py-3 font-mono text-gray-600">${staff.citizen_id}</td>
          <td class="px-6 py-3 text-center">${roleBadge}</td>
          <td class="px-6 py-3 text-center">${statusBadge}</td>
          <td class="px-6 py-3 text-center">${actionButtons}</td>
        </tr>
      `;
    }).join('');

  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-rose-500">Error: ${err.message}</td></tr>`;
  }
}

// ============================================================
// 2. เปิด/ปิด (ระงับ) การใช้งาน
// ============================================================
async function toggleStaffStatus(id, currentStatus) {
  const isDeactivating = currentStatus === 'ACTIVE';
  const newStatus = isDeactivating ? 'INACTIVE' : 'ACTIVE';
  const titleText = isDeactivating ? 'ระงับการใช้งาน?' : 'เปิดใช้งานอีกครั้ง?';
  const htmlText = isDeactivating 
    ? 'เจ้าหน้าที่ท่านนี้จะไม่สามารถเข้าสู่ระบบได้ จนกว่าจะถูกเปิดใช้งานอีกครั้ง'
    : 'เจ้าหน้าที่ท่านนี้จะสามารถเข้าสู่ระบบได้ตามปกติ';

  const r = await Swal.fire({
    icon: 'warning',
    title: titleText,
    text: htmlText,
    showCancelButton: true,
    confirmButtonColor: isDeactivating ? '#f59e0b' : '#10b981',
    confirmButtonText: isDeactivating ? 'ระงับการใช้งาน' : 'เปิดใช้งาน',
    cancelButtonText: 'ยกเลิก'
  });

  if (!r.isConfirmed) return;

  try {
    const { error } = await sb.from('profiles').update({ status: newStatus }).eq('id', id);
    if (error) throw error;
    
    await Utils.logAction('เปลี่ยนสถานะเจ้าหน้าที่', user.name, `ID: ${id} เป็น ${newStatus}`);
    Swal.fire({ icon: 'success', title: 'บันทึกแล้ว', timer: 1200, showConfirmButton: false });
    loadStaffList();
  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

// ============================================================
// 3. ลบเจ้าหน้าที่
// ============================================================
async function deleteStaff(id, name) {
  const r = await Swal.fire({
    icon: 'error',
    title: 'ยืนยันการลบ?',
    html: `คุณต้องการลบบัญชีของ <b>${name}</b> ใช่หรือไม่?<br><span class="text-xs text-rose-500 mt-2 block">ข้อมูลโปรไฟล์จะหายไป และไม่สามารถกู้คืนได้</span>`,
    showCancelButton: true,
    confirmButtonColor: '#e11d48',
    confirmButtonText: '<i class="bx bxs-trash"></i> ลบถาวร',
    cancelButtonText: 'ยกเลิก'
  });

  if (!r.isConfirmed) return;

  try {
    // ลบข้อมูลในตาราง Profiles
    const { error } = await sb.from('profiles').delete().eq('id', id);
    if (error) throw error;

    // *หมายเหตุ: การลบ Auth User แบบสมบูรณ์需要通过 Backend (Edge Function) 
    // แต่การลบแค่ Profile ก็เพียงพอที่จะทำให้บัญชีนั้นไม่สามารถล็อกอินได้แล้ว
    
    await Utils.logAction('ลบเจ้าหน้าที่', user.name, `ลบ ID: ${id} (${name})`);
    Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', timer: 1500, showConfirmButton: false });
    loadStaffList();
  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

// ============================================================
// 4. เพิ่มเจ้าหน้าที่
// ============================================================
function openAddModal() { document.getElementById('addStaffModal').classList.remove('hidden'); }
function closeAddModal() {
  document.getElementById('addStaffModal').classList.add('hidden');
  setStaffPwVisible(false); // ซ่อนรหัสผ่านกลับทุกครั้งที่ปิดหน้าต่าง
}

// ดวงตา แสดง/ซ่อนรหัสผ่าน (ฟอร์มเพิ่มเจ้าหน้าที่)
function setStaffPwVisible(show) {
  const input = document.getElementById('staffPassword');
  const icon = document.getElementById('staffPwEye');
  if (!input || !icon) return;
  input.type = show ? 'text' : 'password';
  icon.classList.toggle('bx-show', !show);
  icon.classList.toggle('bx-hide', show);
}
function toggleStaffPw() {
  setStaffPwVisible(document.getElementById('staffPassword').type === 'password');
}

document.getElementById('addStaffForm').onsubmit = async (e) => {
  e.preventDefault();
  const fullName = document.getElementById('staffName').value.trim();
  const username = document.getElementById('staffUsername').value.trim();
  const password = document.getElementById('staffPassword').value;

  Swal.fire({ title: 'กำลังสร้างบัญชี...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

  try {
    const { data: { session: adminSession } } = await sb.auth.getSession();
    if (!adminSession) throw new Error('ไม่พบ Session ของแอดมิน');

    const { data: newUser, error: signUpError } = await sb.auth.signUp({
      email: `${username}@${CONFIG.EMAIL_DOMAIN}`,
      password: password,
      options: {
        data: { citizen_id: username, role: 'ADMIN', full_name: fullName }
      }
    });

    if (signUpError) throw new Error('สร้างบัญชีไม่สำเร็จ: ' + signUpError.message);

    // คืนค่า Session แอดมินคนเดิม
    await sb.auth.setSession({
      access_token: adminSession.access_token,
      refresh_token: adminSession.refresh_token
    });

    // ฐานข้อมูลสร้างบัญชีใหม่เป็น USER เสมอ (กันการสมัครเป็นแอดมินเอง) → Super Admin เลื่อนระดับเป็น ADMIN
    const newId = newUser && newUser.user && newUser.user.id;
    if (!newId) throw new Error('ไม่พบรหัสบัญชีที่สร้าง (ตรวจว่าปิด Confirm email ใน Supabase Auth แล้ว)');
    const { error: roleErr } = await sb.rpc('admin_set_role', { target_id: newId, new_role: 'ADMIN' });
    if (roleErr) throw new Error('กำหนดสิทธิ์เจ้าหน้าที่ไม่สำเร็จ: ' + roleErr.message);

    await Utils.logAction('สร้างบัญชีเจ้าหน้าที่', user.name, `Username: ${username} (${fullName})`);

    Swal.fire({ icon: 'success', title: 'สร้างบัญชีสำเร็จ!', text: `เพิ่มเจ้าหน้าที่ ${fullName} เรียบร้อยแล้ว` });
    closeAddModal();
    document.getElementById('addStaffForm').reset();
    loadStaffList();

  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
};

// ============================================================
// 5. รีเซ็ตรหัสผ่านผู้ใช้ทุกคน (ผู้สมัคร / เจ้าหน้าที่) — เฉพาะ Super Admin
// ============================================================
function resetPw(id) {
  const u = userCache.get(id);
  if (u) return Auth.resetPasswordDialog(u);
}

async function searchUsersForReset() {
  const term = document.getElementById('userSearch').value.trim();
  const tbody = document.getElementById('userResultBody');
  if (term.length < 2) { tbody.innerHTML = '<tr><td colspan="4" class="text-center py-6 text-gray-400">พิมพ์อย่างน้อย 2 ตัวอักษร (เลขบัตรประชาชน / Username / ชื่อ)</td></tr>'; return; }
  tbody.innerHTML = '<tr><td colspan="4" class="text-center py-6 text-gray-400"><i class="bx bx-loader-alt bx-spin mr-2"></i> กำลังค้นหา...</td></tr>';
  try {
    const rows = await Auth.searchUsers(term);
    if (!rows.length) { tbody.innerHTML = '<tr><td colspan="4" class="text-center py-6 text-gray-400">ไม่พบผู้ใช้</td></tr>'; return; }
    const ROLE = { USER: 'ผู้สมัคร', ADMIN: 'เจ้าหน้าที่', SUPERUSER: 'Super Admin' };
    tbody.innerHTML = rows.map(p => {
      userCache.set(p.id, p);
      const btn = p.id === user.id
        ? '<span class="text-xs text-gray-400 italic">(บัญชีของคุณ)</span>'
        : `<button class="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 font-bold text-xs" onclick="resetPw('${escHtml(p.id)}')"><i class="bx bxs-key mr-1"></i> รีเซ็ตรหัสผ่าน</button>`;
      return `<tr class="hover:bg-gray-50">
        <td class="px-6 py-3 font-bold text-gray-800">${escHtml(p.full_name || '-')}</td>
        <td class="px-6 py-3 font-mono text-gray-600">${escHtml(p.citizen_id)}</td>
        <td class="px-6 py-3 text-center text-xs font-bold">${escHtml(ROLE[p.role] || p.role)}${p.status === 'INACTIVE' ? ' <span class="text-rose-600">(ระงับ)</span>' : ''}</td>
        <td class="px-6 py-3 text-center">${btn}</td></tr>`;
    }).join('');
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-rose-500">Error: ${escHtml(e.message)}</td></tr>`;
  }
}

document.getElementById('userSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchUsersForReset(); } });