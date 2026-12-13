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

function staffEmail(username) { return `${username}@${CONFIG.EMAIL_DOMAIN}`; }
