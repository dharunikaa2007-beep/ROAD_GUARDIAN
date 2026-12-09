# RoadGuardian Backend

Express + MySQL backend for the RoadGuardian frontend. Session-table
auth (no JWT) supporting three roles — `user` (citizens), `officer`,
`admin` — the latter two sharing the `Officer` table via a `Role`
column. All tested end-to-end against a real MySQL-compatible
database before delivery (login, role-scoped listing, transactional
complaint creation, assignment, status/repair transactions, access
control, logout).

## 1. Install

```bash
npm install
cp .env.example .env
```

Now edit `.env` — see the next section for the one part that matters
most: pointing at your database.

## 2. Connecting to a database on another computer

This is the main thing to get right. `db/pool.js` never hardcodes a
host — every connection setting comes from `.env`. To point at MySQL
running on a different machine on your network:

**On the computer running MySQL:**

1. Find its LAN IP address (e.g. `192.168.1.42`) — `ipconfig` on
   Windows, `ip addr` / `ifconfig` on Mac/Linux.
2. MySQL must be listening on more than just `localhost`. Find
   `bind-address` in `my.cnf` / `my.ini` and either comment it out or
   set it to `0.0.0.0`, then restart MySQL.
3. Create a MySQL user that's allowed to connect *from other hosts*
   (a user created as `'app'@'localhost'` cannot be reached remotely
   — it must be `'app'@'%'` or `'app'@'<this-backend-machine-IP>'`):
   ```sql
   CREATE USER 'roadguardian_app'@'%' IDENTIFIED BY 'a-real-password';
   CREATE DATABASE roadguardian CHARACTER SET utf8mb4;
   GRANT ALL PRIVILEGES ON roadguardian.* TO 'roadguardian_app'@'%';
   FLUSH PRIVILEGES;
   ```
4. Open port 3306 in that machine's firewall for connections coming
   from the backend's machine (or your whole LAN, if trusted).

**On this backend's `.env`:**
```
DB_HOST=192.168.1.42        <- the MySQL machine's LAN IP
DB_PORT=3306
DB_USER=roadguardian_app
DB_PASSWORD=a-real-password
DB_NAME=roadguardian
DB_SSL=false
```

Then run the schema and seed **from this backend machine** (they
connect using the same `.env`, so wherever the backend can reach the
DB, these can too):
```bash
mysql -h 192.168.1.42 -u roadguardian_app -p roadguardian < db/schema.sql
npm run seed
```

If `npm start` logs `[db] could not connect to MySQL`, it's almost
always one of: `bind-address` still restricting to localhost, the
firewall port, or the MySQL user being scoped to `@'localhost'`
instead of `@'%'`. It is never a code problem — `pool.js` doesn't
change based on where the DB lives.

If MySQL is a managed cloud database instead (PlanetScale, RDS,
Railway, etc.), skip the bind-address/firewall steps — just use the
host/port/credentials they give you and set `DB_SSL=true`.

## 3. Seed data

`npm run seed` wipes and repopulates lookup tables + demo accounts.
Safe to re-run any time you want a clean slate.

| Role | Email | Password |
|---|---|---|
| Admin | `` | `Admin@123` |
| Officer (Maintenance) | `r.kumar@roadguardian.dev` | `Officer@123` |
| Officer (Electrical) | `p.singh@roadguardian.dev` | `Officer@123` |
| Officer (Campus Security) | `m.iyer@roadguardian.dev` | `Officer@123` |
| Officer (Horticulture) | `a.nair@roadguardian.dev` | `Officer@123` |
| Citizen | `citizen@roadguardian.dev` | `Citizen@123` |

Also seeds the 5 hazard categories, 4 statuses (New/Assigned/In
Progress/Resolved), and the same 4 departments already in the
frontend's Management pages, so the two line up immediately.

## 4. Run

```bash
npm start        # or: npm run dev  (auto-restarts on file changes)
```

You should see:
```
[db] connected to <host>:<port>/roadguardian
[server] RoadGuardian API listening on http://localhost:4000
```

## 5. Connecting the frontend

Two things the frontend must do for the session cookie to work:

1. Every `fetch()` call needs `credentials: 'include'`:
   ```js
   fetch('http://localhost:4000/api/complaints/my', { credentials: 'include' })
   ```
2. **Serve the frontend over http, not as a `file://` page.** Cookies
   don't reliably attach to `file://` origins. Easiest fix — from
   the frontend's folder:
   ```bash
   npx serve .          # or: python3 -m http.server 5500
   ```
   Then set `CORS_ORIGIN` in the backend's `.env` to match that exact
   origin (`http://localhost:5500`, or whatever port you used).

`index.html`/`script.js` in the frontend project currently use
hardcoded arrays (`DEPTS`, `OFFICERS_MC`, the `REPORTS` array in My
Reports, the login timeout simulation, etc.) — this backend is ready
for them to be replaced with `fetch()` calls against the endpoints
below, but that frontend rewiring hasn't been done yet. Ask if you
want that done next.

## 6. API reference

All routes are prefixed `/api`. Routes marked 🔒 require a valid
session; role in brackets means only that role may call it.

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Create a citizen account |
| POST | `/auth/login` | public | Log in (any role); sets session cookie |
| GET | `/auth/me` | 🔒 | Current logged-in account |
| POST | `/auth/logout` | 🔒 | Invalidate the session |
| GET | `/categories` | 🔒 | Hazard categories |
| GET | `/statuses` | 🔒 | Status list |
| GET | `/departments` | 🔒 | Departments + live task counts |
| GET | `/officers` | 🔒 | Officers + live task/resolved counts |
| POST | `/complaints` | 🔒 [user] | Create a complaint (multipart, `image` field optional) |
| GET | `/complaints` | 🔒 [officer, admin] | Filtered/paginated list, auto-scoped to the officer's assignments |
| GET | `/complaints/my` | 🔒 [user] | Caller's own complaints |
| GET | `/complaints/map` | 🔒 | Complaints with coordinates, for the Map View |
| GET | `/complaints/:id` | 🔒 | Single complaint (403 if you're not allowed to see it) |
| GET | `/complaints/:id/history` | 🔒 | Assignment + repair history |
| POST | `/complaints/:id/assign` | 🔒 [admin] | Assign to a department + officer |
| PATCH | `/complaints/:id/status` | 🔒 [officer, admin] | Change status + log a repair entry (one transaction) |
| POST | `/complaints/:id/repairs` | 🔒 [officer, admin] | Add a progress note without changing status |
| GET | `/dashboard/summary` | 🔒 | Active/affected-roads/high-risk/resolved-today counts |
| GET | `/dashboard/categories` | 🔒 | Category breakdown for the donut chart |
| GET | `/dashboard/response-times` | 🔒 [officer, admin] | Avg. hours to assign / to resolve |

`GET /api/health` is unauthenticated — quick way to confirm the
server (and its DB connection) is up.

## 7. Project structure

```
server.js               entry point — wires everything together
db/
  pool.js                shared MySQL connection pool (env-driven)
  schema.sql              full DDL — run this once against your DB
  seed.js                  lookup data + demo accounts (bcrypt-hashed)
middleware/
  auth.js                 session lookup, requireAuth, requireRole
  upload.js                multer config for complaint images
  errorHandler.js           centralized error → JSON responses
controllers/               one file per resource, all the SQL lives here
routes/                    Express routers, wire middleware to controllers
utils/
  asyncHandler.js          catches rejected promises in route handlers
  token.js                 random opaque session token generator
uploads/                  saved complainadmin@roadguardian.devt images (served at /uploads/...)
```

## 8. Schema changes from the original document

Documented here so nothing is silently different from what you
handed in. Every change is tied to a specific frontend feature that
was otherwise unimplementable:

1. **`Authentication` table removed.** It duplicated `Users`'
   password with no sync mechanism. `Users.PasswordHash` is now the
   one canonical credential field for citizens.
2. **`Location` gains `Latitude`/`Longitude`.** Required for the Map
   View to plot real markers.
3. **`Officer` gains `Email`, `PasswordHash`, `Role`, `Rating`.**
   Lets officers *and* admins log in through one shared staff table;
   `Role` distinguishes them. `DepartmentID` is nullable so an admin
   isn't forced into a department.
4. **New `Sessions` table.** Session-table auth as discussed — not
   JWT. `AccountID` isn't a foreign key (it points at either `Users`
   or `Officer` depending on `Role`; MySQL can't FK to two tables
   from one column), so that link is validated in application code
   instead — see `controllers/auth.controller.js`.
5. **New `Assignment` table**, instead of putting `DepartmentID`/
   `OfficerID` directly on `Complaint`. Supports reassignment and a
   full assignment history; "who owns this complaint right now" is
   `WHERE ComplaintID = ? AND IsActive = TRUE`.

If your instructor needs the *original* schema untouched, this list
is exactly what to put in a "schema revisions" appendix — each line
already states which feature required it.
