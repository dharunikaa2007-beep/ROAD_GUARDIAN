// controllers/complaints.controller.js
const { pool } = require('../db/pool');

// ---------- POST /api/complaints ----------
// Report Hazard. Runs as a single transaction: insert Location, then
// insert Complaint referencing it. If either insert fails, both roll
// back — you never end up with an orphaned Location row.
async function createComplaint(req, res) {
  const {
    categoryId, priority, description,
    area, street, landmark, city, pincode,
    latitude, longitude,
  } = req.body;

  if (!categoryId || !description || !priority) {
    return res.status(400).json({ error: 'Category, priority and description are required.' });
  }

  const imagePath = req.file ? `${process.env.UPLOAD_DIR || 'uploads'}/${req.file.filename}` : null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [locResult] = await conn.query(
      'INSERT INTO Location (Area, Street, Landmark, City, Pincode, Latitude, Longitude) VALUES (?,?,?,?,?,?,?)',
      [area || null, street || null, landmark || null, city || null, pincode || null, latitude || null, longitude || null]
    );

    const [statusRows] = await conn.query("SELECT StatusID FROM Status WHERE StatusName = 'New' LIMIT 1");
    if (!statusRows[0]) throw Object.assign(new Error("Status 'New' is not seeded."), { status: 500 });

    const [complaintResult] = await conn.query(
      `INSERT INTO Complaint (UserID, CategoryID, LocationID, Description, Image, Priority, StatusID)
       VALUES (?,?,?,?,?,?,?)`,
      [req.user.id, categoryId, locResult.insertId, description, imagePath, priority, statusRows[0].StatusID]
    );

    await conn.commit();
    return res.status(201).json({ id: complaintResult.insertId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Shared SELECT used by the list/detail/my endpoints so the shape of
// a "complaint" stays consistent everywhere in the frontend.
const BASE_SELECT = `
  SELECT
    c.ComplaintID AS id,
    c.Description AS description,
    c.Image AS image,
    c.DateReported AS dateReported,
    c.Priority AS priority,
    s.StatusID AS statusId,
    s.StatusName AS status,
    cat.CategoryID AS categoryId,
    cat.CategoryName AS category,
    u.UserID AS userId,
    u.Name AS reporterName,
    l.Area AS area, l.Street AS street, l.Landmark AS landmark, l.City AS city, l.Pincode AS pincode,
    l.Latitude AS latitude, l.Longitude AS longitude,
    a.DepartmentID AS departmentId, dept.DepartmentName AS departmentName,
    a.OfficerID AS officerId, off.OfficerName AS officerName
  FROM Complaint c
  JOIN Status s ON s.StatusID = c.StatusID
  JOIN ComplaintCategory cat ON cat.CategoryID = c.CategoryID
  JOIN Users u ON u.UserID = c.UserID
  JOIN Location l ON l.LocationID = c.LocationID
  LEFT JOIN Assignment a ON a.ComplaintID = c.ComplaintID AND a.IsActive = TRUE
  LEFT JOIN Department dept ON dept.DepartmentID = a.DepartmentID
  LEFT JOIN Officer off ON off.OfficerID = a.OfficerID
`;

// ---------- GET /api/complaints ----------
// Admin/staff listing. Role scoping happens here, server-side —
// per the review notes, hiding an admin button in the UI is not
// security; the query itself must restrict what an Officer can see.
async function listComplaints(req, res) {
  const { status, priority, category, from, to, search, page = 1, limit = 20 } = req.query;
  const where = [];
  const params = [];

  if (req.user.role === 'officer') {
    where.push('a.OfficerID = ?');
    params.push(req.user.id);
  }
  // Admins see everything — no extra filter.

  if (status) { where.push('s.StatusName = ?'); params.push(status); }
  if (priority) { where.push('c.Priority = ?'); params.push(priority); }
  if (category) { where.push('cat.CategoryName = ?'); params.push(category); }
  if (from) { where.push('c.DateReported >= ?'); params.push(from); }
  if (to) { where.push('c.DateReported <= ?'); params.push(to); }
  if (search) {
    where.push('(c.Description LIKE ? OR l.Area LIKE ? OR l.Street LIKE ? OR CAST(c.ComplaintID AS CHAR) LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (pageNum - 1) * limitNum;

  const [rows] = await pool.query(
    `${BASE_SELECT} ${whereSql} ORDER BY c.DateReported DESC LIMIT ? OFFSET ?`,
    [...params, limitNum, offset]
  );
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM Complaint c
     JOIN Status s ON s.StatusID = c.StatusID
     JOIN ComplaintCategory cat ON cat.CategoryID = c.CategoryID
     JOIN Location l ON l.LocationID = c.LocationID
     LEFT JOIN Assignment a ON a.ComplaintID = c.ComplaintID AND a.IsActive = TRUE
     ${whereSql}`,
    params
  );

  res.json({
    data: rows,
    pagination: { page: pageNum, limit: limitNum, total: countRows[0].total, totalPages: Math.ceil(countRows[0].total / limitNum) },
  });
}

// ---------- GET /api/complaints/my ----------
// Scoped through the session, never through a client-supplied user id.
async function myComplaints(req, res) {
  const [rows] = await pool.query(`${BASE_SELECT} WHERE c.UserID = ? ORDER BY c.DateReported DESC`, [req.user.id]);
  res.json(rows);
}

// ---------- GET /api/complaints/map ----------
async function mapComplaints(req, res) {
  const [rows] = await pool.query(`
    SELECT c.ComplaintID AS id, cat.CategoryName AS category, s.StatusName AS status,
           c.Priority AS priority, l.Latitude AS latitude, l.Longitude AS longitude,
           l.Area AS area, l.Street AS street
    FROM Complaint c
    JOIN ComplaintCategory cat ON cat.CategoryID = c.CategoryID
    JOIN Status s ON s.StatusID = c.StatusID
    JOIN Location l ON l.LocationID = c.LocationID
    WHERE l.Latitude IS NOT NULL AND l.Longitude IS NOT NULL
  `);
  res.json(rows);
}

// ---------- GET /api/complaints/repairs/recent ----------
// Backs the Home dashboard's "Repair History" panel, which used to be
// 5 hand-written fake entries. RepairLog only stores a single timestamp
// per entry (no start/end pair), so there's no real "45 min" duration to
// report — this returns the actual date/remarks/officer instead.
async function recentRepairs(req, res) {
  const [rows] = await pool.query(`
    SELECT r.RepairID AS id, r.RepairDate AS date, r.Remarks AS remarks,
           s.StatusName AS status, o.OfficerName AS officerName,
           cat.CategoryName AS category, l.Area AS area, l.Street AS street
    FROM RepairLog r
    JOIN Officer o ON o.OfficerID = r.OfficerID
    JOIN Complaint c ON c.ComplaintID = r.ComplaintID
    JOIN ComplaintCategory cat ON cat.CategoryID = c.CategoryID
    JOIN Location l ON l.LocationID = c.LocationID
    JOIN Status s ON s.StatusID = r.StatusID
    ORDER BY r.RepairDate DESC
    LIMIT 6
  `);
  res.json(rows);
}

function canView(req, complaint) {
  if (req.user.role === 'admin') return true;
  if (req.user.role === 'user') return complaint.userId === req.user.id;
  if (req.user.role === 'officer') return complaint.officerId === req.user.id;
  return false;
}

// ---------- GET /api/complaints/:id ----------
async function getComplaint(req, res) {
  const [rows] = await pool.query(`${BASE_SELECT} WHERE c.ComplaintID = ?`, [req.params.id]);
  const complaint = rows[0];
  if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });
  if (!canView(req, complaint)) return res.status(403).json({ error: 'You cannot view this complaint.' });
  res.json(complaint);
}

// ---------- GET /api/complaints/:id/history ----------
async function getHistory(req, res) {
  const [complaintRows] = await pool.query(`${BASE_SELECT} WHERE c.ComplaintID = ?`, [req.params.id]);
  const complaint = complaintRows[0];
  if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });
  if (!canView(req, complaint)) return res.status(403).json({ error: 'You cannot view this complaint.' });

  const [repairs] = await pool.query(
    `SELECT r.RepairID AS id, r.RepairDate AS date, r.Remarks AS remarks,
            s.StatusName AS status, o.OfficerName AS officerName
     FROM RepairLog r
     JOIN Status s ON s.StatusID = r.StatusID
     JOIN Officer o ON o.OfficerID = r.OfficerID
     WHERE r.ComplaintID = ?
     ORDER BY r.RepairDate ASC`,
    [req.params.id]
  );
  const [assignments] = await pool.query(
    `SELECT a.AssignmentID AS id, a.AssignedAt AS assignedAt, a.IsActive AS isActive,
            d.DepartmentName AS departmentName, o.OfficerName AS officerName
     FROM Assignment a
     JOIN Department d ON d.DepartmentID = a.DepartmentID
     JOIN Officer o ON o.OfficerID = a.OfficerID
     WHERE a.ComplaintID = ?
     ORDER BY a.AssignedAt ASC`,
    [req.params.id]
  );

  res.json({ complaint, assignments, repairs });
}

// ---------- POST /api/complaints/:id/assign ----------
// Admin only (enforced by route middleware). Deactivates any current
// assignment and creates a new active one, so history is preserved.
async function assignComplaint(req, res) {
  const { departmentId, officerId } = req.body;
  if (!departmentId || !officerId) {
    return res.status(400).json({ error: 'departmentId and officerId are required.' });
  }

  const [officerRows] = await pool.query(
    'SELECT OfficerID FROM Officer WHERE OfficerID = ? AND DepartmentID = ? AND Role = "officer"',
    [officerId, departmentId]
  );
  if (!officerRows[0]) {
    return res.status(400).json({ error: 'That officer does not belong to the selected department.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE Assignment SET IsActive = FALSE WHERE ComplaintID = ? AND IsActive = TRUE', [req.params.id]);
    await conn.query(
      'INSERT INTO Assignment (ComplaintID, DepartmentID, OfficerID, AssignedBy, IsActive) VALUES (?,?,?,?,TRUE)',
      [req.params.id, departmentId, officerId, req.user.id]
    );
    const [statusRows] = await conn.query("SELECT StatusID FROM Status WHERE StatusName = 'Assigned' LIMIT 1");
    if (statusRows[0]) {
      await conn.query('UPDATE Complaint SET StatusID = ? WHERE ComplaintID = ?', [statusRows[0].StatusID, req.params.id]);
    }
    await conn.commit();
    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- PATCH /api/complaints/:id/status ----------
// Officer (only if assigned to them) or Admin. Writes Complaint.StatusID
// and inserts a RepairLog row in the same transaction — if one half
// fails, both roll back, so the complaint and its history can't drift
// out of sync.
async function updateStatus(req, res) {
  const { statusId, remarks } = req.body;
  if (!statusId) return res.status(400).json({ error: 'statusId is required.' });

  if (req.user.role === 'officer') {
    const [assignRows] = await pool.query(
      'SELECT 1 FROM Assignment WHERE ComplaintID = ? AND OfficerID = ? AND IsActive = TRUE',
      [req.params.id, req.user.id]
    );
    if (!assignRows.length) {
      return res.status(403).json({ error: 'This complaint is not assigned to you.' });
    }
  }

  // An officer's own OfficerID is required by RepairLog; an admin
  // making the change logs it under their own OfficerID too, since
  // Officer is the shared staff table for both roles.
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE Complaint SET StatusID = ? WHERE ComplaintID = ?', [statusId, req.params.id]);
    await conn.query(
      'INSERT INTO RepairLog (ComplaintID, OfficerID, Remarks, StatusID) VALUES (?,?,?,?)',
      [req.params.id, req.user.id, remarks || null, statusId]
    );
    await conn.commit();
    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- POST /api/complaints/:id/repairs ----------
// A repair note that doesn't necessarily change status (e.g. "parts
// ordered, work continues"). Kept separate from updateStatus so an
// officer can log progress without forcing a status transition.
async function addRepair(req, res) {
  const { remarks, statusId } = req.body;
  if (!remarks) return res.status(400).json({ error: 'remarks is required.' });

  const currentStatusId = statusId || (
    await pool.query('SELECT StatusID FROM Complaint WHERE ComplaintID = ?', [req.params.id])
  )[0][0]?.StatusID;

  await pool.query(
    'INSERT INTO RepairLog (ComplaintID, OfficerID, Remarks, StatusID) VALUES (?,?,?,?)',
    [req.params.id, req.user.id, remarks, currentStatusId]
  );
  res.status(201).json({ ok: true });
}

// ---------- GET /api/complaints/allocations/recent ----------
// Backs the Management Overview's "Recent Allocations" panel, which used
// to be 4 hand-written fake entries. Assignment.AssignedAt gives a real
// "when was this handed to a department" timestamp to sort by.
async function recentAllocations(req, res) {
  const [rows] = await pool.query(`
    SELECT a.AssignmentID AS id, a.AssignedAt AS assignedAt,
           c.ComplaintID AS complaintId, cat.CategoryName AS category, c.Priority AS priority,
           l.Area AS area, l.Street AS street,
           d.DepartmentName AS departmentName, s.StatusName AS status
    FROM Assignment a
    JOIN Complaint c ON c.ComplaintID = a.ComplaintID
    JOIN ComplaintCategory cat ON cat.CategoryID = c.CategoryID
    JOIN Location l ON l.LocationID = c.LocationID
    JOIN Department d ON d.DepartmentID = a.DepartmentID
    JOIN Status s ON s.StatusID = c.StatusID
    WHERE a.IsActive = TRUE
    ORDER BY a.AssignedAt DESC
    LIMIT 6
  `);
  res.json(rows);
}

module.exports = {
  createComplaint, listComplaints, myComplaints, mapComplaints, recentRepairs, recentAllocations,
  getComplaint, getHistory, assignComplaint, updateStatus, addRepair,
};