const user = Auth.requireAuth(['ADMIN', 'SUPERUSER']);
let dtTable = null;
let chartStatusInstance = null;
let chartPlansInstance = null;

if (user) {
  document.getElementById('adminName').textContent = user.name;
  document.getElementById('adminRole').textContent = user.role === 'SUPERUSER' ? 'Super Admin' : 'เจ้าหน้าที่';
  loadDashboardData();
}

async function loadDashboardData() {
  try {
    // 1. ดึงข้อมูลใบสมัคร + ชื่อแผน (Join)
    const { data: apps, error } = await sb.from('applications')
      .select(`
        *,
        primary_plan:study_plans!applications_primary_plan_id_fkey(name)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    window._apps = apps;
    updateStats(apps);
    renderCharts(apps);
    renderTable(apps);

  } catch (err) {
    Swal.fire('ผิดพลาด', err.message, 'error');
  }
}

function updateStats(apps) {
  document.getElementById('statTotal').textContent = apps.length;
  document.getElementById('statApproved').textContent = apps.filter(a => a.status === 'APPROVED').length;
  document.getElementById('statPending').textContent = apps.filter(a => a.status === 'PENDING').length;
  document.getElementById('statRejected').textContent = apps.filter(a => a.status === 'REJECTED').length;
}

function renderCharts(apps) {
  // ========================
  // 1. Donut Chart (Status)
  // ========================
  const pending = apps.filter(a => a.status === 'PENDING').length;
  const approved = apps.filter(a => a.status === 'APPROVED').length;
  const rejected = apps.filter(a => a.status === 'REJECTED').length;

  if (chartStatusInstance) chartStatusInstance.destroy();
  chartStatusInstance = new Chart(document.getElementById('chartStatus'), {
    type: 'doughnut',
    data: {
      labels: ['รอตรวจสอบ', 'อนุมัติ', 'ไม่อนุมัติ'],
      datasets: [{
        data: [pending, approved, rejected],
        backgroundColor: ['#FBBF24', '#10B981', '#F43F5E'],
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 4
      }]
    },
    options: { 
      responsive: true,
      maintainAspectRatio: false,
      cutout: '75%', // เจาะรูตรงกลางให้ใหญ่ขึ้น ดูโปร่งขึ้น
      plugins: { 
        legend: { 
          position: 'bottom', 
          labels: { boxWidth: 12, padding: 15, font: { family: 'Anuphan' } } 
        } 
      } 
    }
  });

  // ========================
  // 2. Bar Chart (Plans)
  // ========================
  const planCounts = {};
  apps.forEach(a => {
    const pName = a.primary_plan?.name || 'ไม่ระบุ';
    planCounts[pName] = (planCounts[pName] || 0) + 1;
  });

  if (chartPlansInstance) chartPlansInstance.destroy();
  chartPlansInstance = new Chart(document.getElementById('chartPlans'), {
    type: 'bar',
    data: {
      labels: Object.keys(planCounts),
      datasets: [{
        label: 'จำนวนผู้สมัคร',
        data: Object.values(planCounts),
        backgroundColor: Theme.rgb(500),
        borderRadius: 6,
        maxBarThickness: 60, // จำกัดความหนาของแท่งไม่ให้ใหญ่เกินไป
        barPercentage: 0.6
      }]
    },
    options: { 
      responsive: true,
      maintainAspectRatio: false,
      plugins: { 
        legend: { display: false } 
      },
      scales: { 
        y: { 
          beginAtZero: true, 
          ticks: { precision: 0, font: { family: 'Anuphan' } },
          grid: { color: Theme.rgb(100) }
        },
        x: { 
          grid: { display: false },
          ticks: { font: { family: 'Anuphan' } }
        } 
      }
    }
  });
}

function renderTable(apps) {
  if (dtTable) { dtTable.destroy(); }
  
  const tbody = document.querySelector('#appsTable tbody');
  tbody.innerHTML = apps.map(a => {
    let badge = '';
    if (a.status === 'APPROVED') badge = `<span class="px-2 py-1 bg-emerald-100 text-emerald-700 rounded text-xs font-bold"><i class="bx bx-check"></i> อนุมัติ</span>`;
    else if (a.status === 'REJECTED') badge = `<span class="px-2 py-1 bg-rose-100 text-rose-700 rounded text-xs font-bold"><i class="bx bx-x"></i> ไม่อนุมัติ</span>`;
    else badge = `<span class="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs font-bold"><i class="bx bxs-time"></i> รอตรวจ</span>`;

    const appIdEsc = Utils.escapeHtml(a.app_id);
    const pdfActions = a.pdf_url
      ? `<a href="${Utils.escapeHtml(a.pdf_url)}" target="_blank" rel="noopener" title="ดูไฟล์ PDF" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 transition-colors"><i class="bx bx-show"></i></a>
         <button type="button" onclick="printPdf('${appIdEsc}')" title="รีเฟรช (สร้าง PDF ใหม่)" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-600 transition-colors"><i class="bx bx-refresh"></i></button>`
      : `<button type="button" onclick="printPdf('${appIdEsc}')" title="พิมพ์ PDF" class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-600 transition-colors"><i class="bx bx-printer"></i></button>`;

    return `
      <tr class="hover:bg-blue-50 transition-colors">
        <td class="font-mono font-bold text-blue-600">${a.app_id}</td>
        <td class="font-bold">${a.full_name}</td>
        <td>${a.primary_plan?.name || '-'}</td>
        <td class="font-bold">${Utils.formatGrade(a.gpa)}</td>
        <td>${badge}</td>
        <td>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button onclick='openModal(${JSON.stringify(a).replace(/'/g, "&#39;")})' class="px-3 py-1.5 pill pill-blue transition-colors">
              <i class="bx bx-detail"></i> รายละเอียด
            </button>
            ${pdfActions}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  dtTable = new DataTable('#appsTable', {
    pageLength: 10,
    columnDefs: [{ targets: -1, orderable: false }],
    language: { search: "ค้นหา:", lengthMenu: "แสดง _MENU_ รายการ", info: "แสดง _START_ ถึง _END_ จาก _TOTAL_ รายการ", paginate: { previous: "ก่อนหน้า", next: "ถัดไป" } }
  });
}

// Modal
function openModal(app) {
  document.getElementById('modalTitle').textContent = `ใบสมัคร: ${app.app_id}`;
  
  let actionHtml = '';
  if (app.status === 'PENDING') {
    actionHtml = `
      <div class="flex gap-2 justify-end mt-6 pt-4 border-t border-gray-200">
        <button onclick="updateStatus('${app.id}', 'REJECTED')" class="px-4 py-2 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700">ปฏิเสธ</button>
        <button onclick="updateStatus('${app.id}', 'APPROVED')" class="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700">อนุมัติใบสมัคร</button>
      </div>
    `;
  }

  document.getElementById('modalBody').innerHTML = `
    <div class="grid grid-cols-2 gap-4 bg-blue-50 p-4 rounded-xl">
      <div><span class="text-xs text-gray-500">ชื่อ-สกุล:</span><br><b>${app.full_name}</b></div>
      <div><span class="text-xs text-gray-500">เลขบัตร:</span><br><b>${app.citizen_id}</b></div>
      <div><span class="text-xs text-gray-500">แผนหลัก:</span><br><b>${app.primary_plan?.name}</b></div>
      <div><span class="text-xs text-gray-500">แผนสำรอง:</span><br><b>${app.backup_plan_id ? 'มี' : 'ไม่มี'}</b></div>
    </div>
    <div class="grid grid-cols-4 gap-2 mt-4 text-center">
      <div class="bg-gray-50 p-2 rounded-lg"><div class="text-[10px] text-gray-500">GPA</div><b class="text-blue-600">${Utils.formatGrade(app.gpa)}</b></div>
      <div class="bg-gray-50 p-2 rounded-lg"><div class="text-[10px] text-gray-500">คณิต</div><b>${Utils.formatGrade(app.score_math)}</b></div>
      <div class="bg-gray-50 p-2 rounded-lg"><div class="text-[10px] text-gray-500">วิทย์</div><b>${Utils.formatGrade(app.score_science)}</b></div>
      <div class="bg-gray-50 p-2 rounded-lg"><div class="text-[10px] text-gray-500">Eng</div><b>${Utils.formatGrade(app.score_english)}</b></div>
    </div>
    ${actionHtml}
  `;
  
  document.getElementById('appModal').classList.remove('hidden');
  document.getElementById('appModal').classList.add('flex');
}

function closeModal() {
  document.getElementById('appModal').classList.add('hidden');
  document.getElementById('appModal').classList.remove('flex');
}

async function updateStatus(id, status) {
  Swal.fire({ title: 'กำลังบันทึก...', didOpen: () => Swal.showLoading() });
  const { error } = await sb.from('applications').update({ status }).eq('id', id);
  if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
  
  await Utils.logAction(`เปลี่ยนสถานะใบสมัครเป็น ${status}`, user.name, `ID: ${id}`);
  Swal.fire({ icon: 'success', title: 'อัปเดตสถานะแล้ว', timer: 1000, showConfirmButton: false });
  closeModal();
  loadDashboardData();
}

// เปิดหน้าสร้าง PDF (print.html) แล้วรีโหลดตารางเมื่อกลับมาที่แท็บนี้ เพื่อให้ปุ่มเปลี่ยนเป็นไอคอนดวงตา
function printPdf(appId) {
  const w = window.open('print.html?id=' + encodeURIComponent(appId), '_blank');
  if (!w) return Swal.fire('ถูกบล็อก', 'เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up', 'warning');
  window.addEventListener('focus', () => setTimeout(loadDashboardData, 800), { once: true });
}

// เปลี่ยนสีกราฟทันทีเมื่อผู้ใช้เลือกธีมใหม่
window.addEventListener('themechange', () => { if (window._apps) renderCharts(window._apps); });
