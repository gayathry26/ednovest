const db = require('../config/database');
const { asyncHandler, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, validDateStr } = require('../validators/validators');
const { logAudit } = require('../utils/audit');

const listAnnouncements = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT a.*, CONCAT(u.first_name, ' ', u.last_name) AS author_name
     FROM announcements a
     LEFT JOIN users u ON u.user_id = a.author_user_id
     WHERE a.school_id = ?
     ORDER BY a.published_at DESC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createAnnouncement = asyncHandler(async (req, res) => {
  requireFields(req.body, ['title', 'content']);
  const [resIns] = await db.execute(
    `INSERT INTO announcements (school_id, title, content, target_audience, priority, author_user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.schoolId, String(req.body.title).trim(), String(req.body.content).trim(), req.body.target_audience || 'ALL', req.body.priority || 'NORMAL', req.user.user_id]
  );
  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'CREATE_ANNOUNCEMENT', module: 'COMMUNICATION', recordId: resIns.insertId, newValue: { title: req.body.title }, ipAddress: req.ip });
  res.status(201).json({ success: true, announcement_id: resIns.insertId });
});

const listCirculars = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT cir.*, c.name AS class_name
     FROM circulars cir
     LEFT JOIN classes c ON c.class_id = cir.class_id
     WHERE cir.school_id = ?
     ORDER BY COALESCE(cir.event_date, cir.published_at) DESC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createCircular = asyncHandler(async (req, res) => {
  requireFields(req.body, ['title']);
  const [resIns] = await db.execute(
    `INSERT INTO circulars (school_id, title, content, category, target_audience, class_id, event_date, end_date, venue, issued_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.schoolId, String(req.body.title).trim(), req.body.content || '', req.body.category || 'CIRCULAR', req.body.target_audience || 'ALL', optionalPositiveInt(req.body.class_id, 'class_id'), req.body.event_date ? validDateStr(req.body.event_date, 'event_date') : null, req.body.end_date ? validDateStr(req.body.end_date, 'end_date') : null, req.body.venue || null, req.user.user_id]
  );
  res.status(201).json({ success: true, circular_id: resIns.insertId });
});

const listNotifications = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    'SELECT * FROM notifications WHERE user_id = ? AND school_id = ? ORDER BY created_at DESC LIMIT 50',
    [req.user.user_id, req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const notifId = toIntId(req.params.id, 'notification_id');
  await db.execute('UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?', [notifId, req.user.user_id]);
  res.json({ success: true, notification_id: notifId });
});

const listMessages = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT m.*,
            CONCAT(su.first_name, ' ', su.last_name) AS sender_name,
            CONCAT(ru.first_name, ' ', ru.last_name) AS recipient_name
     FROM messages m
     INNER JOIN users su ON su.user_id = m.sender_user_id
     INNER JOIN users ru ON ru.user_id = m.recipient_user_id
     WHERE m.school_id = ? AND (m.sender_user_id = ? OR m.recipient_user_id = ?)
     ORDER BY m.created_at DESC`,
    [req.schoolId, req.user.user_id, req.user.user_id]
  );
  res.json({ success: true, data: rows });
});

const sendMessage = asyncHandler(async (req, res) => {
  requireFields(req.body, ['recipient_user_id', 'subject', 'body']);
  const recipientId = positiveInt(req.body.recipient_user_id, 'recipient_user_id');
  const [[rec]] = await db.execute('SELECT user_id FROM users WHERE user_id = ? AND school_id = ?', [recipientId, req.schoolId]);
  if (!rec) throw notFound('Recipient user not found in this school');

  const [resIns] = await db.execute(
    `INSERT INTO messages (school_id, sender_user_id, recipient_user_id, student_id, subject, body)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.schoolId, req.user.user_id, recipientId, optionalPositiveInt(req.body.student_id, 'student_id'), String(req.body.subject).trim(), String(req.body.body).trim()]
  );

  await db.execute(
    `INSERT INTO notifications (school_id, user_id, title, message, type)
     VALUES (?, ?, ?, ?, 'MESSAGE')`,
    [req.schoolId, recipientId, `New Message: ${String(req.body.subject).trim()}`, `From ${req.user.full_name}`]
  );

  res.status(201).json({ success: true, message_id: resIns.insertId });
});

const listGrievances = asyncHandler(async (req, res) => {
  const params = [req.schoolId];
  let sql = `
    SELECT g.*, CONCAT(u.first_name, ' ', u.last_name) AS submitted_by_name,
           CONCAT(s.first_name, ' ', s.last_name) AS student_name
    FROM grievances g
    INNER JOIN users u ON u.user_id = g.submitted_by_user_id
    LEFT JOIN students s ON s.student_id = g.student_id
    WHERE g.school_id = ?
  `;
  if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(req.user.role_code)) {
    sql += ' AND g.submitted_by_user_id = ?';
    params.push(req.user.user_id);
  }
  sql += ' ORDER BY g.created_at DESC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createGrievance = asyncHandler(async (req, res) => {
  requireFields(req.body, ['subject', 'description']);
  const ticketNo = `GRV-${Date.now().toString().slice(-6)}`;
  const [resIns] = await db.execute(
    `INSERT INTO grievances (school_id, ticket_no, submitted_by_user_id, student_id, category, subject, description, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
    [req.schoolId, ticketNo, req.user.user_id, optionalPositiveInt(req.body.student_id, 'student_id'), req.body.category || 'GENERAL', String(req.body.subject).trim(), String(req.body.description).trim(), req.body.priority || 'NORMAL']
  );
  res.status(201).json({ success: true, grievance_id: resIns.insertId, ticket_no: ticketNo });
});

const updateGrievanceStatus = asyncHandler(async (req, res) => {
  const grievanceId = toIntId(req.params.id, 'grievance_id');
  const [resUpd] = await db.execute(
    'UPDATE grievances SET status = ?, resolution_note = COALESCE(?, resolution_note) WHERE grievance_id = ? AND school_id = ?',
    [String(req.body.status || 'RESOLVED').toUpperCase(), req.body.resolution_note || null, grievanceId, req.schoolId]
  );
  if (resUpd.affectedRows === 0) throw notFound('Grievance not found');
  res.json({ success: true, grievance_id: grievanceId });
});

const listLeaveApplications = asyncHandler(async (req, res) => {
  const params = [req.schoolId];
  let sql = `
    SELECT la.*, CONCAT(u.first_name, ' ', u.last_name) AS applicant_name,
           CONCAT(s.first_name, ' ', s.last_name) AS student_name
    FROM leave_applications la
    INNER JOIN users u ON u.user_id = la.applicant_user_id
    LEFT JOIN students s ON s.student_id = la.student_id
    WHERE la.school_id = ?
  `;
  if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(req.user.role_code)) {
    sql += ' AND la.applicant_user_id = ?';
    params.push(req.user.user_id);
  }
  sql += ' ORDER BY la.created_at DESC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createLeaveApplication = asyncHandler(async (req, res) => {
  requireFields(req.body, ['start_date', 'end_date', 'reason']);
  const startDate = validDateStr(req.body.start_date, 'start_date');
  const endDate = validDateStr(req.body.end_date, 'end_date');
  const daysCount = Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1);
  const [resIns] = await db.execute(
    `INSERT INTO leave_applications (school_id, applicant_user_id, student_id, faculty_id, staff_id, parent_id, leave_type, start_date, end_date, days_count, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
    [req.schoolId, req.user.user_id, optionalPositiveInt(req.body.student_id, 'student_id'), req.user.faculty_id || null, req.user.staff_id || null, req.user.parent_id || null, req.body.leave_type || 'CASUAL', startDate, endDate, daysCount, String(req.body.reason).trim()]
  );
  res.status(201).json({ success: true, leave_id: resIns.insertId });
});

const decideLeaveApplication = asyncHandler(async (req, res) => {
  const leaveId = toIntId(req.params.id, 'leave_id');
  const status = String(req.body.status || 'APPROVED').toUpperCase();
  const [resUpd] = await db.execute(
    'UPDATE leave_applications SET status = ?, approved_by_user_id = ?, action_remarks = ? WHERE leave_id = ? AND school_id = ?',
    [status, req.user.user_id, req.body.action_remarks || null, leaveId, req.schoolId]
  );
  if (resUpd.affectedRows === 0) throw notFound('Leave application not found');
  res.json({ success: true, leave_id: leaveId, status });
});

module.exports = {
  listAnnouncements,
  createAnnouncement,
  listCirculars,
  createCircular,
  listNotifications,
  markNotificationRead,
  listMessages,
  sendMessage,
  listGrievances,
  createGrievance,
  updateGrievanceStatus,
  listLeaveApplications,
  createLeaveApplication,
  decideLeaveApplication,
};
