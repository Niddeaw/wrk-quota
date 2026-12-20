const CONFIG = {
  SUPABASE_URL: 'https://lwxusfptpupznbinbazm.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_WU5SIs2H2bFPJ8pIbNJkqQ_ahaN3gFl',
  SCHOOL_YEAR: '2570',
  SCHOOL_NAME: 'โรงเรียนวัดไร่ขิงวิทยา',
  EMAIL_DOMAIN: 'wrk.ac.th',            // staff username@wrk.ac.th
};

const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true }
});

// รับได้ทั้ง "jirasak.j" และ "jirasak.j@wrk.ac.th" (ตัดโดเมนที่ซ้ำออกแล้วต่อใหม่ให้เสมอ)
function staffEmail(username) {
  const u = String(username == null ? '' : username).trim().toLowerCase()
    .replace(new RegExp('@' + CONFIG.EMAIL_DOMAIN.replace(/\./g, '\\.') + '$', 'i'), '');
  return `${u}@${CONFIG.EMAIL_DOMAIN}`;
}
