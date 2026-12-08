const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = require('./app');
const db = require('./config/database');

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    const info = await db.testConnection();
    console.log(`[EdvoNest Backend] Connected to XAMPP MySQL database: ${info.db} (${info.server_time})`);
    const server = app.listen(PORT, () => {
      console.log(`[EdvoNest] App running at http://localhost:${PORT} (Frontend + Backend API + schoolerp MySQL)`);
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`[EdvoNest] Port ${PORT} is already in use. Stop the existing server or set PORT in backend/.env.`);
        process.exit(1);
      }
      throw err;
    });
  } catch (err) {
    console.error('[EdvoNest Backend] Failed to connect to XAMPP MySQL (schoolerp):', err.message);
    process.exit(1);
  }
}

startServer();
