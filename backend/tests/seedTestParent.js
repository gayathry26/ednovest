// Creates a dedicated E2E test parent (parent2.e2e@edvonest.test / password123) linked to Kavya Iyer.
// Idempotent. Does not touch any existing account.
const path = require('path');
const mysql = require(path.join(__dirname, '..', 'node_modules', 'mysql2', 'promise'));

(async () => {
  const db = await mysql.createConnection({ host: '127.0.0.1', user: 'root', password: '', database: 'schoolerp' });
  const email = 'parent2.e2e@edvonest.test';
  const [exists] = await db.execute('SELECT user_id FROM users WHERE email = ?', [email]);
  if (exists.length) { console.log('already seeded'); return db.end(); }

  const [[p1]] = await db.execute("SELECT password_hash, school_id, primary_role_id FROM users WHERE email = 'parent1@edvonest.com'");
  const [[kid]] = await db.execute("SELECT student_id FROM students WHERE first_name = 'Kavya' AND last_name = 'Iyer' AND school_id = ?", [p1.school_id]);
  if (!kid) throw new Error('Kavya Iyer not found');

  await db.beginTransaction();
  const [u] = await db.execute(
    'INSERT INTO users (school_id, primary_role_id, email, username, password_hash, first_name, last_name, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
    [p1.school_id, p1.primary_role_id, email, 'parent2_e2e', p1.password_hash, 'E2E', 'Parent']
  );
  await db.execute('INSERT INTO user_roles (user_id, role_id, school_id) VALUES (?, ?, ?)', [u.insertId, p1.primary_role_id, p1.school_id]);
  const [g] = await db.execute('INSERT INTO student_guardians (school_id, user_id, first_name, last_name, email) VALUES (?, ?, ?, ?, ?)', [p1.school_id, u.insertId, 'E2E', 'Parent', email]);
  await db.execute("INSERT INTO parent_student (school_id, parent_id, student_id, relationship, is_primary_contact, status) VALUES (?, ?, ?, 'Guardian', 1, 'ACTIVE')", [p1.school_id, g.insertId, kid.student_id]);
  await db.commit();
  console.log('seeded test parent linked to student_id', kid.student_id);
  await db.end();
})().catch((e) => { console.error(e); process.exit(1); });
