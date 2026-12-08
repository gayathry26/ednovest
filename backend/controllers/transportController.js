const db = require('../config/database');
const { asyncHandler, notFound } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, nonNegativeNumber, validDateStr } = require('../validators/validators');
const { getCurrentAcademicYear } = require('../repositories/academicRepository');
const { logAudit } = require('../utils/audit');

const getTransportOverview = asyncHandler(async (req, res) => {
  const [vehicles] = await db.execute(
    `SELECT v.*, d.full_name AS driver_name, d.phone AS driver_phone, d.license_number
     FROM vehicles v
     LEFT JOIN drivers d ON d.driver_id = v.driver_id
     WHERE v.school_id = ?
     ORDER BY v.vehicle_id ASC`,
    [req.schoolId]
  );
  const [drivers] = await db.execute('SELECT * FROM drivers WHERE school_id = ? ORDER BY driver_id ASC', [req.schoolId]);
  const [routes] = await db.execute(
    `SELECT r.*, v.vehicle_number, v.model AS vehicle_model, d.full_name AS driver_name,
            (SELECT COUNT(*) FROM route_stops rs WHERE rs.route_id = r.route_id) AS stop_count,
            (SELECT COUNT(*) FROM student_transport_assignments sta WHERE sta.route_id = r.route_id AND sta.status = 'ACTIVE') AS assigned_students
     FROM transport_routes r
     LEFT JOIN vehicles v ON v.vehicle_id = r.vehicle_id
     LEFT JOIN drivers d ON d.driver_id = v.driver_id
     WHERE r.school_id = ?
     ORDER BY r.route_id ASC`,
    [req.schoolId]
  );
  const [stops] = await db.execute(
    `SELECT rs.*, r.route_name
     FROM route_stops rs
     INNER JOIN transport_routes r ON r.route_id = rs.route_id
     WHERE rs.school_id = ?
     ORDER BY rs.route_id ASC, rs.stop_order ASC`,
    [req.schoolId]
  );
  const [assignments] = await db.execute(
    `SELECT sta.*, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            c.name AS class_name, sec.name AS section_name,
            r.route_name, rs.stop_name, v.vehicle_number
     FROM student_transport_assignments sta
     INNER JOIN students s ON s.student_id = sta.student_id
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN transport_routes r ON r.route_id = sta.route_id
     LEFT JOIN route_stops rs ON rs.stop_id = sta.stop_id
     LEFT JOIN vehicles v ON v.vehicle_id = sta.vehicle_id
     WHERE sta.school_id = ?
     ORDER BY sta.assignment_id DESC`,
    [req.schoolId]
  );
  const [maintenance] = await db.execute(
    `SELECT vm.*, v.vehicle_number
     FROM vehicle_maintenance vm
     INNER JOIN vehicles v ON v.vehicle_id = vm.vehicle_id
     WHERE vm.school_id = ?
     ORDER BY vm.scheduled_date DESC`,
    [req.schoolId]
  );

  res.json({ success: true, data: { vehicles, drivers, routes, stops, assignments, maintenance } });
});

const createVehicle = asyncHandler(async (req, res) => {
  requireFields(req.body, ['vehicle_number']);
  const [resIns] = await db.execute(
    `INSERT INTO vehicles (school_id, vehicle_number, model, seating_capacity, driver_id, gps_device_id, gps_enabled, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    [req.schoolId, String(req.body.vehicle_number).trim(), req.body.model || 'School Bus', Number(req.body.seating_capacity || 40), optionalPositiveInt(req.body.driver_id, 'driver_id'), req.body.gps_device_id || null, req.body.gps_enabled ? 1 : 0]
  );
  res.status(201).json({ success: true, vehicle_id: resIns.insertId });
});

const createRoute = asyncHandler(async (req, res) => {
  requireFields(req.body, ['route_name', 'start_point', 'end_point']);
  const [resIns] = await db.execute(
    `INSERT INTO transport_routes (school_id, route_name, start_point, end_point, total_distance_km, vehicle_id, status)
     VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    [req.schoolId, String(req.body.route_name).trim(), String(req.body.start_point).trim(), String(req.body.end_point).trim(), nonNegativeNumber(req.body.total_distance_km || 15, 'total_distance_km'), optionalPositiveInt(req.body.vehicle_id, 'vehicle_id')]
  );
  res.status(201).json({ success: true, route_id: resIns.insertId });
});

const assignStudentTransport = asyncHandler(async (req, res) => {
  requireFields(req.body, ['student_id', 'route_id']);
  const studentId = positiveInt(req.body.student_id, 'student_id');
  const routeId = positiveInt(req.body.route_id, 'route_id');
  const stopId = optionalPositiveInt(req.body.stop_id, 'stop_id');

  const [[st]] = await db.execute('SELECT student_id, academic_year_id FROM students WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  if (!st) throw notFound('Student not found');
  const [[rt]] = await db.execute('SELECT route_id, vehicle_id FROM transport_routes WHERE route_id = ? AND school_id = ?', [routeId, req.schoolId]);
  if (!rt) throw notFound('Route not found');

  const yearId = st.academic_year_id || (await getCurrentAcademicYear(req.schoolId)).academic_year_id;
  const [resIns] = await db.execute(
    `INSERT INTO student_transport_assignments (school_id, student_id, academic_year_id, route_id, stop_id, vehicle_id, pickup_drop_type, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
     ON DUPLICATE KEY UPDATE route_id = VALUES(route_id), stop_id = VALUES(stop_id), vehicle_id = VALUES(vehicle_id), status = 'ACTIVE'`,
    [req.schoolId, studentId, yearId, routeId, stopId, rt.vehicle_id || null, req.body.pickup_drop_type || 'BOTH']
  );

  await logAudit({ schoolId: req.schoolId, userId: req.user.user_id, action: 'ASSIGN_STUDENT_TRANSPORT', module: 'TRANSPORT', recordId: resIns.insertId || studentId, newValue: { student_id: studentId, route_id: routeId }, ipAddress: req.ip });
  res.status(201).json({ success: true, student_id: studentId, route_id: routeId });
});

const createMaintenance = asyncHandler(async (req, res) => {
  requireFields(req.body, ['vehicle_id', 'maintenance_type', 'scheduled_date']);
  const [resIns] = await db.execute(
    `INSERT INTO vehicle_maintenance (school_id, vehicle_id, maintenance_type, scheduled_date, cost, vendor_name, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [req.schoolId, positiveInt(req.body.vehicle_id, 'vehicle_id'), String(req.body.maintenance_type).trim(), validDateStr(req.body.scheduled_date, 'scheduled_date'), nonNegativeNumber(req.body.cost || 0, 'cost'), req.body.vendor_name || null, req.body.status || 'SCHEDULED']
  );
  res.status(201).json({ success: true, maintenance_id: resIns.insertId });
});

module.exports = {
  getTransportOverview,
  createVehicle,
  createRoute,
  assignStudentTransport,
  createMaintenance,
};
