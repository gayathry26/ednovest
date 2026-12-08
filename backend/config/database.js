const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'schoolerp',
  waitForConnections: true,
  connectionLimit: 20,
  queueLimit: 0,
  dateStrings: true,
  decimalNumbers: true,
});

/**
 * Execute a parameterized SQL query using the centralized pool.
 * Always use ? placeholders — never concatenate user inputs into SQL.
 */
async function execute(sql, params = []) {
  return pool.execute(sql, params);
}

/**
 * Run multiple SQL statements atomically inside a MySQL transaction.
 */
async function withTransaction(callback) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function testConnection() {
  const [rows] = await pool.execute('SELECT DATABASE() AS db, NOW() AS server_time');
  return rows[0];
}

module.exports = {
  pool,
  execute,
  withTransaction,
  testConnection,
};
