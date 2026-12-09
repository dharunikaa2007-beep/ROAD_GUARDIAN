// controllers/dashboard.controller.js
// Replaces the hardcoded 127/42/15/86 dashboard numbers with real
// aggregate queries.

const { pool } = require('../db/pool');

async function summary(req, res) {
  const [[activeRow]] = await pool.query(
    `SELECT COUNT(*) AS activeComplaints FROM Complaint c
     JOIN Status s ON s.StatusID = c.StatusID WHERE s.StatusName <> 'Resolved'`
  );
  const [[roadsRow]] = await pool.query(
    `SELECT COUNT(DISTINCT c.LocationID) AS affectedRoads FROM Complaint c
     JOIN Status s ON s.StatusID = c.StatusID WHERE s.StatusName <> 'Resolved'`
  );
  const [[highRiskRow]] = await pool.query(
    `SELECT COUNT(*) AS highRiskZones FROM Complaint c
     JOIN Status s ON s.StatusID = c.StatusID
     WHERE s.StatusName <> 'Resolved' AND c.Priority IN ('High','Critical')`
  );
  const [[resolvedTodayRow]] = await pool.query(
    `SELECT COUNT(DISTINCT r.ComplaintID) AS resolvedToday
     FROM RepairLog r
     JOIN Status s ON s.StatusID = r.StatusID
     WHERE s.StatusName = 'Resolved' AND DATE(r.RepairDate) = CURDATE()`
  );
  const [[totalRow]] = await pool.query('SELECT COUNT(*) AS totalComplaints FROM Complaint');
  // "Overdue" isn't a real status or field anywhere in the schema — there's
  // no due-date/SLA column on Complaint. This is a derived heuristic (any
  // still-active complaint reported more than 72 hours ago), used by the
  // Management Overview KPI strip. Flagging it here since it's an
  // invented threshold, not a stored fact.
  const [[overdueRow]] = await pool.query(
    `SELECT COUNT(*) AS overdueTasks FROM Complaint c
     JOIN Status s ON s.StatusID = c.StatusID
     WHERE s.StatusName <> 'Resolved' AND c.DateReported < DATE_SUB(NOW(), INTERVAL 72 HOUR)`
  );

  res.json({
    activeComplaints: activeRow.activeComplaints,
    affectedRoads: roadsRow.affectedRoads,
    highRiskZones: highRiskRow.highRiskZones,
    resolvedToday: resolvedTodayRow.resolvedToday,
    totalComplaints: totalRow.totalComplaints,
    overdueTasks: overdueRow.overdueTasks,
  });
}

// Category breakdown for the donut chart.
async function categoryBreakdown(req, res) {
  const [rows] = await pool.query(`
    SELECT cat.CategoryName AS category, COUNT(*) AS count
    FROM Complaint c JOIN ComplaintCategory cat ON cat.CategoryID = c.CategoryID
    GROUP BY cat.CategoryName ORDER BY count DESC
  `);
  res.json(rows);
}

// Average time from report to first assignment, and report to
// resolution, in hours. Needs AssignedAt (Assignment table) and the
// first 'Resolved' RepairLog row per complaint.
async function responseTimes(req, res) {
  const [[avgAssign]] = await pool.query(`
    SELECT AVG(TIMESTAMPDIFF(MINUTE, c.DateReported, a.AssignedAt)) / 60 AS avgHoursToAssign
    FROM Complaint c
    JOIN Assignment a ON a.ComplaintID = c.ComplaintID
    WHERE a.AssignmentID = (SELECT MIN(a2.AssignmentID) FROM Assignment a2 WHERE a2.ComplaintID = c.ComplaintID)
  `);
  const [[avgResolve]] = await pool.query(`
    SELECT AVG(TIMESTAMPDIFF(MINUTE, c.DateReported, r.RepairDate)) / 60 AS avgHoursToResolve
    FROM Complaint c
    JOIN RepairLog r ON r.ComplaintID = c.ComplaintID
    JOIN Status s ON s.StatusID = r.StatusID
    WHERE s.StatusName = 'Resolved'
      AND r.RepairID = (
        SELECT MIN(r2.RepairID) FROM RepairLog r2
        JOIN Status s2 ON s2.StatusID = r2.StatusID
        WHERE r2.ComplaintID = c.ComplaintID AND s2.StatusName = 'Resolved'
      )
  `);
  res.json({
    avgHoursToAssign: avgAssign.avgHoursToAssign ? Number(avgAssign.avgHoursToAssign).toFixed(1) : null,
    avgHoursToResolve: avgResolve.avgHoursToResolve ? Number(avgResolve.avgHoursToResolve).toFixed(1) : null,
  });
}

module.exports = { summary, categoryBreakdown, responseTimes };