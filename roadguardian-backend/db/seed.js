// db/seed.js
// Populates lookup tables + demo accounts so the frontend has
// something real to render on first run. Passwords are hashed here
// (not in schema.sql) because plain SQL can't call bcrypt.
//
// Run with:  npm run seed
//
// Demo logins created (all use the password shown):
//   Admin:   admin@roadguardian.dev     / Admin@123
//   Officer: r.kumar@roadguardian.dev   / Officer@123
//   Citizen: citizen@roadguardian.dev   / Citizen@123

require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool, verifyConnection } = require('./pool');

async function seed() {
  await verifyConnection();
  const conn = await pool.getConnection();
  try {
    console.log('[seed] clearing existing rows (in FK-safe order)...');
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of ['RepairLog', 'Assignment', 'Complaint', 'Sessions', 'Officer', 'Users', 'Location', 'Department', 'Status', 'ComplaintCategory']) {
      await conn.query(`TRUNCATE TABLE \`${t}\``);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    console.log('[seed] categories...');
    await conn.query(
      'INSERT INTO ComplaintCategory (CategoryName) VALUES (?), (?), (?), (?), (?)',
      ['Pothole', 'Streetlight Fault', 'Waterlogging', 'Fallen Tree', 'Broken Signboard']
    );

    console.log('[seed] statuses...');
    await conn.query(
      'INSERT INTO Status (StatusName) VALUES (?), (?), (?), (?)',
      ['New', 'Assigned', 'In Progress', 'Resolved']
    );

    console.log('[seed] departments...');
    const [deptResult] = await conn.query(
      'INSERT INTO Department (DepartmentName, ContactNumber) VALUES (?,?), (?,?), (?,?), (?,?)',
      [
        'Maintenance Dept.', '0416-2200101',
        'Electrical Dept.', '0416-2200102',
        'Campus Security', '0416-2200103',
        'Horticulture Dept.', '0416-2200104',
      ]
    );
    const firstDeptId = deptResult.insertId; // Maintenance
    const deptIds = {
      Maintenance: firstDeptId,
      Electrical: firstDeptId + 1,
      Security: firstDeptId + 2,
      Horticulture: firstDeptId + 3,
    };

    console.log('[seed] staff (officers + one admin)...');
    const officerPwd = await bcrypt.hash('Officer@123', 10);
    const adminPwd = await bcrypt.hash('Admin@123', 10);
    await conn.query(
      `INSERT INTO Officer (OfficerName, Email, PasswordHash, Phone, DepartmentID, Role, Rating)
       VALUES (?,?,?,?,?,?,?), (?,?,?,?,?,?,?), (?,?,?,?,?,?,?), (?,?,?,?,?,?,?), (?,?,?,?,?,?,?)`,
      [
        'R. Kumar', 'r.kumar@roadguardian.dev', officerPwd, '9840000001', deptIds.Maintenance, 'officer', 4.9,
        'P. Singh', 'p.singh@roadguardian.dev', officerPwd, '9840000002', deptIds.Electrical, 'officer', 4.7,
        'M. Iyer', 'm.iyer@roadguardian.dev', officerPwd, '9840000003', deptIds.Security, 'officer', 4.6,
        'A. Nair', 'a.nair@roadguardian.dev', officerPwd, '9840000004', deptIds.Horticulture, 'officer', 4.4,
        'Admin User', 'admin@roadguardian.dev', adminPwd, '9840000000', null, 'admin', null,
      ]
    );

    console.log('[seed] demo citizen...');
    const citizenPwd = await bcrypt.hash('Citizen@123', 10);
    await conn.query(
      'INSERT INTO Users (Name, Email, Phone, PasswordHash, Address) VALUES (?,?,?,?,?)',
      ['Demo Citizen', 'citizen@roadguardian.dev', '9840009999', citizenPwd, 'VIT Vellore Campus']
    );

    console.log('[seed] done.');
  } finally {
    conn.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
