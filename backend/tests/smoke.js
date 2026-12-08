const BASE = process.env.API_BASE || 'http://localhost:5000/api';

async function login(email) {
  const r = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123' }),
  });
  const j = await r.json();
  return { status: r.status, token: j.token, user: j.user, error: j.error };
}

(async () => {
  const accounts = ['superadmin@edvonest.com', 'admin@edvonest.com', 'principal@edvonest.com', 'accountant@edvonest.com', 'teacher.math@edvonest.com', 'parent1@edvonest.com', 'student1@edvonest.com'];
  for (const e of accounts) {
    const r = await login(e);
    console.log(e, r.status, r.user?.role_code || r.error);
    if (r.token) {
      const d = await fetch(`${BASE}/dashboard`, { headers: { Authorization: `Bearer ${r.token}` } });
      const dj = await d.json();
      console.log('   dashboard', d.status, JSON.stringify(dj.stats || dj.error).slice(0, 200));
    }
  }
})();
