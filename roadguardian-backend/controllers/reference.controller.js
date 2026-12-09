// controllers/reference.controller.js
// Simple lookup-table reads that populate dropdowns and the
// Management pages. Departments/Officers responses include the
// aggregate counts the Management UI already expects (active task
// count, resolution rate) so script.js doesn't need a second
// round-trip per card.

const { pool } = require('../db/pool');

async function listCategories(req, res) {
  const [rows] = await pool.query('SELECT CategoryID AS id, CategoryName AS name FROM ComplaintCategory ORDER BY CategoryName');
  res.json(rows);
}

async function listStatuses(req, res) {
  const [rows] = await pool.query('SELECT StatusID AS id, StatusName AS name FROM Status ORDER BY StatusID');
  res.json(rows);
}

async function listDepartments(req, res) {
  const [rows] = await pool.query(`
    SELECT
      d.DepartmentID AS id,
      d.DepartmentName AS name,
      d.ContactNumber AS contactNumber,
      COUNT(DISTINCT CASE WHEN a.IsActive = TRUE AND s.StatusName <> 'Resolved' THEN c.ComplaintID END) AS activeTasks,
      COUNT(DISTINCT CASE WHEN s.StatusName = 'Resolved' THEN c.ComplaintID END) AS resolvedTasks,
      COUNT(DISTINCT CASE WHEN a.IsActive = TRUE THEN c.ComplaintID END) AS totalAssigned
    FROM Department d
    LEFT JOIN Assignment a ON a.DepartmentID = d.DepartmentID
    LEFT JOIN Complaint c ON c.ComplaintID = a.ComplaintID
    LEFT JOIN Status s ON s.StatusID = c.StatusID
    GROUP BY d.DepartmentID, d.DepartmentName, d.ContactNumber
    ORDER BY d.DepartmentName
  `);
  const withRate = rows.map((r) => ({
    ...r,
    resolutionRate: r.totalAssigned > 0 ? Math.round((r.resolvedTasks / r.totalAssigned) * 100) : 0,
  }));
  res.json(withRate);
}

async function listOfficers(req, res) {
  const [rows] = await pool.query(`
    SELECT
      o.OfficerID AS id,
      o.OfficerName AS name,
      o.Phone AS phone,
      o.Role AS role,
      o.Rating AS rating,
      d.DepartmentID AS departmentId,
      d.DepartmentName AS departmentName,
      COUNT(DISTINCT CASE WHEN a.IsActive = TRUE AND s.StatusName <> 'Resolved' THEN c.ComplaintID END) AS activeTasks,
      COUNT(DISTINCT CASE WHEN s.StatusName = 'Resolved' THEN c.ComplaintID END) AS resolvedCount
    FROM Officer o
    LEFT JOIN Department d ON d.DepartmentID = o.DepartmentID
    LEFT JOIN Assignment a ON a.OfficerID = o.OfficerID
    LEFT JOIN Complaint c ON c.ComplaintID = a.ComplaintID
    LEFT JOIN Status s ON s.StatusID = c.StatusID
    WHERE o.Role = 'officer'
    GROUP BY o.OfficerID, o.OfficerName, o.Phone, o.Role, o.Rating, d.DepartmentID, d.DepartmentName
    ORDER BY o.OfficerName
  `);
  res.json(rows);
}

module.exports = { listCategories, listStatuses, listDepartments, listOfficers };
