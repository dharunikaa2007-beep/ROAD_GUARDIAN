/* ============================================================
   ROADGUARDIAN — API integration
   Talks to the Express/MySQL backend built for this project.
   Everything else in this file that used to read a hardcoded
   array now calls apiFetch() instead. Change API_BASE if your
   backend isn't running on localhost:4000 — e.g. when the
   backend is deployed elsewhere, set window.RG_API_BASE before
   this script loads (a small inline <script> tag in index.html
   is the easiest way).
   ============================================================ */
const API_BASE = window.RG_API_BASE || 'http://localhost:4000/api';

// Filled in right after a successful login / on page load via
// /api/auth/me. Read this instead of re-deriving role from the DOM.
let currentAccount = null;

/**
 * Thin wrapper around fetch() that:
 *  - always sends the session cookie (credentials:'include')
 *  - sets JSON headers unless the body is FormData (image upload)
 *  - throws a plain Error with the backend's message on failure
 *  - on 401 (session missing/expired), bounces back to the login
 *    screen instead of leaving the app in a half-authenticated state
 */
async function apiFetch(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: isFormData
      ? { ...(options.headers || {}) }
      : { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });

  let data = null;
  try { data = await res.json(); } catch (_) { /* empty body, fine */ }

  if (res.status === 401) {
    if (window.__rgHandling401) throw new Error('Not authenticated.');
    window.__rgHandling401 = true;
    const loginScreen = document.getElementById('loginScreen');
    if (loginScreen && !loginScreen.classList.contains('login-dismissed')) {
      // Already on the login screen — just surface the error.
      window.__rgHandling401 = false;
      throw new Error((data && data.error) || 'Please log in.');
    }
    setTimeout(() => window.location.reload(), 900);
    throw new Error('Session expired — returning to login.');
  }

  if (!res.ok) {
    throw new Error((data && data.error) || `Request failed (${res.status})`);
  }
  return data;
}

/** Updates the topbar name/role/avatar and shows/hides role-gated
 *  nav items once we know who's logged in. */
function applyAccountToChrome(account) {
  currentAccount = account;
  const firstName = (account.name || '').split(' ')[0] || account.email;
  const roleLabel = { user: 'Citizen', officer: 'Field Officer', admin: 'Municipal Officer' }[account.role] || account.role;

  const nameEl = document.querySelector('.profile-chip .profile-name');
  const roleEl = document.querySelector('.profile-chip .profile-role');
  const avatarEl = document.querySelector('.profile-chip .avatar');
  if (nameEl) nameEl.textContent = firstName;
  if (roleEl) roleEl.textContent = roleLabel;
  if (avatarEl) avatarEl.textContent = firstName.charAt(0).toUpperCase();

  const accountLine = document.querySelector('.rh-account-line, .settings-account small');
  if (accountLine) accountLine.textContent = `${account.name} · ${roleLabel}`;

  // Citizen-only vs staff-only nav. Matches the backend's actual role
  // restrictions (POST /complaints and GET /complaints/my are
  // user-only; GET /complaints and Management data are officer/admin).
  const citizenOnlyHrefs = ['#report-hazard', '#my-reports'];
  const staffOnlyHrefs = ['#complaints', '#management'];
  document.querySelectorAll('.sb-link, .nav-link').forEach((link) => {
    const href = link.getAttribute('href');
    if (citizenOnlyHrefs.includes(href)) {
      link.style.display = account.role === 'user' ? '' : 'none';
    }
    if (staffOnlyHrefs.includes(href)) {
      link.style.display = account.role === 'user' ? 'none' : '';
    }
  });
  const mgmtSub = document.getElementById('sbMgmtSub');
  if (mgmtSub && account.role === 'user') mgmtSub.style.display = 'none';
}

/* ============================================================
   ROADGUARDIAN — Login Screen Logic (merged from dbms.js)
   Wrapped in its own IIFE so nothing here touches the global
   scope the rest of script.js runs in.
   ============================================================ */
(function () {
  // ============================================================
  // ROADGUARDIAN — Login Page Logic
  // Vanilla JS only. Designed to POST to a backend (Node/Express +
  // MySQL) at /api/auth/login — replace LOGIN_ENDPOINT with your
  // real route when the backend is wired up.
  // ============================================================

  const LOGIN_ENDPOINT = "/api/auth/login";

  // ---------- Live system clock (click to toggle 12/24-hour format) ----------
  let use12Hour = false;
  function updateClock() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-GB', { hour12: use12Hour });
    const dateStr = now.toLocaleDateString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric'
    }).toUpperCase();

    document.getElementById('timeValue').textContent = timeStr;
    document.getElementById('dateValue').textContent = dateStr;
  }
  updateClock();
  setInterval(updateClock, 1000);

  document.getElementById('systemTime').addEventListener('click', () => {
    use12Hour = !use12Hour;
    updateClock();
    showLoginToast(`Switched to ${use12Hour ? '12' : '24'}-hour format`);
  });

  // ---------- Password visibility toggle ----------
  const toggleBtn = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('password');

  toggleBtn.addEventListener('click', () => {
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    toggleBtn.innerHTML = isHidden ? '&#128064;' : '&#128065;';
  });

  // ---------- Toast helper ----------
  const toastEl = document.getElementById('loginToast');
  function showLoginToast(message, isError = false) {
    toastEl.textContent = message;
    toastEl.style.borderLeftColor = isError ? '#e8332c' : '#22c55e';
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  // ---------- Cursor-following headlight spotlight ----------
  const spotlight = document.getElementById('spotlight');
  if (spotlight && window.matchMedia('(min-width: 641px)').matches) {
    window.addEventListener('mousemove', (e) => {
      const xPct = (e.clientX / window.innerWidth) * 100;
      const yPct = (e.clientY / window.innerHeight) * 100;
      spotlight.style.setProperty('--mx', `${xPct}%`);
      spotlight.style.setProperty('--my', `${yPct}%`);
    });
  }

  // ---------- Generic click ripple for buttons ----------
  function attachRipple(el) {
    el.addEventListener('click', (e) => {
      const rect = el.getBoundingClientRect();
      const ripple = document.createElement('span');
      const size = Math.max(rect.width, rect.height) * 1.2;
      ripple.className = 'ripple';
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      el.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove());
    });
  }
  document.querySelectorAll('.btn-login, .btn-otp').forEach(attachRipple);

  // ---------- Scan-sweep animation on input focus ----------
  document.querySelectorAll('.input-group input').forEach((input) => {
    input.addEventListener('focus', () => {
      const group = input.closest('.input-group');
      group.classList.remove('scanning');
      // restart animation
      requestAnimationFrame(() => group.classList.add('scanning'));
    });
  });

  // ---------- Login form submit ----------
  const form = document.getElementById('loginForm');
  const loginBtn = form.querySelector('.btn-login');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const userId = document.getElementById('userId').value.trim();
    const password = document.getElementById('password').value;
    const rememberMe = document.getElementById('rememberMe').checked;

    if (!userId || !password) {
      showLoginToast('Please enter both User ID and Password', true);
      return;
    }

    const labelEl = loginBtn.querySelector('.btn-label');
    const originalText = labelEl.textContent;
    labelEl.textContent = 'AUTHENTICATING…';
    loginBtn.classList.add('authenticating');
    loginBtn.disabled = true;

    try {
      const account = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ userId, password, rememberMe }),
      });
      applyAccountToChrome(account);

      loginBtn.classList.remove('authenticating');
      loginBtn.classList.add('arrived');
      labelEl.textContent = 'WELCOME';
      showLoginToast('Login successful — loading dashboard…');
      await new Promise(resolve => setTimeout(resolve, 900));

      // Reveal the RoadGuardian dashboard underneath, with the boot-sequence
      // loader playing on top of the handoff.
      const loginScreen = document.getElementById('loginScreen');
      if (loginScreen) loginScreen.classList.add('login-dismissed');
      playSiteLoader();
    } catch (err) {
      showLoginToast(err.message || 'Invalid credentials. Please try again.', true);
    } finally {
      loginBtn.classList.remove('authenticating', 'arrived');
      labelEl.textContent = originalText;
      loginBtn.disabled = false;
    }
  });

  // ---------- Login with OTP (stub) ----------
  document.querySelector('.btn-otp').addEventListener('click', () => {
    const userId = document.getElementById('userId').value.trim();
    if (!userId) {
      showLoginToast('Enter your User ID first to receive an OTP', true);
      return;
    }
    showLoginToast(`OTP sent to registered contact for ${userId}`);
  });

  // ---------- Forgot password (stub) ----------
  document.querySelector('.forgot-link').addEventListener('click', (e) => {
    e.preventDefault();
    showLoginToast('Password reset link flow not yet wired to backend', true);
  });

  // ---------- Feature list — click to preview (full dashboard stub) ----------
  document.querySelectorAll('.feature-item').forEach((item) => {
    item.addEventListener('click', () => {
      const wasActive = item.classList.contains('active');
      document.querySelectorAll('.feature-item.active').forEach((el) => el.classList.remove('active'));
      if (!wasActive) {
        item.classList.add('active');
        showLoginToast(item.dataset.msg || 'Coming soon in the full dashboard.');
      }
    });
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.click(); }
    });
  });

  // ---------- Hazard snapshot — live counters (placeholder data) ----------
  // Swap this static object for a fetch() to your MySQL-backed
  // /api/hazards/summary endpoint once available.
  const hazardSnapshot = {
    active: 127,
    affectedRoads: 42,
    highRisk: 15,
    resolvedToday: 86
  };

  // Animate each stat counting up from 0 on load
  function countUp(el, target, duration = 1200) {
    const start = performance.now();
    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      el.textContent = Math.round(eased * target);
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  countUp(document.getElementById('statActive'), hazardSnapshot.active);
  countUp(document.getElementById('statRoads'), hazardSnapshot.affectedRoads);
  countUp(document.getElementById('statHigh'), hazardSnapshot.highRisk);
  countUp(document.getElementById('statResolved'), hazardSnapshot.resolvedToday);

})();
// ============================================================
// ROADGUARDIAN — Smart Road Hazard Management (VIT Vellore)
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  initSiteLoader();
  initThemeToggle();
  initNavUnderline();
  initLiveClock();
  initCounters();
  initDonutChart();
  loadHomeDashboard();
  loadHomeDeptAndOfficerPerf();
  initGauges();
  initProgressBars();
  initScrollReveal();
  initModal();
  initMapPins();
  initRipples();
  initSidebar();
  initSidebarQuickActions();
  initFabNavigation();
  initReportHazardForm();
  initSettingsSection();
  initIntegratedViewClicks();
  initManagementToggle();
  initAllComplaintsView();
  initMapView();
  initMyReportsView();
  restoreSessionIfPresent();
});

// If a valid session cookie already exists (page refresh, or a new
// tab), skip straight past the login screen instead of forcing the
// person to log in again every time.
async function restoreSessionIfPresent() {
  try {
    const account = await apiFetch('/auth/me');
    applyAccountToChrome(account);
    const loginScreen = document.getElementById('loginScreen');
    if (loginScreen) loginScreen.classList.add('login-dismissed');
  } catch (_) {
    // No valid session — the login screen stays up, which is already
    // its default state on page load. Nothing to do.
  }
}

/* ---------- Site preloader — now plays AFTER a successful login (right as
   the dashboard is revealed), not before the login screen. initSiteLoader()
   just builds the row elements once; playSiteLoader() actually runs it. ---------- */
function initSiteLoader() {
  const linesEl = document.getElementById('siteLoaderLines');
  if (!linesEl || linesEl.children.length) return;

  const items = [
    ['VISION SYSTEM', 'ONLINE'],
    ['V2X NETWORK', 'CONNECTED'],
    ['ROAD INTELLIGENCE', 'ACTIVE'],
    ['DRIVER SAFETY', 'READY']
  ];
  items.forEach(([label, stat]) => {
    const row = document.createElement('div');
    row.className = 'site-loader-line';
    row.innerHTML = `<span class="dots">${label}</span><span class="stat">${stat}</span>`;
    linesEl.appendChild(row);
  });
}

function playSiteLoader() {
  const loader = document.getElementById('siteLoader');
  const linesEl = document.getElementById('siteLoaderLines');
  if (!loader || !linesEl) return;

  loader.classList.remove('hide');
  linesEl.querySelectorAll('.site-loader-line').forEach((row) => row.classList.remove('on'));
  // force a reflow so the .show class re-triggers the mark's fade-in animation
  // and the line reveals every time this plays, not just the first.
  void loader.offsetWidth;
  loader.classList.add('show');

  linesEl.querySelectorAll('.site-loader-line').forEach((row, i) => {
    setTimeout(() => row.classList.add('on'), 260 + i * 300);
  });

  setTimeout(() => { loader.classList.add('hide'); }, 1700);
  setTimeout(() => { loader.classList.remove('show', 'hide'); }, 2350);
}

/* ---------- Management — Overview hub (hover tooltip + click drawer)
   and Management Center (dept cards / officer table / kanban), ported
   directly from the standalone mockup. ---------- */
function initIntegratedViewClicks() {
  // Was a hardcoded 6-department object (fake officer names like
  // "R. Nathan — On site" with invented completion %/response times).
  // Your database only has 4 real departments, so this now fetches them
  // for real and hides the 2 unused hex-node slots. Populated by
  // loadHubOverview() further down, once styleForDept() exists.
  let HUB_DEPTS = {};

  const stage = document.getElementById('hubStage');
  const tooltip = document.getElementById('tooltip');
  const drawer = document.getElementById('mgmtDrawer');
  const drawerOverlay = document.getElementById('mgmtDrawerOverlay');

  function openDrawer(key) {
    const d = HUB_DEPTS[key];
    if (!d || !drawer) return;
    document.getElementById('mgmtDrawerTitle').textContent = d.name;
    document.getElementById('mgmtDrawerSub').textContent = `${d.complaints} active complaints · ${d.resolvedTasks} resolved to date`;
    const iconEl = document.getElementById('mgmtDrawerIcon');
    iconEl.innerHTML = `<svg class="icon"><use href="#${d.icon}"/></svg>`;
    iconEl.style.background = `var(--${d.color}-dim)`;
    iconEl.style.color = `var(--${d.color})`;

    // 4th stat used to be "Avg. Response Time" — there's no per-department
    // query for that on the backend (only a site-wide average exists), so
    // rather than invent a number, this shows Resolved To Date instead.
    document.getElementById('mgmtDrawerStats').innerHTML = `
      <div class="drawer-stat"><div class="v" style="color:var(--${d.color})">${d.complaints}</div><div class="l">Active Complaints</div></div>
      <div class="drawer-stat"><div class="v">${d.officers}</div><div class="l">Assigned Officers</div></div>
      <div class="drawer-stat"><div class="v">${d.completion}</div><div class="l">Completion Rate</div></div>
      <div class="drawer-stat"><div class="v">${d.resolvedTasks}</div><div class="l">Resolved To Date</div></div>
    `;
    document.getElementById('mgmtDrawerOfficers').innerHTML = d.team.length
      ? d.team.map((t) => `<div class="drawer-officer"><span class="dot"></span>${t}</div>`).join('')
      : `<div class="drawer-officer"><span class="dot"></span>No officers assigned to this department yet.</div>`;

    drawer.classList.add('open');
    drawerOverlay.classList.add('open');
  }
  function closeDrawer() {
    drawer.classList.remove('open');
    drawerOverlay.classList.remove('open');
  }
  document.getElementById('mgmtDrawerClose')?.addEventListener('click', closeDrawer);
  drawerOverlay?.addEventListener('click', closeDrawer);

  // Handlers now look up HUB_DEPTS[node.dataset.dept] at event time (not
  // at setup time), since the real data arrives asynchronously via
  // loadHubOverview() after this listener is attached.
  document.querySelectorAll('#view-management .node').forEach((node) => {
    const card = node.querySelector('.node-card');
    if (!card) return;
    const line = document.getElementById(card.dataset.line);

    node.addEventListener('mouseenter', () => {
      const data = HUB_DEPTS[node.dataset.dept];
      if (!data) return;
      if (line) line.classList.add('hot');
      document.getElementById('ttTitle').textContent = data.name;
      document.getElementById('ttComplaints').textContent = data.complaints;
      document.getElementById('ttOfficers').textContent = data.officers;
      document.getElementById('ttCompletion').textContent = data.completion;
      document.getElementById('ttResponse').textContent = data.resolvedTasks + ' resolved';

      const stageRect = stage.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      let left = nodeRect.left - stageRect.left + nodeRect.width / 2 - 110;
      left = Math.max(4, Math.min(left, stageRect.width - 224));
      let top = nodeRect.top - stageRect.top - 150;
      if (top < 0) top = nodeRect.bottom - stageRect.top + 10;
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
      tooltip.classList.add('show');
    });
    node.addEventListener('mouseleave', () => {
      if (line) line.classList.remove('hot');
      tooltip.classList.remove('show');
    });
    node.addEventListener('click', () => openDrawer(node.dataset.dept));
  });

  /* ---------- Management Center: department cards (real data) ---------- */
  const DEPT_STYLE = {
    'Maintenance Dept.': { icon: 'i-cone', color: 'red' },
    'Electrical Dept.': { icon: 'i-bolt', color: 'orange' },
    'Campus Security': { icon: 'i-shield', color: 'cyan' },
    'Horticulture Dept.': { icon: 'i-tree', color: 'green' },
  };
  function styleForDept(name) {
    return DEPT_STYLE[name] || { icon: 'i-cone', color: 'red' };
  }

  /* ---------- Overview hub: populate the real 4 departments into the
     first 4 hex-node slots, hide the 2 unused ones. ---------- */
  async function loadHubOverview() {
    try {
      const [depts, officers] = await Promise.all([apiFetch('/departments'), apiFetch('/officers')]);
      const nodes = Array.from(document.querySelectorAll('#view-management .node'));
      const newHubDepts = {};

      nodes.forEach((node, i) => {
        const dept = depts[i];
        const card = node.querySelector('.node-card');
        const line = card && document.getElementById(card.dataset.line);
        if (!dept) {
          // More hex slots than real departments — hide the leftovers.
          node.style.display = 'none';
          if (line) line.style.display = 'none';
          return;
        }
        node.style.display = '';
        if (line) line.style.display = '';
        node.dataset.dept = String(dept.id);

        const style = styleForDept(dept.name);
        const nameEl = node.querySelector('.node-name');
        const countEl = node.querySelector('.node-count');
        const iconUse = node.querySelector('.node-icon use');
        if (nameEl) nameEl.innerHTML = dept.name.toUpperCase().replace(' ', '<br>');
        if (countEl) countEl.textContent = dept.activeTasks;
        if (iconUse) iconUse.setAttribute('href', '#' + style.icon);

        const deptOfficers = officers.filter((o) => o.departmentId === dept.id);
        newHubDepts[dept.id] = {
          name: dept.name,
          icon: style.icon,
          color: style.color,
          complaints: dept.activeTasks,
          resolvedTasks: dept.resolvedTasks,
          officers: deptOfficers.length,
          completion: dept.resolutionRate + '%',
          // Real activeTasks-derived stand-in for a live "on site / en
          // route" status field that doesn't exist anywhere in the schema.
          team: deptOfficers.map((o) => `${o.name} — ${o.activeTasks > 0 ? o.activeTasks + ' active task' + (o.activeTasks > 1 ? 's' : '') : 'Available'}`),
        };
      });

      HUB_DEPTS = newHubDepts;
    } catch (err) {
      console.warn('[management] could not load hub overview:', err.message);
    }
  }

  /* ---------- Overview: KPI strip, task-flow diagram, workload rings,
     recent allocations — all were hardcoded/invented before. ---------- */
  function allocStatusClass(status) {
    return { New: 'pending', Assigned: 'assigned', 'In Progress': 'progress', Resolved: 'resolved' }[status] || 'pending';
  }
  function timeAgo(dateStr) {
    const d = new Date((dateStr || '').replace(' ', 'T'));
    if (isNaN(d)) return '';
    const mins = Math.max(1, Math.round((Date.now() - d.getTime()) / 60000));
    if (mins < 60) return mins + 'm ago';
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    return Math.round(hrs / 24) + 'd ago';
  }

  async function loadOverviewExtras() {
    try {
      const [summary, response, depts, officers, allocations] = await Promise.all([
        apiFetch('/dashboard/summary'),
        apiFetch('/dashboard/response-times'),
        apiFetch('/departments'),
        apiFetch('/officers'),
        apiFetch('/complaints/allocations/recent'),
      ]);

      // ---- KPI strip ----
      const totalResolved = summary.totalComplaints - summary.activeComplaints;
      const completionPct = summary.totalComplaints ? Math.round((totalResolved / summary.totalComplaints) * 100) : 0;
      const availableOfficers = officers.filter((o) => o.activeTasks === 0).length;
      const availabilityPct = officers.length ? Math.round((availableOfficers / officers.length) * 100) : 0;

      document.getElementById('kpiTaskCompletion').textContent = completionPct + '%';
      document.getElementById('kpiAvgResponse').textContent = (response.avgHoursToAssign || 0) + ' hrs';
      document.getElementById('kpiOfficerAvail').textContent = availabilityPct + '%';
      document.getElementById('kpiTasksCompleted').textContent = totalResolved;
      document.getElementById('kpiOverdue').textContent = summary.overdueTasks;

      // ---- Task flow diagram + flow strip + workload rings ----
      // 6 fixed visual slots, only 4 real departments — hide the extras.
      const rowIds = ['frow0', 'frow1', 'frow2', 'frow3', 'frow4', 'frow5'];
      const chipIds = ['fchip0', 'fchip1', 'fchip2', 'fchip3', 'fchip4', 'fchip5'];
      const pathPairIds = [['fglow0', 'fcore0'], ['fglow1', 'fcore1'], ['fglow2', 'fcore2'], ['fglow3', 'fcore3'], ['fglow4', 'fcore4'], ['fglow5', 'fcore5']];
      const ringIds = ['ring0', 'ring1', 'ring2', 'ring3', 'ring4'];
      let totalActive = 0;

      rowIds.forEach((rid, i) => {
        const dept = depts[i];
        const row = document.getElementById(rid);
        const chip = document.getElementById(chipIds[i]);
        const [glowId, coreId] = pathPairIds[i];
        const glow = document.getElementById(glowId);
        const core = document.getElementById(coreId);
        if (!dept) {
          if (row) row.style.display = 'none';
          if (chip) chip.style.display = 'none';
          if (glow) glow.style.display = 'none';
          if (core) core.style.display = 'none';
          return;
        }
        totalActive += dept.activeTasks;
        const style = styleForDept(dept.name);
        if (row) {
          row.querySelector('.ficon svg use')?.setAttribute('href', '#' + style.icon);
          row.querySelector('.fname').innerHTML = dept.name.toUpperCase().replace(' ', '<br>');
          row.querySelector('.fnum').textContent = dept.activeTasks;
        }
        if (chip) chip.querySelector('.fchip-num').textContent = dept.activeTasks;
      });
      document.getElementById('flowRingTotal').textContent = totalActive;

      ringIds.forEach((rid, i) => {
        const dept = depts[i];
        const ring = document.getElementById(rid);
        if (!ring) return;
        if (!dept) { ring.style.display = 'none'; return; }
        ring.style.display = '';
        const ringEl = ring.querySelector('.ring');
        ringEl.style.setProperty('--pct', dept.resolutionRate);
        ringEl.querySelector('span').textContent = dept.resolutionRate + '%';
        ring.querySelector('.ring-label').innerHTML = dept.name.replace(' Dept.', '').replace(' ', '<br>');
      });

      // ---- Recent Allocations ----
      const allocWrap = document.getElementById('mgmtAllocList');
      if (allocWrap) {
        allocWrap.innerHTML = allocations.length ? allocations.map((a) => {
          const style = styleForDept(a.departmentName);
          const loc = [a.area, a.street].filter(Boolean).join(', ') || 'Location on file';
          const cls = allocStatusClass(a.status);
          return `
            <div class="alloc-item">
              <div class="alloc-row">
                <div class="alloc-icon bg-${style.color} c-${style.color}"><svg class="icon"><use href="#${style.icon}"/></svg></div>
                <div class="alloc-body">
                  <div class="alloc-title">${a.category} — ${loc}</div>
                  <div class="alloc-sub">Assigned to ${a.departmentName}</div>
                </div>
                <div class="alloc-meta"><span class="status-tag ${cls}">${a.status.toUpperCase()}</span><span class="alloc-time">${timeAgo(a.assignedAt)}</span></div>
              </div>
            </div>`;
        }).join('') : '<p style="padding:16px;color:var(--text-dim,#888)">No assignments yet.</p>';
      }
    } catch (err) {
      console.warn('[management] could not load overview extras:', err.message);
    }
  }

  const deptRow = document.getElementById('deptRow');
  async function loadDepartments() {
    if (!deptRow) return;
    try {
      const depts = await apiFetch('/departments');
      deptRow.innerHTML = '';
      depts.forEach((d) => {
        const style = styleForDept(d.name);
        const el = document.createElement('div');
        el.className = `dept-card brd-${style.color}`;
        el.innerHTML = `
          <div class="dept-top c-${style.color}"><svg class="icon c-${style.color}"><use href="#${style.icon}"/></svg></div>
          <div class="dept-body">
            <div class="dept-name">${d.name.toUpperCase().replace(' ', '<br>')}</div>
            <div class="dept-count-row"><span class="dept-count c-${style.color}">${d.activeTasks}</span><span class="dept-count-label">Active Tasks</span></div>
            <div class="dept-bottom">
              <div class="dept-bar"><span style="width:${d.resolutionRate}%;background:var(--${style.color})"></span></div>
              <svg class="icon dept-arrow"><use href="#i-arrow"/></svg>
            </div>
          </div>`;
        el.addEventListener('click', () => showLiveToast(`${d.name} — ${d.resolutionRate}% resolution rate, ${d.resolvedTasks} resolved.`));
        deptRow.appendChild(el);
      });
    } catch (err) {
      deptRow.innerHTML = `<div class="rd-empty"><p>Could not load departments: ${err.message}</p></div>`;
    }
  }

  /* ---------- Management Center: officers table (real data) ---------- */
  const officerBody = document.getElementById('officerBody');
  async function loadOfficers() {
    if (!officerBody) return;
    try {
      const officers = await apiFetch('/officers');
      officerBody.innerHTML = '';
      officers.forEach((o) => {
        const style = styleForDept(o.departmentName);
        const initials = o.name.split(' ').map((p) => p[0]).join('').toUpperCase().slice(0, 2);
        const load = Math.min(100, o.activeTasks * 15); // approximate — backend doesn't track a precise load%
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><div class="officer-name-cell"><div class="officer-initials c-${style.color}">${initials}</div>${o.name}</div></td>
          <td><span class="dept-pill c-${style.color}">${o.departmentName || 'Unassigned'}</span></td>
          <td style="color:var(--text-2)">Field Officer</td>
          <td><div class="status-cell online"><span class="sdot"></span>Online</div></td>
          <td class="mono">${o.activeTasks}</td>
          <td><div class="load-cell"><span class="load-pct c-${style.color}">${load}%</span><div class="load-track"><span style="width:${load}%;background:var(--${style.color})"></span></div></div></td>
          <td><div class="contact-cell">
            <div class="contact-btn" data-toast="Calling ${o.name}"><svg class="icon"><use href="#i-phone"/></svg></div>
            <div class="contact-btn" data-toast="Emailing ${o.name}"><svg class="icon"><use href="#i-mail"/></svg></div>
            <div class="contact-btn" data-toast="${o.name} options"><svg class="icon"><use href="#i-dots"/></svg></div>
          </div></td>`;
        officerBody.appendChild(tr);
        tr.querySelectorAll('[data-toast]').forEach((el) => el.addEventListener('click', (e) => {
          e.stopPropagation();
          showLiveToast(el.dataset.toast + ' — not wired up in this preview');
        }));
      });
    } catch (err) {
      officerBody.innerHTML = `<tr><td colspan="7">Could not load officers: ${err.message}</td></tr>`;
    }
  }

  /* ---------- Management Center: work allocation kanban (derived
     from real complaints, grouped client-side by status) ---------- */
  const kanban = document.getElementById('kanban');
  const KANBAN_COLUMNS = [
    { statuses: ['New'], title: 'NEW', color: 'red' },
    { statuses: ['Assigned'], title: 'ASSIGNED', color: 'orange' },
    { statuses: ['In Progress'], title: 'IN PROGRESS', color: 'cyan' },
    { statuses: ['Resolved'], title: 'RESOLVED', color: 'green' },
  ];
  function kanbanIconFor(category) {
    const c = (category || '').toLowerCase();
    if (c.includes('pothole')) return 'i-cone';
    if (c.includes('street')) return 'i-bolt';
    if (c.includes('water')) return 'i-drop';
    if (c.includes('tree')) return 'i-tree';
    return 'i-cone';
  }
  async function loadKanban() {
    if (!kanban) return;
    try {
      const res = await apiFetch('/complaints?limit=100');
      const complaints = res.data;
      kanban.innerHTML = '';
      KANBAN_COLUMNS.forEach((col) => {
        const items = complaints.filter((c) => col.statuses.includes(c.status));
        let cardsHTML = items.map((c) => {
          const dateStr = new Date(c.dateReported.replace(' ', 'T')).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
          const isResolved = c.status === 'Resolved';
          return `
            <div class="kcard" data-toast="${c.category} #${c.id} — opening task detail" data-id="${c.id}" data-status="${c.status}">
              <div class="kcard-top">
                <div class="kicon bg-${col.color} c-${col.color}"><svg class="icon"><use href="#${kanbanIconFor(c.category)}"/></svg></div>
                <div class="kcard-body">
                  <div class="kcard-title">${c.category} <span style="color:var(--text-3);font-weight:400;">#${c.id}</span></div>
                  <div class="kcard-loc">${[c.area, c.street].filter(Boolean).join(', ') || 'Location on file'}</div>
                </div>
                ${isResolved ? `<div class="kcheck"><svg class="icon"><use href="#i-check"/></svg></div>` : `<div class="kcard-date">${dateStr}</div>`}
              </div>
              <div class="ktags">
                <span class="dept-pill c-${col.color}" style="font-size:9px;padding:3px 8px;">${c.departmentName || 'Unassigned'}</span>
                ${isResolved ? `<span class="ktag bg-green c-green">RESOLVED</span>` : `<span class="ktag bg-${col.color} c-${col.color}">${c.priority.toUpperCase()}</span>`}
              </div>
            </div>`;
        }).join('');
        if (!items.length) cardsHTML = `<div style="padding:16px 0;color:var(--text-3);font-size:12px;">No complaints in this stage.</div>`;

        const wrap = document.createElement('div');
        wrap.innerHTML = `
          <div class="section" style="padding:16px;margin-bottom:0;">
            <div class="kcol-head">
              <div><div class="kcol-title c-${col.color}">${col.title}</div><div class="kcol-count">${items.length} Tasks</div></div>
              <div class="kcol-menu" data-toast="${col.title} column options"><svg class="icon" style="width:16px;height:16px"><use href="#i-dots"/></svg></div>
            </div>
            ${cardsHTML}
          </div>`;
        kanban.appendChild(wrap);
      });

      kanban.querySelectorAll('.kcard[data-status="New"]').forEach((card) => {
        card.addEventListener('click', (e) => { e.stopPropagation(); assignComplaintFlow(card.dataset.id); });
      });
      kanban.querySelectorAll('[data-toast]:not(.kcard)').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          showLiveToast(el.dataset.toast + ' — not wired up in this preview');
        });
      });
    } catch (err) {
      kanban.innerHTML = `<div class="rd-empty"><p>Could not load work allocation: ${err.message}</p></div>`;
    }
  }

  // Minimal admin-only assignment flow: pick department then officer
  // (both fetched already) via simple prompts, POST the assignment,
  // then refresh the board. Deliberately simple — swap for a proper
  // dropdown UI whenever you want to polish this further.
  async function assignComplaintFlow(complaintId) {
    if (!currentAccount || currentAccount.role !== 'admin') {
      showLiveToast('Only an admin can assign complaints.');
      return;
    }
    try {
      const [depts, officers] = await Promise.all([apiFetch('/departments'), apiFetch('/officers')]);
      const picked = await rgPickDeptAndOfficer(`Assign complaint #${complaintId}`, depts, officers);
      if (!picked) { showLiveToast('Assignment cancelled.'); return; }
      const { dept, officer } = picked;

      await apiFetch(`/complaints/${complaintId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ departmentId: dept.id, officerId: officer.id }),
      });
      showLiveToast(`Complaint #${complaintId} assigned to ${officer.name}.`);
      loadKanban();
      loadDepartments();
      loadOfficers();
    } catch (err) {
      showLiveToast(err.message || 'Could not assign this complaint.');
    }
  }

  document.querySelectorAll('a[href="#management"]').forEach((link) => {
    link.addEventListener('click', () => { loadHubOverview(); loadOverviewExtras(); loadDepartments(); loadOfficers(); loadKanban(); });
  });
  loadHubOverview();
  loadOverviewExtras();
  loadDepartments();
  loadOfficers();
  loadKanban();

  document.querySelectorAll('#view-management .view-all[data-toast]').forEach((el) => {
    el.addEventListener('click', () => showLiveToast(el.textContent.trim() + ' — not wired up in this preview'));
  });
}

/* ---------- Management — Overview / Management Center toggle ---------- */
/* ---------- All Complaints — literal transplant of the standalone
   mockup: complaint list, detail modal, live sync clock. ---------- */
function initAllComplaintsView() {
  const list = document.getElementById('cpList');
  if (!list) return;

  const GLYPH_BY_CATEGORY = [
    { match: 'pothole', glyph: '◉' },
    { match: 'street', glyph: '⚡' },
    { match: 'water', glyph: '≋' },
    { match: 'tree', glyph: '⚠' },
    { match: 'sign', glyph: '▤' },
  ];
  function glyphFor(category) {
    const c = (category || '').toLowerCase();
    const found = GLYPH_BY_CATEGORY.find((e) => c.includes(e.match));
    return found ? found.glyph : '⚠';
  }
  function statusClassFor(status) {
    return { New: 'active', Assigned: 'active', 'In Progress': 'progress', Resolved: 'resolved' }[status] || 'active';
  }
  function statusLabelFor(status) {
    return { New: 'NEW', Assigned: 'ASSIGNED', 'In Progress': 'IN PROGRESS', Resolved: 'RESOLVED' }[status] || status.toUpperCase();
  }
  function mapApiComplaint(c) {
    const d = new Date(c.dateReported.replace(' ', 'T'));
    return {
      id: `RG-${String(c.id).padStart(4, '0')}`,
      rawId: c.id,
      type: (c.category || '').toUpperCase(),
      glyph: glyphFor(c.category),
      loc: [c.area, c.street].filter(Boolean).join(', ') || 'Location on file',
      full: [c.area, c.street, c.landmark, c.city].filter(Boolean).join(', ') || 'Location on file',
      date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      sev: (c.priority || 'medium').toLowerCase(),
      status: statusClassFor(c.status),
      statusLabel: statusLabelFor(c.status),
      desc: c.description || 'No description provided.',
      impact: c.priority === 'Critical' || c.priority === 'High' ? 'HIGH' : 'MEDIUM',
      response: c.officerName ? `ASSIGNED TO ${c.officerName.toUpperCase()}` : (c.departmentName ? `ROUTED TO ${c.departmentName.toUpperCase()}` : 'AWAITING ASSIGNMENT'),
      lat: c.latitude != null ? Number(c.latitude) : null,
      lng: c.longitude != null ? Number(c.longitude) : null,
    };
  }

  function renderRows(complaints) {
    list.innerHTML = '';
    if (!complaints.length) {
      list.innerHTML = `<div class="rd-empty" style="padding:40px;"><p>No complaints match the current filters.</p></div>`;
      return;
    }
    complaints.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `
        <div class="id">${c.id}</div>
        <div class="type"><span class="glyph">${c.glyph}</span> ${c.type}</div>
        <div class="loc">${c.loc}<span class="time">${c.date} • ${c.time}</span></div>
        <div class="tags">
          <span class="tag ${c.sev}">${c.sev.toUpperCase()}</span>
          <span class="status ${c.status}"><span class="d"></span>${c.statusLabel}</span>
        </div>
        <div class="view">VIEW →</div>
      `;
      row.addEventListener('click', () => openDetail(c));
      list.appendChild(row);
    });
  }

  const overlay = document.getElementById('overlay');
  const detailBody = document.getElementById('detailBody');

  function openDetail(c) {
    detailBody.innerHTML = `
      <div class="detail-head">
        <div>
          <div class="dl">INCIDENT DETAILS</div>
          <div class="did">${c.id}</div>
          <h3>${c.glyph} ${c.type}</h3>
          <span class="tag ${c.sev}">${c.sev.toUpperCase()}</span>
        </div>
        <button class="close-x" onclick="closeDetail()">✕</button>
      </div>
      <div class="d-section">
        <div class="dt">LOCATION</div>
        <div class="dd">${c.full}</div>
      </div>
      <div class="d-section">
        <div class="dt">REPORTED</div>
        <div class="dd">${c.date} · ${c.time}</div>
      </div>
      <div class="d-section">
        <div class="dt">STATUS</div>
        <div class="dd status ${c.status}"><span class="d"></span>${c.statusLabel}</div>
      </div>
      <div class="d-section">
        <div class="dt">DESCRIPTION</div>
        <div class="dd dim">${c.desc}</div>
      </div>
      <div class="d-section">
        <div class="dt">TRAFFIC IMPACT</div>
        <div class="dd">${c.impact}</div>
      </div>
      <div class="d-section" style="border-bottom:none;">
        <div class="dt">RESPONSE STATUS</div>
        <div class="dd">${c.response}</div>
      </div>
      <div class="detail-actions">
        <div class="d-btn secondary" id="detailViewMap">VIEW ON MAP</div>
        <div class="d-btn primary" id="detailUpdateStatus">UPDATE STATUS</div>
        <div class="d-btn secondary" id="detailAssignTeam">ASSIGN TEAM</div>
      </div>
    `;
    overlay.classList.add('open');

    // These three were previously plain <div>s with no click handler at
    // all — wiring them here to the real endpoints built for this project.
    document.getElementById('detailViewMap').onclick = () => viewComplaintOnMap(c);
    document.getElementById('detailUpdateStatus').onclick = () => updateComplaintStatusFlow(c);
    document.getElementById('detailAssignTeam').onclick = () => assignComplaintFromDetail(c);
  }
  function closeDetail() { overlay.classList.remove('open'); }

  // Flies the (already-initialized) Leaflet map to this complaint's real
  // coordinates and drops a single marker for it. Deliberately doesn't
  // touch Map View's own incident list (still demo data) — this only
  // needs the map instance itself, which initMapView() sets up on load.
  function viewComplaintOnMap(c) {
    if (c.lat == null || c.lng == null) {
      showLiveToast('This complaint has no location pinned yet.');
      return;
    }
    closeDetail();
    showAppView('view-map');
    setSidebarActiveLink('map');
    setTimeout(() => {
      if (!window.__rgMap) { showLiveToast('Map failed to load.'); return; }
      window.__rgMap.invalidateSize();
      window.__rgMap.flyTo([c.lat, c.lng], 16.5, { duration: 1.1 });
      if (window.__rgReportsMarker) window.__rgMap.removeLayer(window.__rgReportsMarker);
      window.__rgReportsMarker = L.marker([c.lat, c.lng]).addTo(window.__rgMap)
        .bindPopup(`${c.id} — ${c.type}`).openPopup();
    }, 200);
  }

  // Simple prompt-based flow (same pattern used in Management's Kanban
  // board) — pick a new status by name, PATCH it, then refresh the list.
  async function updateComplaintStatusFlow(c) {
    if (!currentAccount || (currentAccount.role !== 'admin' && currentAccount.role !== 'officer')) {
      showLiveToast('Only an officer or admin can update status.');
      return;
    }
    try {
      const statuses = await apiFetch('/statuses');
      const match = await rgPickStatus(`New status for ${c.id}`, statuses, c.statusLabel);
      if (!match) { showLiveToast('Status update cancelled.'); return; }
      const remarks = window.prompt('Add a note (optional):') || null;
      await apiFetch(`/complaints/${c.rawId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ statusId: match.id, remarks }),
      });
      showLiveToast(`${c.id} updated to ${match.name}.`);
      closeDetail();
      loadComplaints();
    } catch (err) {
      showLiveToast(err.message || 'Could not update status.');
    }
  }

  // Same department -> officer prompt flow as the Management view's
  // assignComplaintFlow(), duplicated here since that one is scoped
  // inside a different view-init function and isn't reachable from here.
  async function assignComplaintFromDetail(c) {
    if (!currentAccount || currentAccount.role !== 'admin') {
      showLiveToast('Only an admin can assign complaints.');
      return;
    }
    try {
      const [depts, officers] = await Promise.all([apiFetch('/departments'), apiFetch('/officers')]);
      const picked = await rgPickDeptAndOfficer(`Assign ${c.id}`, depts, officers);
      if (!picked) { showLiveToast('Assignment cancelled.'); return; }
      const { dept, officer } = picked;

      await apiFetch(`/complaints/${c.rawId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ departmentId: dept.id, officerId: officer.id }),
      });
      showLiveToast(`${c.id} assigned to ${officer.name}.`);
      closeDetail();
      loadComplaints();
    } catch (err) {
      showLiveToast(err.message || 'Could not assign this complaint.');
    }
  }
  // exposed globally since the modal's close button uses an inline onclick=""
  window.closeDetail = closeDetail;

  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeDetail(); });

  async function loadComplaints() {
    try {
      const res = await apiFetch('/complaints?limit=100');
      const mapped = res.data.map(mapApiComplaint);
      renderRows(mapped);

      const counts = {
        pending: mapped.filter((c) => c.status === 'active' && res.data.find((d) => d.id === c.rawId).status === 'New').length,
        assigned: mapped.filter((c) => res.data.find((d) => d.id === c.rawId).status === 'Assigned').length,
        progress: mapped.filter((c) => c.status === 'progress').length,
        resolved: mapped.filter((c) => c.status === 'resolved').length,
        critical: mapped.filter((c) => c.sev === 'critical').length,
        highRisk: mapped.filter((c) => c.sev === 'critical' || c.sev === 'high').length,
      };
      const today = new Date().toDateString();
      const resolvedToday = res.data.filter((d) => d.status === 'Resolved' && new Date(d.dateReported.replace(' ', 'T')).toDateString() === today).length;
      const affectedRoads = new Set(res.data.filter((d) => d.status !== 'Resolved').map((d) => d.street || d.area)).size;

      const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setText('acStatTotal', res.pagination.total);
      setText('acStatPending', counts.pending + counts.assigned);
      setText('acStatProgress', counts.progress);
      setText('acStatResolved', counts.resolved);
      setText('acStatCritical', String(counts.critical).padStart(2, '0'));
      setText('acStatHighRisk', counts.highRisk);
      setText('acMonActive', res.pagination.total);
      setText('acMonCritical', String(counts.critical).padStart(2, '0'));
      setText('acMonPending', counts.pending + counts.assigned);
      setText('acMonResolved', counts.resolved);
      setText('acRecordCount', `${res.pagination.total} RECORDS`);
      setText('acBarActive', res.pagination.total);
      setText('acBarHighRisk', counts.highRisk);
      setText('acBarRoads', affectedRoads);
      setText('acBarResolved', resolvedToday);
    } catch (err) {
      list.innerHTML = `<div class="rd-empty" style="padding:40px;"><p>Could not load complaints: ${err.message}</p></div>`;
    }
  }

  document.querySelectorAll('a[href="#complaints"]').forEach((link) => {
    link.addEventListener('click', loadComplaints);
  });
  loadComplaints();

  // live sync clock
  function tick() {
    const now = new Date();
    document.getElementById('syncTime').textContent = now.toTimeString().slice(0, 8);
  }
  tick();
  setInterval(tick, 1000);
}

/* ---------- Map View — literal transplant of the standalone Leaflet
   mockup (incidents, layers, filters, intel panel). ---------- */
function initMapView(){
  if (window.__rgMapInitialized) return;
  if (typeof L === 'undefined') {
    console.warn('Leaflet failed to load (offline or CDN blocked) — Map View will stay empty.');
    return;
  }
  window.__rgMapInitialized = true;

  /* ---------------- DATA ---------------- */
  var COLORS = { critical:'#ff3348', high:'#ff8a2b', medium:'#ffd23f', resolved:'#35d68a' };

  var VIT = [12.9692, 79.1559];

  // Was a hardcoded array of 6 fake incidents (RG-0122..RG-0127) — now
  // loaded for real from GET /complaints/map (a backend endpoint that
  // already existed for exactly this, just never called). Populated by
  // loadIncidents() below; starts empty so buildMarkers() has something
  // safe to iterate before the first fetch resolves.
  var incidents = [];

  var riskZones = [
    { name:'VIT MAIN GATE — CRITICAL ZONE', level:'critical', center:[12.9698,79.1556], radius:230 },
    { name:'KATPADI ROAD — HIGH RISK', level:'high', points:[[12.9721,79.1500],[12.9712,79.1462],[12.9695,79.1440],[12.9683,79.1450],[12.9700,79.1478],[12.9712,79.1508]] },
    { name:'HOSTEL ROAD — HIGH RISK', level:'high', center:[12.9668,79.1583], radius:190 }
  ];

  var roadNetwork = [
    { name:'Vellore–Chennai Road', level:'critical', path:[[12.9558,79.1394],[12.9578,79.1430],[12.9612,79.1462],[12.9650,79.1498],[12.9680,79.1528],[12.9698,79.1556],[12.9716,79.1584],[12.9740,79.1620]] },
    { name:'Katpadi Road', level:'high', path:[[12.9698,79.1556],[12.9705,79.1520],[12.9711,79.1490],[12.9709,79.1462],[12.9700,79.1438],[12.9690,79.1412]] },
    { name:'Hostel Road', level:'high', path:[[12.9698,79.1556],[12.9685,79.1568],[12.9672,79.1580],[12.9660,79.1592],[12.9645,79.1602]] },
    { name:'VIT Campus Road', level:'medium', path:[[12.9698,79.1556],[12.9710,79.1572],[12.9724,79.1601],[12.9736,79.1622]] },
    { name:'Gandhi Nagar Link', level:'medium', path:[[12.9698,79.1556],[12.9672,79.1543],[12.9645,79.1530],[12.9622,79.1517]] },
    { name:'Katpadi Station Link', level:'low', path:[[12.9690,79.1412],[12.9700,79.1428],[12.9709,79.1445]] }
  ];

  var icons = {
    tree:'<path d="M12 2 8 9h3l-4 6h4v6h2v-6h4l-4-6h3z"/>',
    pothole:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="rgba(0,0,0,0.4)"/>',
    water:'<path d="M12 2s6 7.5 6 11.5A6 6 0 1 1 6 13.5C6 9.5 12 2 12 2z"/>',
    light:'<circle cx="12" cy="9" r="5"/><rect x="10" y="15" width="4" height="6" rx="1"/>',
    accident:'<path d="M12 2 22 20H2z"/>',
    debris:'<rect x="4" y="10" width="6" height="6" transform="rotate(15 7 13)"/><rect x="13" y="9" width="6" height="6" transform="rotate(-20 16 12)"/>'
  };

  /* ---------------- REAL DATA (was the hardcoded incidents array) ---------------- */
  function categoryIcon(category){
    var c = (category||'').toLowerCase();
    if (c.indexOf('tree') > -1) return 'tree';
    if (c.indexOf('pothole') > -1) return 'pothole';
    if (c.indexOf('water') > -1) return 'water';
    if (c.indexOf('light') > -1) return 'light';
    if (c.indexOf('accident') > -1 || c.indexOf('debris') > -1) return 'debris';
    return 'pothole';
  }
  function severityFor(row){
    if (row.status === 'Resolved') return 'resolved';
    if (row.priority === 'Critical') return 'critical';
    if (row.priority === 'High') return 'high';
    return 'medium';
  }
  function statusLabelFor(status){
    return { New:'ACTIVE', Assigned:'ACTIVE', 'In Progress':'IN PROGRESS', Resolved:'RESOLVED' }[status] || (status||'').toUpperCase();
  }
  function mapToIncident(row){
    return {
      id: 'CMP-'+row.id, rawId: row.id,
      type: row.category, title: row.category,
      location: [row.area, row.street].filter(Boolean).join(', ') || 'Location on file',
      lat: Number(row.latitude), lng: Number(row.longitude),
      severity: severityFor(row), status: statusLabelFor(row.status),
      icon: categoryIcon(row.category),
      desc: null, timeline: null // filled lazily by ensureIncidentDetail() when opened
    };
  }
  function fmtHistTime(dateStr){
    var d = new Date((dateStr||'').replace(' ', 'T'));
    return isNaN(d) ? dateStr : d.toLocaleString([], {hour:'2-digit', minute:'2-digit', day:'2-digit', month:'short'});
  }
  // The map endpoint deliberately returns only lightweight marker fields
  // (no description, no history) so the initial load stays fast. The
  // description + real timeline are fetched only for the one incident
  // that's actually opened, via GET /complaints/:id/history, and cached
  // on the incident object so re-opening it doesn't refetch.
  async function ensureIncidentDetail(inc){
    if (inc.desc !== null) return inc;
    try {
      var hist = await apiFetch('/complaints/'+inc.rawId+'/history');
      inc.desc = hist.complaint.description || 'No description provided.';
      var steps = [{ t:'REPORT RECEIVED', time: fmtHistTime(hist.complaint.dateReported), done:true }];
      hist.assignments.forEach(function(a){
        steps.push({ t:'ASSIGNED TO '+(a.officerName||'OFFICER').toUpperCase()+' ('+(a.departmentName||'').toUpperCase()+')', time: fmtHistTime(a.assignedAt), done:true });
      });
      hist.repairs.forEach(function(r){
        steps.push({ t:(r.status||'UPDATE').toUpperCase()+(r.remarks ? ' — '+r.remarks : ''), time: fmtHistTime(r.date), done:true });
      });
      if (hist.complaint.status !== 'Resolved') {
        if (steps.length > 1) steps[steps.length-1].done = false, steps[steps.length-1].active = true;
        else steps.push({ t:'AWAITING RESPONSE', time:'PENDING', active:true });
      }
      inc.timeline = steps;
    } catch (err) {
      inc.desc = 'Could not load full details: '+err.message;
      inc.timeline = [];
    }
    return inc;
  }
  async function loadIncidents(){
    try {
      var rows = await apiFetch('/complaints/map');
      incidents = rows.map(mapToIncident);
    } catch (err) {
      console.warn('[map] could not load live incidents:', err.message);
      incidents = [];
    }
    buildMarkers();
    if (incidents.length) {
      selectIncident(incidents[0].id, true);
    } else {
      var dv = document.getElementById('detail-view');
      if (dv) dv.innerHTML = '<div class="rd-empty" style="padding:24px;"><p>No hazards with a pinned location yet.</p></div>';
    }
  }

  /* ---------------- MAP INIT ---------------- */
  var map = L.map('rgMap', {
    center: VIT, zoom: 14.2, zoomControl:false, attributionControl:true,
    renderer: L.svg(), minZoom:11, maxZoom:18
  });
  window.__rgMap = map;
  L.control.attribution({position:'bottomright', prefix:false}).addTo(map);
  L.control.zoom({position:'bottomright'}).addTo(map);

  // satellite terrain base (Esri World Imagery — free, no API key required)
  var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom:19, attribution:'Esri, Maxar, Earthstar Geographics'
  }).addTo(map);

  // OpenStreetMap standard tiles (free, no API key) used as the roads+labels
  // overlay. We invert/hue-rotate it into a dark "GIS" palette with CSS so we
  // get the same cinematic dark look without depending on a keyed CARTO tile.
  var roadsOverlay = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, subdomains:'abc', attribution:'&copy; OpenStreetMap contributors', opacity:0.9
  }).addTo(map);

  // cinematic tint via CSS filters on the tile panes
  sat.getContainer().style.filter = 'brightness(0.55) contrast(1.25) saturate(0.55) sepia(0.35) hue-rotate(-15deg)';
  roadsOverlay.getContainer().style.mixBlendMode = 'screen';
  roadsOverlay.getContainer().style.filter = 'invert(1) hue-rotate(180deg) brightness(0.85) contrast(1.35) saturate(0.35)';

  /* ---------------- LAYER GROUPS ---------------- */
  var zonesLayer = L.layerGroup().addTo(map);
  var roadsLayer = L.layerGroup().addTo(map);
  var trafficLayer = L.layerGroup().addTo(map);
  var hazardsLayer = L.layerGroup().addTo(map);
  var labelLayer = L.layerGroup().addTo(map);

  function levelColor(l){
    if(l==='critical') return COLORS.critical;
    if(l==='high') return COLORS.orange;
    if(l==='medium') return COLORS.yellow;
    return 'rgba(255,255,255,0.55)';
  }

  /* risk zones */
  riskZones.forEach(function(z){
    var color = levelColor(z.level);
    var shape;
    if(z.radius){
      L.circle(z.center, {radius:z.radius*1.5, color:color, weight:0, fillColor:color, fillOpacity:0.06, className:'rg-zone-glow'}).addTo(zonesLayer);
      shape = L.circle(z.center, {radius:z.radius, color:color, weight:1.4, opacity:0.55, fillColor:color, fillOpacity:0.16});
    } else {
      L.polygon(z.points, {color:color, weight:0, fillColor:color, fillOpacity:0.05, className:'rg-zone-glow'}).addTo(zonesLayer);
      shape = L.polygon(z.points, {color:color, weight:1.4, opacity:0.55, fillColor:color, fillOpacity:0.14});
    }
    shape.addTo(zonesLayer);
    shape.bindTooltip(z.name, {className:'rg-tooltip', sticky:true});
  });

  /* road network glow */
  roadNetwork.forEach(function(r){
    var color = levelColor(r.level);
    L.polyline(r.path, {color:color, weight:9, opacity:0.28, className:'rg-road-glow'}).addTo(roadsLayer);
    var line = L.polyline(r.path, {color:color, weight:2.6, opacity:0.9});
    line.addTo(roadsLayer);
    line.bindTooltip(r.name, {className:'rg-tooltip', sticky:true});

    // moving traffic dash to represent live flow
    L.polyline(r.path, {color:'#ffffff', weight:1.4, opacity:0.75, dashArray:'1,14', className:'rg-traffic-dash'}).addTo(trafficLayer);
  });

  // animate dash offset for traffic flow feel
  var dashOffset = 0;
  setInterval(function(){
    dashOffset = (dashOffset + 1) % 15;
    document.querySelectorAll('.rg-traffic-dash').forEach(function(el){
      el.style.strokeDashoffset = -dashOffset;
    });
  }, 90);

  /* geo labels */
  var geoLabels = [
    {text:'VIT VELLORE', pos:[12.9716,79.1600], size:'12px', weight:600},
    {text:'VIT MAIN GATE', pos:[12.9700,79.1548]},
    {text:'HOSTEL ROAD', pos:[12.9656,79.1590]},
    {text:'KATPADI', pos:[12.9700,79.1462]},
    {text:'GANDHI NAGAR', pos:[12.9615,79.1512]},
    {text:'KATPADI RLY STATION', pos:[12.9709,79.1445]},
    {text:'VELLORE–CHENNAI ROAD', pos:[12.9612,79.1440]}
  ];
  geoLabels.forEach(function(l){
    L.marker(l.pos, {
      icon: L.divIcon({className:'', html:'<div class="rg-label" style="font-size:'+(l.size||'9.5px')+';font-weight:'+(l.weight||500)+'">'+l.text+'</div>', iconSize:[0,0]}),
      interactive:false
    }).addTo(labelLayer);
  });

  /* ---------------- MARKERS ---------------- */
  var markerRefs = {};
  var selectedId = null;

  function markerHtml(inc, isSelected){
    var c = COLORS[inc.severity];
    return '<div class="rg-marker'+(isSelected?' selected':'')+'">'+
      '<div class="ring" style="background:'+c+'"></div>'+
      '<div class="ring" style="background:'+c+'; animation-delay:0.6s"></div>'+
      '<div class="core" style="background:'+c+'; box-shadow:0 0 10px '+c+', 0 0 18px '+c+'"></div>'+
      '</div>';
  }

  function buildMarkers(){
    hazardsLayer.clearLayers();
    markerRefs = {};
    incidents.forEach(function(inc){
      var icon = L.divIcon({className:'', html: markerHtml(inc, inc.id===selectedId), iconSize:[13,13], iconAnchor:[6,6]});
      var m = L.marker([inc.lat, inc.lng], {icon:icon});
      m.bindTooltip(inc.id+' · '+inc.severity.toUpperCase(), {className:'rg-tooltip', direction:'top', offset:[0,-8]});
      m.on('click', function(){ selectIncident(inc.id); });
      m.addTo(hazardsLayer);
      markerRefs[inc.id] = m;
    });
  }

  function refreshMarkerStyles(){
    incidents.forEach(function(inc){
      var m = markerRefs[inc.id];
      if(!m) return;
      m.setIcon(L.divIcon({className:'', html: markerHtml(inc, inc.id===selectedId), iconSize:[13,13], iconAnchor:[6,6]}));
    });
  }

  /* ---------------- RIGHT PANEL ---------------- */
  var sevClass = { critical:'sev-critical', high:'sev-high', medium:'sev-medium', resolved:'sev-resolved' };

  function renderDetail(inc){
    var html = ''+
      '<div class="live-tag"><span class="live-dot"></span><span>LIVE INCIDENT</span></div>'+
      '<div class="incident-image">'+
        '<div class="badge">'+inc.location.toUpperCase()+'</div>'+
        '<div class="icon"><svg width="52" height="52" viewBox="0 0 24 24" fill="'+COLORS[inc.severity]+'">'+icons[inc.icon]+'</svg></div>'+
      '</div>'+
      '<div class="incident-head">'+
        '<div class="incident-id">'+inc.id+'</div>'+
        '<div class="incident-title">'+inc.title.toUpperCase()+'</div>'+
        '<div class="incident-sub">'+inc.location+'</div>'+
        '<div class="sev-row"><span class="sev-badge '+sevClass[inc.severity]+'">'+inc.severity.toUpperCase()+'</span><span class="status-text">'+inc.status+'</span></div>'+
      '</div>'+
      '<div style="padding:12px 14px 0 14px; font-size:12.5px; line-height:1.55; color:var(--text-dim)">'+(inc.desc || 'Loading details…')+'</div>'+
      '<div class="section-label">INCIDENT TIMELINE</div>'+
      '<div class="timeline">'+
        (inc.timeline || []).map(function(t){
          return '<div class="t-item '+(t.done?'done':(t.active?'active':''))+'"><div class="t-dot"></div><div class="t-body"><div class="t-title">'+t.t+'</div><div class="t-time">'+t.time+'</div></div></div>';
        }).join('')+
      '</div>'+
      '<div class="actions">'+
        '<div class="btn primary" id="btn-view-complaint">VIEW COMPLAINT</div>'+
        '<div class="btn" id="btn-view-map">VIEW ON MAP</div>'+
        '<div class="btn" id="btn-assign">ASSIGN RESPONSE TEAM</div>'+
        '<div class="btn" id="btn-status">UPDATE STATUS</div>'+
      '</div>'+
      '<div class="section-label">ALL INCIDENTS</div>'+
      '<div class="incident-list" id="incident-list"></div>';
    document.getElementById('detail-view').innerHTML = html;

    document.getElementById('btn-view-map').onclick = function(){ focusIncident(inc); };
    document.getElementById('btn-view-complaint').onclick = function(){ focusIncident(inc); };
    // These two had no handler at all before — wiring them to the same
    // real endpoints used on the Reports page (POST /assign, PATCH /status).
    document.getElementById('btn-assign').onclick = function(){ assignIncidentFlow(inc); };
    document.getElementById('btn-status').onclick = function(){ updateIncidentStatusFlow(inc); };

    renderList();
  }

  // Prompt-based flows mirroring the ones already used elsewhere in this
  // app (Reports detail modal, Management Kanban) — same backend calls,
  // just triggered from the map's incident panel.
  async function assignIncidentFlow(inc){
    if (!currentAccount || currentAccount.role !== 'admin') {
      showLiveToast('Only an admin can assign complaints.');
      return;
    }
    try {
      var depts = await apiFetch('/departments');
      var officers = await apiFetch('/officers');
      var picked = await rgPickDeptAndOfficer('Assign '+inc.id, depts, officers);
      if (!picked) { showLiveToast('Assignment cancelled.'); return; }
      var dept = picked.dept;
      var officer = picked.officer;
      await apiFetch('/complaints/'+inc.rawId+'/assign', {
        method: 'POST',
        body: JSON.stringify({ departmentId: dept.id, officerId: officer.id }),
      });
      showLiveToast(inc.id+' assigned to '+officer.name+'.');
      await loadIncidents(); // rebuilds `incidents` fresh, so old `inc` is stale
      if (incidents.some(function(i){ return i.id === inc.id; })) selectIncident(inc.id, true);
    } catch (err) {
      showLiveToast(err.message || 'Could not assign this complaint.');
    }
  }

  async function updateIncidentStatusFlow(inc){
    if (!currentAccount || (currentAccount.role !== 'admin' && currentAccount.role !== 'officer')) {
      showLiveToast('Only an officer or admin can update status.');
      return;
    }
    try {
      var statuses = await apiFetch('/statuses');
      var match = await rgPickStatus('New status for '+inc.id, statuses);
      if (!match) { showLiveToast('Status update cancelled.'); return; }
      var remarks = window.prompt('Add a note (optional):') || null;
      await apiFetch('/complaints/'+inc.rawId+'/status', {
        method: 'PATCH',
        body: JSON.stringify({ statusId: match.id, remarks: remarks }),
      });
      showLiveToast(inc.id+' updated to '+match.name+'.');
      await loadIncidents(); // rebuilds `incidents` fresh, so old `inc` is stale
      if (incidents.some(function(i){ return i.id === inc.id; })) selectIncident(inc.id, true);
    } catch (err) {
      showLiveToast(err.message || 'Could not update status.');
    }
  }

  function renderList(){
    var wrap = document.getElementById('incident-list');
    if(!wrap) return;
    var active = document.querySelector('.chip.active').dataset.filter;
    var list = incidents.filter(function(i){ return active==='all' || i.severity===active; });
    wrap.innerHTML = list.map(function(i){
      return '<div class="incident-row'+(i.id===selectedId?' selected':'')+'" data-id="'+i.id+'">'+
        '<div class="row-dot '+i.severity+'"></div>'+
        '<div class="row-text"><div class="rt1">'+i.title+' — '+i.location+'</div><div class="rt2">'+i.id+' · '+i.status+'</div></div>'+
        '</div>';
    }).join('');
    wrap.querySelectorAll('.incident-row').forEach(function(row){
      row.onclick = function(){ selectIncident(row.dataset.id, true); };
    });
  }

  function focusIncident(inc){
    map.flyTo([inc.lat, inc.lng], 16.5, {duration:1.1});
  }

  function selectIncident(id, skipFly){
    selectedId = id;
    var inc = incidents.filter(function(i){ return i.id===id; })[0];
    if(!inc) return;
    refreshMarkerStyles();
    renderDetail(inc); // show what's already known immediately
    if(!skipFly) focusIncident(inc);
    else map.panTo([inc.lat, inc.lng], {animate:true, duration:0.8});

    // ensureIncidentDetail() was defined but never actually called anywhere,
    // so descriptions/timelines never loaded — fetch them now, and only
    // re-render if the user hasn't already clicked onto a different incident.
    ensureIncidentDetail(inc).then(function(){
      if (selectedId === id) renderDetail(inc);
    });
  }

  /* ---------------- CONTROLS WIRING ---------------- */
  document.querySelectorAll('.layer-row').forEach(function(row){
    row.addEventListener('click', function(){
      row.classList.toggle('on');
      var on = row.classList.contains('on');
      var layer = row.dataset.layer;
      var map_ = {hazards:hazardsLayer, zones:zonesLayer, roads:roadsLayer, traffic:trafficLayer};
      if(map_[layer]){
        if(on) map.addLayer(map_[layer]); else map.removeLayer(map_[layer]);
      }
    });
  });

  document.querySelectorAll('.chip').forEach(function(chip){
    chip.addEventListener('click', function(){
      document.querySelectorAll('.chip').forEach(function(c){ c.classList.remove('active'); });
      chip.classList.add('active');
      renderList();
    });
  });

  document.getElementById('search-input').addEventListener('keydown', function(e){
    if(e.key !== 'Enter') return;
    var q = e.target.value.trim().toLowerCase();
    if(!q) return;
    var match = incidents.filter(function(i){
      return i.id.toLowerCase().indexOf(q)>-1 || i.location.toLowerCase().indexOf(q)>-1 || i.title.toLowerCase().indexOf(q)>-1;
    })[0];
    if(match) selectIncident(match.id);
  });

  /* ---------------- CLOCK ---------------- */
  function tick(){
    var d = new Date();
    var pad = function(n){ return n.toString().padStart(2,'0'); };
    document.getElementById('hud-time').textContent = pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());
  }
  tick();
  setInterval(tick, 1000);

  /* ---------------- INIT ---------------- */
  // This used to be buildMarkers() + selectIncident('RG-0127', true) — a
  // leftover call to a fake ID from the old hardcoded array. loadIncidents()
  // is what actually fetches real data; it was defined above but never
  // called, so the map has been loading zero incidents this whole time.
  loadIncidents();

}

function initManagementToggle() {
  const sbToggle = document.getElementById('sbMgmtToggle');
  const sbSub = document.getElementById('sbMgmtSub');
  const subOverview = document.getElementById('sbSubOverview');
  const subCenter = document.getElementById('sbSubCenter');
  const paneOverview = document.getElementById('mgmtPaneOverview');
  const paneCenter = document.getElementById('mgmtPaneCenter');
  if (!sbToggle || !subOverview || !subCenter) return;

  // Expand/collapse the submenu (it starts open).
  sbToggle.addEventListener('click', () => {
    sbToggle.classList.toggle('open');
    sbSub.classList.toggle('open');
  });

  function selectPane(which) {
    const toOverview = which === 'overview';
    subOverview.classList.toggle('active', toOverview);
    subCenter.classList.toggle('active', !toOverview);
    paneOverview.classList.toggle('active', toOverview);
    paneCenter.classList.toggle('active', !toOverview);
    showAppView('view-management');
    setSidebarActiveLink('management');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  subOverview.addEventListener('click', (e) => { e.preventDefault(); selectPane('overview'); });
  subCenter.addEventListener('click', (e) => { e.preventDefault(); selectPane('center'); });
}

/* ---------- My Reports — timeline + list + detail, all driven from
   one small dataset so the three panels never fall out of sync. ---------- */
function initMyReportsView() {
  const timelineEl = document.getElementById('myReportsTimeline');
  const listEl = document.getElementById('myReportsList');
  const detailEl = document.getElementById('myReportsDetail');
  if (!timelineEl || !listEl || !detailEl) return;

  const STEP_ORDER = ['Reported', 'Verified', 'Assigned', 'In Progress', 'Resolved'];
  const STEP_ICONS = {
    Reported: '<path d="M21 3L3 10.5l7 2.5 2.5 7L21 3z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
    Verified: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.6" fill="none"/>',
    Assigned: '<circle cx="12" cy="8" r="3.6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M4.5 20c.8-4 3.8-6.2 7.5-6.2s6.7 2.2 7.5 6.2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
    'In Progress': '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 7v5l3.5 2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
    Resolved: '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M8 12.3l2.8 2.8L16 9.5" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  const BADGE_CLASS = { New: 'badge--danger', 'In Progress': 'badge--warning', Assigned: 'badge--info', Resolved: 'badge--success' };
  const CI_ICON_CLASS = { danger: 'ci-icon--danger', warning: 'ci-icon--warning', info: 'ci-icon--info', success: 'ci-icon--success', muted: 'ci-icon--muted' };
  const ICONS = {
    pothole: '<path d="M12 3l9 16H3z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M12 10v4M12 17h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    streetlight: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3 11.2V16h6v-1.8A6 6 0 0012 3z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    water: '<path d="M12 3s6 7 6 11a6 6 0 11-12 0c0-4 6-11 6-11z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    tree: '<path d="M12 2l4 6h-2l3 5h-2l3 5H6l3-5H7l3-5H8z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/><path d="M12 22v-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    manhole: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="12" cy="12" r="3.5" stroke="currentColor" stroke-width="1.6" fill="none"/>'
  };

  const REPORTS_ICON_BY_CATEGORY = [
    { match: 'pothole', icon: 'pothole' },
    { match: 'street', icon: 'streetlight' },
    { match: 'water', icon: 'water' },
    { match: 'tree', icon: 'tree' },
    { match: 'sign', icon: 'manhole' },
  ];
  function iconForCategory(category) {
    const c = (category || '').toLowerCase();
    const found = REPORTS_ICON_BY_CATEGORY.find((e) => c.includes(e.match));
    return found ? found.icon : 'pothole';
  }
  function toneForStatus(status) {
    return { New: 'danger', Assigned: 'info', 'In Progress': 'warning', Resolved: 'success' }[status] || 'danger';
  }
  function priorityColor(priority) {
    return { Critical: 'coral', High: 'coral', Medium: 'amber', Low: 'teal' }[priority] || 'amber';
  }
  function formatWhen(dateReported) {
    const d = new Date(dateReported.replace(' ', 'T'));
    const now = new Date();
    const diffDays = Math.floor((now.setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (diffDays <= 0) return { when: 'Today', time };
    if (diffDays === 1) return { when: 'Yesterday', time };
    return { when: `${diffDays} days ago`, time };
  }

  let REPORTS = [];

  function mapComplaintToReport(c) {
    const { when, time } = formatWhen(c.dateReported);
    return {
      id: `#CMP-${c.id}`,
      title: c.category,
      loc: [c.area, c.street].filter(Boolean).join(', ') || 'Location on file',
      time, when,
      status: c.status,
      tone: toneForStatus(c.status),
      icon: iconForCategory(c.category),
      dept: c.departmentName || 'Not yet assigned',
      priority: c.priority,
      priorityColor: priorityColor(c.priority),
      desc: c.description || 'No description provided.',
    };
  }

  function stepStateFor(status, step) {
    const doneUpTo = { New: 0, Assigned: 2, 'In Progress': 3, Resolved: 4 }[status] ?? 0;
    const idx = STEP_ORDER.indexOf(step);
    if (idx < doneUpTo) return 'done';
    if (idx === doneUpTo) return status === 'Resolved' ? 'done' : 'current';
    return '';
  }

  function renderTimeline(selectedIdx) {
    timelineEl.innerHTML = REPORTS.map((r, i) => `
      <div class="timeline-item">
        <span class="timeline-dot" style="background:var(--${r.tone === 'danger' ? 'coral' : r.tone === 'warning' ? 'amber' : r.tone === 'info' ? 'blue' : 'teal'});box-shadow:0 0 0 3px var(--${r.tone === 'danger' ? 'coral' : r.tone === 'warning' ? 'amber' : r.tone === 'info' ? 'blue' : 'teal'}-soft);${i === selectedIdx ? 'transform:scale(1.3);' : ''}"></span>
        <div class="timeline-body">
          <span class="timeline-title">${r.title}</span>
          <span class="timeline-sub">${r.loc} · ${r.id}</span>
          <span class="timeline-time">${r.when}, ${r.time}</span>
        </div>
      </div>`).join('');
  }

  function renderList(selectedIdx) {
    if (!REPORTS.length) {
      listEl.innerHTML = `<div class="rd-empty"><svg viewBox="0 0 24 24"><path d="M9 12h6M9 16h6M9 8h6M5 4h14v16l-4-3H5z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/></svg><p>You haven't reported anything yet.</p></div>`;
      return;
    }
    listEl.innerHTML = REPORTS.map((r, i) => `
      <article class="complaint-item${i === selectedIdx ? ' selected' : ''}" data-idx="${i}">
        <div class="ci-icon ${CI_ICON_CLASS[r.tone]}"><svg viewBox="0 0 24 24">${ICONS[r.icon]}</svg></div>
        <div class="ci-body">
          <span class="ci-title">${r.title} <span class="ci-id">${r.id}</span></span>
          <span class="ci-loc">${r.loc} · submitted by you</span>
        </div>
        <div class="ci-meta">
          <span class="ci-time">${r.when === 'Today' ? r.time : r.when}</span>
          <span class="badge ${BADGE_CLASS[r.status]}">${r.status}</span>
        </div>
      </article>`).join('');
    listEl.querySelectorAll('.complaint-item').forEach((el) => {
      el.addEventListener('click', () => selectReport(parseInt(el.dataset.idx, 10)));
    });
  }

  function renderDetail(r) {
    if (!r) { detailEl.innerHTML = ''; return; }
    const tracker = STEP_ORDER.map((step) => {
      const state = stepStateFor(r.status, step);
      return `
        <div class="rd-step ${state}">
          <div class="rd-dot"><svg viewBox="0 0 24 24">${STEP_ICONS[step]}</svg></div>
          <span class="rd-step-label">${step}</span>
        </div>`;
    }).join('');

    detailEl.innerHTML = `
      <div class="rd-header">
        <div>
          <span class="rd-id">${r.id}</span>
          <div class="rd-title">${r.title}</div>
        </div>
        <span class="badge ${BADGE_CLASS[r.status]}">${r.status}</span>
      </div>
      <div class="rd-meta-row"><svg viewBox="0 0 24 24"><path d="M12 21c-4-4-7-7.8-7-11.5A7 7 0 0119 9.5C19 13.2 16 17 12 21Z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="12" cy="9.5" r="2.4" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>${r.loc}</div>
      <div class="rd-meta-row"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 7v5l3.5 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>${r.when}, ${r.time}</div>

      <div class="rd-tracker">${tracker}</div>

      <div class="rd-field"><div class="fl">Department</div><div class="fv">${r.dept}</div></div>
      <div class="rd-field"><div class="fl">Priority</div><div class="rd-priority"><span class="dot" style="background:var(--${r.priorityColor})"></span><span class="fv">${r.priority}</span></div></div>
      <div class="rd-field"><div class="fl">Description</div><div class="rd-desc">${r.desc}</div></div>
    `;
  }

  function selectReport(idx) {
    renderList(idx);
    renderTimeline(idx);
    renderDetail(REPORTS[idx]);
  }

  async function loadMyReports() {
    try {
      const data = await apiFetch('/complaints/my');
      REPORTS = data.map(mapComplaintToReport);
      selectReport(REPORTS.length ? 0 : -1);

      const counts = { total: REPORTS.length, progress: 0, resolved: 0, new: 0 };
      REPORTS.forEach((r) => {
        if (r.status === 'In Progress') counts.progress++;
        else if (r.status === 'Resolved') counts.resolved++;
        else if (r.status === 'New') counts.new++;
      });
      const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setText('mrStatTotal', counts.total);
      setText('mrStatProgress', counts.progress);
      setText('mrStatResolved', counts.resolved);
      setText('mrStatNew', counts.new);
    } catch (err) {
      listEl.innerHTML = `<div class="rd-empty"><p>Could not load your reports: ${err.message}</p></div>`;
    }
  }

  // Refresh every time the My Reports link is actually clicked, so a
  // report submitted moments ago on the Report Hazard page shows up
  // without a full page reload.
  document.querySelectorAll('a[href="#my-reports"]').forEach((link) => {
    link.addEventListener('click', loadMyReports);
  });
  loadMyReports();
}

/* ---------- Lightweight dynamic toast (separate from the existing
   fixed-message showToast(), so nothing already wired to it changes) ---------- */
function showLiveToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  const span = toast.querySelector('span');
  if (span) span.textContent = message;
  toast.classList.add('active');
  clearTimeout(showLiveToast._t);
  showLiveToast._t = setTimeout(() => toast.classList.remove('active'), 3200);
}

/* ---------- Dropdown picker dialog ----------
   Replaces the window.prompt() "type the name exactly" steps for
   department / officer / status. Options come from the same
   /departments, /officers and /statuses responses the flows already
   fetched; the dialog resolves with the original records (so callers
   still send the same IDs to the same endpoints), or null if cancelled.
   Reuses the existing .modal-overlay / .modal / .modal-form styles. */
function rgSelectDialog({ title, subtitle, submitLabel, fields }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '9000';
    const modal = document.createElement('div');
    modal.className = 'modal glass';

    const head = document.createElement('div');
    head.className = 'modal-head';
    const headText = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.textContent = title;
    const sub = document.createElement('p');
    sub.textContent = subtitle || '';
    headText.append(h3, sub);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'modal-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = '&times;';
    head.append(headText, closeBtn);

    const form = document.createElement('form');
    form.className = 'modal-form';
    const selects = {};
    const current = {}; // key -> [{ value, label, item }] currently shown

    const selectedItem = (key) => {
      const sel = selects[key];
      const opt = (current[key] || []).find((o) => o.value === sel.value);
      return opt ? opt.item : null;
    };
    const themeOption = (el) => {
         el.style.backgroundColor = 'var(--bg-rise)';
         el.style.color = 'var(--text-1)';
       };

    const fill = (f) => {
      const sel = selects[f.key];
      const opts = typeof f.options === 'function' ? f.options(selectedItem) : f.options;
      current[f.key] = opts;
      sel.innerHTML = '';
      const ph = document.createElement('option');
      ph.value = '';
      ph.textContent = typeof f.placeholder === 'function' ? f.placeholder(selectedItem, opts.length) : (f.placeholder || 'Select');
      themeOption(ph);
      sel.appendChild(ph);
      opts.forEach((o) => {
        const el = document.createElement('option');
        el.value = o.value;
        el.textContent = o.label;
        themeOption(el);
        sel.appendChild(el);
      });
      if (f.selected != null && opts.some((o) => o.value === f.selected)) sel.value = f.selected;
    };

    fields.forEach((f) => {
      const label = document.createElement('label');
      label.append(f.label);
      const sel = document.createElement('select');
      sel.required = true;
      sel.style.colorScheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      selects[f.key] = sel;
      label.append(sel);
      form.append(label);
    });
    fields.forEach(fill);
    // A change in one dropdown re-builds the *other* dropdowns whose options
    // depend on it (officer list follows the chosen department).
    fields.forEach((f) => {
      selects[f.key].addEventListener('change', () => {
        fields.forEach((g) => { if (g !== f && typeof g.options === 'function') fill({ ...g, selected: null }); });
      });
    });

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn-submit';
    const span = document.createElement('span');
    span.textContent = submitLabel || 'Confirm';
    submit.append(span);
    form.append(submit);

    modal.append(head, form);
    overlay.append(modal);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.classList.add('active'); selects[fields[0].key].focus(); });

    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.remove('active');
      setTimeout(() => overlay.remove(), 300);
      resolve(result);
    };
    const onKey = (e) => { if (e.key === 'Escape') finish(null); };
    document.addEventListener('keydown', onKey);
    closeBtn.addEventListener('click', () => finish(null));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const out = {};
      for (const f of fields) {
        const item = selectedItem(f.key);
        if (!item) return; // a dropdown is still unselected
        out[f.key] = item;
      }
      finish(out);
    });
  });
}

// Department dropdown, then an officer dropdown limited to that department
// (Officer.DepartmentID — the same rule the backend enforces on /assign).
// Resolves { dept, officer } or null.
function rgPickDeptAndOfficer(heading, depts, officers) {
  return rgSelectDialog({
    title: heading,
    subtitle: 'Choose a department, then an officer from that department.',
    submitLabel: 'Assign',
    fields: [
      { key: 'dept', label: 'Department', placeholder: 'Select department',
        options: depts.map((d) => ({ value: String(d.id), label: d.name, item: d })) },
      { key: 'officer', label: 'Officer',
        placeholder: (sel, n) => (!sel('dept') ? 'Select a department first' : (n ? 'Select officer' : 'No officers in this department')),
        options: (sel) => {
          const d = sel('dept');
          return d ? officers.filter((o) => o.departmentId === d.id).map((o) => ({ value: String(o.id), label: o.name, item: o })) : [];
        } },
    ],
  });
}

// Status dropdown fed by GET /statuses. `currentName` (optional) pre-selects
// the complaint's present status. Resolves the status record or null.
async function rgPickStatus(heading, statuses, currentName) {
  const cur = statuses.find((s) => s.name.toLowerCase() === (currentName || '').toLowerCase());
  const res = await rgSelectDialog({
    title: heading,
    subtitle: 'Choose the new status.',
    submitLabel: 'Update status',
    fields: [{ key: 'status', label: 'Status', placeholder: 'Select status',
      selected: cur ? String(cur.id) : null,
      options: statuses.map((x) => ({ value: String(x.id), label: x.name, item: x })) }],
  });
  return res ? res.status : null;
}

/* ---------- Shared view-switching helper (Dashboard / Report Hazard /
   My Reports / Settings each fully replace what's visible) ---------- */
function showAppView(viewId) {
  document.querySelectorAll('.app-view').forEach((v) => v.classList.remove('active'));
  const view = document.getElementById(viewId);
  if (view) {
    view.classList.add('active');
    // initScrollReveal()'s IntersectionObserver never fires for panels that
    // were display:none at observe-time (every view but the first one shown),
    // so they'd otherwise stay stuck at opacity:0 forever. Reveal them here
    // instead of waiting on an intersection event that may never come.
    view.querySelectorAll('.panel, .stat-card').forEach((el, i) => {
      el.classList.remove('fade-in-up');
      void el.offsetWidth; // restart the animation each time the view is opened
      el.style.animationDelay = (i % 4) * 0.06 + 's';
      el.classList.add('fade-in-up');
    });
    // Leaflet computes its tile layout from the container's size at init
    // time; if #view-map was hidden (display:none) back then, it needs a
    // nudge once it's actually visible or the map renders blank/cropped.
    if (viewId === 'view-map' && window.__rgMap) {
      setTimeout(() => window.__rgMap.invalidateSize(), 60);
    }
  }
}
function setSidebarActiveLink(hash) {
  document.querySelectorAll('.sb-link').forEach((link) => {
    link.classList.toggle('active', link.getAttribute('href') === `#${hash}`);
  });
}

/* ---------- Sidebar: mobile toggle + view switching + scroll-spy ---------- */
function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  const links = document.querySelectorAll('.sb-link');
  if (!sidebar || !links.length) return;

  // Anchors that live INSIDE the dashboard view (sub-sections of the
  // original single-page dashboard) vs. anchors that are their OWN
  // full view (Report Hazard / My Reports / Settings).
  const dashboardSubAnchors = new Set(['home', 'analytics']);

  links.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const id = link.getAttribute('href').slice(1); // strip '#'

      if (dashboardSubAnchors.has(id)) {
        showAppView('view-dashboard');
        // wait a tick so the view is visible before we measure/scroll to the sub-anchor
        requestAnimationFrame(() => {
          const target = document.getElementById(id);
          if (target) target.scrollIntoView({ behavior: id === 'home' ? 'auto' : 'smooth', block: 'start' });
        });
      } else {
        showAppView(`view-${id}`);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      setSidebarActiveLink(id);
      sidebar.classList.remove('open'); // close on mobile after navigating
    });
  });

  // Scroll-spy: only meaningful while the dashboard view is active,
  // since the other views have no internal scrolling to spy on.
  const dashboardSections = Array.from(dashboardSubAnchors)
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const observer = new IntersectionObserver(
    (entries) => {
      if (!document.getElementById('view-dashboard').classList.contains('active')) return;
      entries.forEach((entry) => {
        if (entry.isIntersecting) setSidebarActiveLink(entry.target.id);
      });
    },
    { rootMargin: '-40% 0px -50% 0px' }
  );
  dashboardSections.forEach((sec) => observer.observe(sec));
}

/* ---------- Sidebar quick actions ---------- */
function initSidebarQuickActions() {
  const emergencyBtn = document.getElementById('sbEmergencyBtn');
  const liveMonitorBtn = document.getElementById('sbLiveMonitorBtn');
  const helpBtn = document.getElementById('sbHelpBtn');

  if (emergencyBtn) {
    emergencyBtn.addEventListener('click', () => {
      showLiveToast('Emergency alert sent — campus security notified.');
    });
  }
  if (liveMonitorBtn) {
    liveMonitorBtn.addEventListener('click', () => {
      showAppView('view-dashboard');
      setSidebarActiveLink('map');
      requestAnimationFrame(() => {
        const map = document.getElementById('map');
        if (map) map.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      showLiveToast('Opening live hazard map…');
    });
  }
  if (helpBtn) {
    helpBtn.addEventListener('click', () => {
      showLiveToast('Support: help@roadguardian.vit.ac.in · +91-416-220-2020');
    });
  }
}

/* ---------- Floating "Report Hazard" button: switch view, don't just jump ---------- */
function initFabNavigation() {
  const fab = document.getElementById('fabReport');
  if (!fab) return;
  fab.addEventListener('click', (e) => {
    e.preventDefault();
    showAppView('view-report-hazard');
    setSidebarActiveLink('report-hazard');
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
}

/* ---------- Report Hazard section (merged from the standalone page) ---------- */
function initReportHazardForm() {
  const form = document.getElementById('rhForm');
  if (!form) return;

  let selectedType = 'Pothole';
  let selectedPriority = 'High';
  let detectedLat = null;
  let detectedLng = null;

  // Maps the frontend's fixed hazard-type buttons to whatever the
  // backend's ComplaintCategory table actually calls them — names
  // don't match 1:1 ("Street Light Fault" vs "Streetlight Fault"),
  // so this is looked up once the categories are fetched.
  const TYPE_TO_CATEGORY_HINT = {
    'Pothole': 'pothole',
    'Street Light Fault': 'streetlight',
    'Waterlogging': 'waterlog',
    'Fallen Tree': 'tree',
    'Other': 'signboard',
  };
  let categoryList = [];
  // NOTE: this used to fire once at page load, but that's before
  // login — /categories requires a session, so it silently 401'd and
  // categoryList never got filled. Load it lazily instead, the first
  // time the Report Hazard link is actually clicked (i.e. after login).
  async function ensureCategoriesLoaded() {
    if (categoryList.length) return;
    try {
      categoryList = await apiFetch('/categories');
    } catch (_) { /* handled at submit time via resolveCategoryId returning nothing */ }
  }
  document.querySelectorAll('a[href="#report-hazard"]').forEach((link) => {
    link.addEventListener('click', ensureCategoriesLoaded);
  });

  function resolveCategoryId(typeLabel) {
    const hint = TYPE_TO_CATEGORY_HINT[typeLabel] || '';
    const match = categoryList.find((c) => c.name.toLowerCase().includes(hint));
    return match ? match.id : (categoryList[0] && categoryList[0].id);
  }

  document.querySelectorAll('.rh-type-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.rh-type-card.active').forEach((el) => el.classList.remove('active'));
      card.classList.add('active');
      selectedType = card.dataset.type;
    });
  });

  document.querySelectorAll('.rh-priority-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.rh-priority-pill.active').forEach((el) => el.classList.remove('active'));
      pill.classList.add('active');
      selectedPriority = pill.dataset.priority;
    });
  });

  const descriptionEl = document.getElementById('rhDescription');
  const charCountEl = document.getElementById('rhCharCount');
  if (descriptionEl && charCountEl) {
    descriptionEl.addEventListener('input', () => {
      const len = descriptionEl.value.length;
      charCountEl.textContent = `${len} / 500`;
      charCountEl.classList.toggle('warn', len >= 400 && len < 500);
      charCountEl.classList.toggle('limit', len >= 500);
    });
  }

  const imageInput = document.getElementById('rhImage');
  const imageNameEl = document.getElementById('rhImageName');
  if (imageInput && imageNameEl) {
    imageInput.addEventListener('change', () => {
      imageNameEl.textContent = imageInput.files[0] ? `Selected: ${imageInput.files[0].name}` : '';
    });
  }

  const coordsText = document.getElementById('rhCoords');
  const locateBtn = document.getElementById('rhLocateBtn');
  if (locateBtn && coordsText) {
    locateBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showLiveToast('Geolocation is not supported by this browser.');
        return;
      }
      coordsText.textContent = 'Detecting your location…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          detectedLat = pos.coords.latitude;
          detectedLng = pos.coords.longitude;
          coordsText.textContent = `${detectedLat.toFixed(4)}° N, ${detectedLng.toFixed(4)}° E`;
          showLiveToast('Location detected successfully.');
        },
        () => {
          coordsText.textContent = 'Click to detect your location';
          showLiveToast('Could not get your location — check browser permissions.');
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }

  const clearBtn = document.getElementById('rhClearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      form.reset();
      detectedLat = null;
      detectedLng = null;
      if (coordsText) coordsText.textContent = 'Click to detect your location';
      if (charCountEl) { charCountEl.textContent = '0 / 500'; charCountEl.classList.remove('warn', 'limit'); }
      if (imageNameEl) imageNameEl.textContent = '';
      document.querySelectorAll('.rh-type-card.active').forEach((el) => el.classList.remove('active'));
      document.querySelector('.rh-type-card[data-type="Pothole"]').classList.add('active');
      selectedType = 'Pothole';
      document.querySelectorAll('.rh-priority-pill.active').forEach((el) => el.classList.remove('active'));
      document.querySelector('.rh-priority-pill[data-priority="High"]').classList.add('active');
      selectedPriority = 'High';
      showLiveToast('Form cleared.');
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await ensureCategoriesLoaded(); // safety net in case the nav-click loader hasn't resolved yet
    const description = descriptionEl ? descriptionEl.value.trim() : '';
    const searchLocation = document.getElementById('rhSearchLocation');
    const locationText = searchLocation ? searchLocation.value.trim() : '';
    const hasLocation = (detectedLat !== null) || locationText;

    if (!hasLocation) {
      showLiveToast('Please detect your location or enter one to search.');
      return;
    }
    if (!description) {
      showLiveToast('Please describe the hazard before submitting.');
      return;
    }

    const categoryId = resolveCategoryId(selectedType);
    if (!categoryId) {
      showLiveToast('Could not reach the server to load hazard categories. Try again.');
      return;
    }

    const submitBtn = form.querySelector('.btn-submit');
    submitBtn.disabled = true;

    const fd = new FormData();
    fd.append('categoryId', categoryId);
    fd.append('priority', selectedPriority);
    fd.append('description', description);
    fd.append('area', locationText || 'Detected via GPS');
    if (detectedLat !== null) fd.append('latitude', detectedLat);
    if (detectedLng !== null) fd.append('longitude', detectedLng);
    if (imageInput && imageInput.files[0]) fd.append('image', imageInput.files[0]);

    try {
      await apiFetch('/complaints', { method: 'POST', body: fd });
      showLiveToast(`${selectedType} reported — priority: ${selectedPriority}. Submitted for review.`);
      form.reset();
      detectedLat = null;
      detectedLng = null;
      if (coordsText) coordsText.textContent = 'Click to detect your location';
      if (charCountEl) { charCountEl.textContent = '0 / 500'; charCountEl.classList.remove('warn', 'limit'); }
      if (imageNameEl) imageNameEl.textContent = '';
    } catch (err) {
      showLiveToast(err.message || 'Could not submit your report. Please try again.');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

/* ---------- Settings section ---------- */
function initSettingsSection() {
  document.querySelectorAll('[data-settings-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.settingsAction;
      if (action === 'theme') {
        document.getElementById('themeToggle')?.click();
      } else if (action === 'logout') {
        apiFetch('/auth/logout', { method: 'POST' })
          .catch(() => { /* even if this fails, still return to login below */ })
          .finally(() => window.location.reload());
      }
    });
  });
  document.querySelectorAll('.rh-switch input').forEach((toggle) => {
    toggle.addEventListener('change', () => {
      showLiveToast(toggle.checked ? 'Preference enabled.' : 'Preference disabled.');
    });
  });
}

/* ---------- Click ripple on the Report Hazard FAB + modal Submit button ---------- */
function initRipples() {
  document.querySelectorAll('.fab, .btn-submit').forEach((el) => {
    el.addEventListener('click', (e) => {
      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.2;
      const ripple = document.createElement('span');
      ripple.className = 'ui-ripple';
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      el.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove());
    });
  });
}

/* ---------- Day / night drive-mode toggle ---------- */
const WEATHER_COPY = {
  dark: { value: '26°C <small>Light Rain</small>', sub: '78% humidity' },
  light: { value: '24°C <small>Sunny</small>', sub: '52% humidity' }
};

function applyThemeCopy(theme) {
  const valueEl = document.getElementById('weatherValue');
  const subEl = document.getElementById('weatherSub');
  const copy = WEATHER_COPY[theme] || WEATHER_COPY.dark;
  if (valueEl) valueEl.innerHTML = copy.value;
  if (subEl) subEl.textContent = copy.sub;
}

function initThemeToggle() {
  const toggle = document.getElementById('themeToggle');
  const root = document.documentElement;
  if (!toggle) return;

  // theme was already set pre-paint by the inline script in <head>
  applyThemeCopy(root.getAttribute('data-theme') || 'dark');

  toggle.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('rg-theme', next); } catch (e) { /* storage unavailable */ }
    applyThemeCopy(next);
  });
}

/* ---------- Nav underline that tracks the active link ---------- */
function initNavUnderline() {
  const links = document.querySelectorAll('.nav-link');
  const underline = document.getElementById('navUnderline');
  if (!links.length || !underline) return;

  function moveUnderline(link) {
    const navRect = link.parentElement.getBoundingClientRect();
    const rect = link.getBoundingClientRect();
    underline.style.width = rect.width - 20 + 'px';
    underline.style.left = rect.left - navRect.left + 10 + 'px';
  }

  const active = document.querySelector('.nav-link.active') || links[0];
  requestAnimationFrame(() => moveUnderline(active));

  links.forEach(link => {
    link.addEventListener('click', () => {
      links.forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      moveUnderline(link);
      showAppView('view-dashboard');
      setSidebarActiveLink(link.getAttribute('href').slice(1));
    });
    link.addEventListener('mouseenter', () => moveUnderline(link));
    link.addEventListener('mouseleave', () => {
      const current = document.querySelector('.nav-link.active');
      if (current) moveUnderline(current);
    });
  });

  window.addEventListener('resize', () => {
    const current = document.querySelector('.nav-link.active');
    if (current) moveUnderline(current);
  });
}

/* ---------- Live clock + date in the hero floating card ---------- */
function initLiveClock() {
  const clockEl = document.getElementById('liveClock');
  const dateEl = document.getElementById('liveDate');
  if (!clockEl || !dateEl) return;

  function tick() {
    const now = new Date();
    let hours = now.getHours();
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    clockEl.textContent = `${hours}:${minutes} ${ampm}`;

    const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    dateEl.textContent = `${dayNames[now.getDay()]}, ${now.getDate()} ${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  }

  tick();
  setInterval(tick, 1000 * 30);
}

/* ---------- Animated number counters (stats + donut total) ---------- */
/* ============================================================
   HOME DASHBOARD — was entirely hardcoded markup (stat cards,
   Recent Complaints, donut). This replaces those numbers with
   real aggregate queries from /dashboard/* and /complaints.
   ============================================================ */
function setStatValue(id, value, suffix, decimals) {
  const el = document.getElementById(id);
  if (!el) return;
  const num = Number(value) || 0;
  el.textContent = (decimals ? num.toFixed(decimals) : Math.round(num)) + (suffix || '');
}

function homeStatusTone(status) {
  return { New: 'danger', Assigned: 'info', 'In Progress': 'warning', Resolved: 'success' }[status] || 'muted';
}

function renderHomeComplaintList(complaints) {
  const wrap = document.getElementById('homeComplaintList');
  if (!wrap) return;
  if (!complaints || !complaints.length) {
    wrap.innerHTML = '<p style="padding:16px 4px;color:var(--text-dim,#888)">No complaints reported yet.</p>';
    return;
  }
  wrap.innerHTML = complaints.map((c) => {
    const tone = homeStatusTone(c.status);
    const d = new Date((c.dateReported || '').replace(' ', 'T'));
    const time = isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const loc = [c.area, c.street].filter(Boolean).join(', ') || 'Location on file';
    const initial = (c.category || '?').charAt(0).toUpperCase();
    return `
      <article class="complaint-item">
        <div class="ci-icon ci-icon--${tone}" style="display:flex;align-items:center;justify-content:center;font-weight:700;">${initial}</div>
        <div class="ci-body">
          <span class="ci-title">${c.category || 'Complaint'} <span class="ci-id">#CMP-${c.id}</span></span>
          <span class="ci-loc">${loc} · reported by ${c.reporterName || 'Citizen'}</span>
        </div>
        <div class="ci-meta">
          <span class="ci-time">${time}</span>
          <span class="badge badge--${tone}">${c.status}</span>
        </div>
      </article>
    `;
  }).join('');
}

function renderHomeDonut(categories, total) {
  const segs = document.querySelectorAll('.donut-seg');
  const legendItems = document.querySelectorAll('#homeLegend li');
  const totalEl = document.querySelector('.donut-total');
  if (totalEl) totalEl.textContent = total || 0;
  if (!segs.length) return;

  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const sorted = [...(categories || [])].sort((a, b) => b.count - a.count);
  const top = sorted.slice(0, 4);
  const otherCount = sorted.slice(4).reduce((s, c) => s + c.count, 0);
  const slices = otherCount > 0 ? [...top, { category: 'Others', count: otherCount }] : top;

  let offset = 0;
  segs.forEach((seg, i) => {
    const slice = slices[i];
    if (!slice || !total) {
      seg.style.strokeDasharray = `0 ${circumference}`;
      seg.setAttribute('data-pct', '0');
      return;
    }
    const pct = (slice.count / total) * 100;
    const length = (pct / 100) * circumference;
    seg.setAttribute('data-pct', pct.toFixed(1));
    seg.style.strokeDasharray = `${length} ${circumference - length}`;
    seg.style.strokeDashoffset = `${-offset}`;
    offset += length;
  });

  legendItems.forEach((li, i) => {
    const slice = slices[i];
    if (!slice) { li.style.display = 'none'; return; }
    li.style.display = '';
    const labelEl = li.querySelector('.legend-label');
    const pctEl = li.querySelector('.legend-pct');
    if (labelEl) labelEl.textContent = slice.category;
    if (pctEl) pctEl.textContent = (total ? Math.round((slice.count / total) * 100) : 0) + '%';
  });
}

async function loadHomeDashboard() {
  try {
    const [summary, categories, response, recent] = await Promise.all([
      apiFetch('/dashboard/summary'),
      apiFetch('/dashboard/categories'),
      apiFetch('/dashboard/response-times'),
      apiFetch('/complaints?limit=5&page=1'),
    ]);

    // "Road Health Index" isn't a stored column — there's no such field
    // in the schema — so this is a derived score: 100% minus the share
    // of all complaints that are still unresolved. Tell me if you'd
    // rather define it a different way (e.g. weighted by priority).
    const roadHealth = summary.totalComplaints > 0
      ? Math.max(0, Math.round(100 - (summary.activeComplaints / summary.totalComplaints) * 100))
      : 100;

    setStatValue('statRoadHealth', roadHealth, '%', 0);
    setStatValue('statActiveHazards', summary.activeComplaints, '', 0);
    setStatValue('statRepairsToday', summary.resolvedToday, '', 0);
    setStatValue('statAvgResponse', response.avgHoursToAssign || 0, ' hrs', 1);

    renderHomeComplaintList(recent.data);
    renderHomeDonut(categories, summary.totalComplaints);
  } catch (err) {
    // Citizen accounts can't call /dashboard/* or /complaints (staff-only) —
    // this quietly leaves the demo numbers in place for them rather than
    // erroring, since Home is visible to every role.
    console.warn('[dashboard] using placeholder numbers:', err.message);
  }
}

function renderHomeDeptPerf(depts) {
  const rows = document.querySelectorAll('#homeDeptPerf .dept-row');
  rows.forEach((row) => {
    const dept = depts.find((d) => d.name === row.dataset.dept);
    const fill = row.querySelector('.progress-fill');
    const pctEl = row.querySelector('.dept-pct');
    if (!dept) { if (pctEl) pctEl.textContent = '—'; return; }
    if (fill) { fill.style.width = dept.resolutionRate + '%'; fill.setAttribute('data-pct', dept.resolutionRate); }
    if (pctEl) pctEl.textContent = dept.resolutionRate + '%';
  });
}

function renderHomeOfficerPerf(officers) {
  const wrap = document.getElementById('homeOfficerList');
  if (!wrap) return;
  const top = [...officers].sort((a, b) => b.resolvedCount - a.resolvedCount).slice(0, 4);
  if (!top.length) { wrap.innerHTML = '<p style="padding:16px 4px;color:var(--text-dim,#888)">No officers on file yet.</p>'; return; }
  const TONES = ['#2DD9C6', '#FFB020', '#4C8DFF', '#8FDD4B'];
  wrap.innerHTML = top.map((o, i) => {
    const initials = o.name.split(' ').map((p) => p[0]).join('').toUpperCase().slice(0, 2);
    const rating = o.rating != null ? Number(o.rating).toFixed(1) : '—';
    return `
      <div class="officer-row">
        <div class="officer-avatar" style="--tone:${TONES[i % TONES.length]}">${initials}</div>
        <div class="officer-info">
          <span class="officer-name">${o.name}</span>
          <span class="officer-dept">${o.departmentName || 'Unassigned'}</span>
        </div>
        <div class="officer-stat">
          <span class="officer-num">${o.resolvedCount}</span>
          <span class="officer-unit">resolved</span>
        </div>
        <div class="officer-rating" title="${rating} / 5 rating">
          <svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.7-4.9 4.5 1.4 6.5L12 16.9 6 20.2l1.4-6.5L2.5 9.2l6.6-.7L12 2.5z" fill="currentColor"/></svg>
          ${rating}
        </div>
      </div>`;
  }).join('');
}

function renderHomeRepairHistory(repairs) {
  const wrap = document.getElementById('homeRepairHistory');
  if (!wrap) return;
  if (!repairs.length) { wrap.innerHTML = '<p style="padding:16px 4px;color:var(--text-dim,#888)">No repairs logged yet.</p>'; return; }
  wrap.innerHTML = repairs.map((r) => {
    const d = new Date((r.date || '').replace(' ', 'T'));
    const now = new Date();
    const isToday = !isNaN(d) && d.toDateString() === now.toDateString();
    const dayLabel = isNaN(d) ? '' : (isToday ? 'Today' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }));
    const time = isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const loc = [r.area, r.street].filter(Boolean).join(', ') || 'Location on file';
    return `
      <div class="timeline-item">
        <span class="timeline-dot"></span>
        <div class="timeline-body">
          <span class="timeline-title">${r.category} — ${r.status}</span>
          <span class="timeline-sub">${loc} · Officer ${r.officerName}${r.remarks ? ' — ' + r.remarks : ''}</span>
          <span class="timeline-time">${dayLabel}, ${time}</span>
        </div>
      </div>`;
  }).join('');
}

async function loadHomeDeptAndOfficerPerf() {
  try {
    const [depts, officers, repairs] = await Promise.all([
      apiFetch('/departments'),
      apiFetch('/officers'),
      apiFetch('/complaints/repairs/recent'),
    ]);
    renderHomeDeptPerf(depts);
    renderHomeOfficerPerf(officers);
    renderHomeRepairHistory(repairs);
  } catch (err) {
    // Citizen accounts can't call these staff-only endpoints — leaves the
    // "—" placeholders in place rather than erroring, since Home is
    // visible to every role.
    console.warn('[dashboard] could not load department/officer performance:', err.message);
  }
}

function initCounters() {
  const counters = document.querySelectorAll('[data-count]');
  if (!counters.length) return;

  const animate = (el) => {
    const target = parseFloat(el.getAttribute('data-count'));
    const decimals = parseInt(el.getAttribute('data-decimal') || '0', 10);
    const suffix = el.getAttribute('data-suffix') || '';
    const duration = 1400;
    const start = performance.now();

    function step(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      const value = target * eased;
      el.textContent = decimals ? value.toFixed(decimals) + suffix : Math.round(value) + suffix;
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animate(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.4 });

  counters.forEach(el => observer.observe(el));
}

/* ---------- Donut chart: convert data-pct segments into stroke-dasharray ---------- */
function initDonutChart() {
  const segments = document.querySelectorAll('.donut-seg');
  if (!segments.length) return;

  const radius = 86;
  const circumference = 2 * Math.PI * radius; // ~540.35

  let offsetAccumulated = 0;
  const draw = () => {
    offsetAccumulated = 0;
    segments.forEach(seg => {
      const pct = parseFloat(seg.getAttribute('data-pct')) || 0;
      const length = (pct / 100) * circumference;
      seg.style.strokeDasharray = `${length} ${circumference - length}`;
      seg.style.strokeDashoffset = `${-offsetAccumulated}`;
      offsetAccumulated += length;
    });
  };

  const donut = document.querySelector('.donut');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        // start from zero then draw, so the CSS transition animates the fill
        segments.forEach(seg => { seg.style.strokeDasharray = `0 ${circumference}`; });
        requestAnimationFrame(() => requestAnimationFrame(draw));
        observer.disconnect();
      }
    });
  }, { threshold: 0.3 });

  if (donut) observer.observe(donut);
}

/* ---------- Instrument cluster gauges (speedometer-style dials) ---------- */
const SVG_NS = 'http://www.w3.org/2000/svg';
const GAUGE_START = 220;   // angle where the dial opens (deg, 0 = top, clockwise)
const GAUGE_SWEEP = 280;   // total sweep of the dial

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = (angleDeg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function buildGauge(svg) {
  const cx = 110, cy = 110;
  const trackR = 92, zoneR = 78, tickOuter = 96, tickInner = 86, needleLen = 66;
  const value = parseFloat(svg.getAttribute('data-value')) || 0;
  const max = parseFloat(svg.getAttribute('data-max')) || 100;
  let zones = [];
  try { zones = JSON.parse(svg.getAttribute('data-zones') || '[]'); } catch (e) { zones = []; }

  // background track
  svg.appendChild(svgEl('path', {
    class: 'gauge-track', d: describeArc(cx, cy, trackR, GAUGE_START, GAUGE_START + GAUGE_SWEEP), 'stroke-width': 10
  }));

  // colored zone bands
  zones.forEach(z => {
    const a1 = GAUGE_START + (z.from / max) * GAUGE_SWEEP;
    const a2 = GAUGE_START + (z.to / max) * GAUGE_SWEEP;
    svg.appendChild(svgEl('path', {
      class: 'gauge-zone', d: describeArc(cx, cy, zoneR, a1, a2), stroke: z.color, 'stroke-width': 7
    }));
  });

  // tick marks
  const tickCount = 8;
  for (let i = 0; i <= tickCount; i++) {
    const angle = GAUGE_START + (i / tickCount) * GAUGE_SWEEP;
    const p1 = polarToCartesian(cx, cy, tickInner, angle);
    const p2 = polarToCartesian(cx, cy, tickOuter, angle);
    svg.appendChild(svgEl('line', {
      class: i % 2 === 0 ? 'gauge-tick gauge-tick--major' : 'gauge-tick',
      x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y
    }));
  }

  // needle (points up/0deg by default, rotated via transform)
  const tip = polarToCartesian(cx, cy, needleLen, 0);
  const left = polarToCartesian(cx, cy, 5, -90);
  const right = polarToCartesian(cx, cy, 5, 90);
  const needleGroup = svgEl('g', { class: 'gauge-needle' });
  needleGroup.style.transformOrigin = `${cx}px ${cy}px`;

  // determine needle color from the zone the current value sits in
  let needleColor = '#f4f6fb';
  const zoneMatch = zones.find(z => value >= z.from && value <= z.to);
  if (zoneMatch) needleColor = zoneMatch.color;
  needleGroup.style.setProperty('--needle-color', needleColor);

  const needlePoly = svgEl('polygon', { points: `${left.x},${left.y} ${tip.x},${tip.y} ${right.x},${right.y}` });
  needleGroup.appendChild(needlePoly);
  svg.appendChild(needleGroup);
  svg.appendChild(svgEl('circle', { class: 'gauge-hub', cx, cy, r: 9 }));

  // ignition-style sweep: rest -> max -> settle at actual value
  const targetAngle = GAUGE_START + (Math.min(value, max) / max) * GAUGE_SWEEP;
  needleGroup.style.transition = 'none';
  needleGroup.style.transform = `rotate(${GAUGE_START}deg)`;
  requestAnimationFrame(() => {
    needleGroup.style.transition = 'transform .9s cubic-bezier(.3,.9,.4,1)';
    needleGroup.style.transform = `rotate(${GAUGE_START + GAUGE_SWEEP}deg)`;
    setTimeout(() => {
      needleGroup.style.transition = 'transform 1.1s cubic-bezier(.22,1.4,.36,1)';
      needleGroup.style.transform = `rotate(${targetAngle}deg)`;
    }, 650);
  });
}

function initGauges() {
  const gauges = document.querySelectorAll('.gauge-svg');
  if (!gauges.length) return;
  gauges.forEach(buildGauge);
}

/* ---------- Department performance progress bars ---------- */
function initProgressBars() {
  const bars = document.querySelectorAll('.progress-fill');
  if (!bars.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const bar = entry.target;
        const pct = bar.getAttribute('data-pct') || '0';
        requestAnimationFrame(() => { bar.style.width = pct + '%'; });
        observer.unobserve(bar);
      }
    });
  }, { threshold: 0.3 });

  bars.forEach(bar => observer.observe(bar));
}

/* ---------- Fade-in-up reveal for cards as they enter the viewport ---------- */
function initScrollReveal() {
  const targets = document.querySelectorAll('.panel, .stat-card');
  if (!targets.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        entry.target.style.animationDelay = (i % 4) * 0.06 + 's';
        entry.target.classList.add('fade-in-up');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });

  targets.forEach(t => observer.observe(t));
}

/* ---------- Report Hazard modal ---------- */
function initModal() {
  const fab = document.getElementById('fabReport');
  const overlay = document.getElementById('modalOverlay');
  const closeBtn = document.getElementById('modalClose');
  const form = document.getElementById('reportForm');
  if (!fab || !overlay) return;

  const open = () => overlay.classList.add('active');
  const close = () => overlay.classList.remove('active');

  // fab is now a direct link to report-hazard.html — no longer opens this modal
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    close();
    form.reset();
    showToast();
  });
}

/* ---------- Toast confirmation after report submission ---------- */
function showToast() {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.classList.add('active');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('active'), 3200);
}

/* ---------- Campus map pin tooltips via title attribute already handled by browser;
   add a subtle click-to-highlight interaction ---------- */
function initMapPins() {
  const pins = document.querySelectorAll('.map-pin');
  pins.forEach(pin => {
    pin.addEventListener('click', () => {
      pins.forEach(p => p.style.zIndex = 1);
      pin.style.zIndex = 10;
    });
  });
}

// ============================================================
// AR HUD HERO — Road Guardian AR windshield (self-contained IIFE,
// scoped to the #boot / #cabin elements inside .arhud-root)
// ============================================================

(function(){
  "use strict";

  /* ---------- boot sequence ---------- */
  var bootLinesData = [
    'VISION SYSTEM','V2X NETWORK','ROAD INTELLIGENCE','DRIVER SAFETY'
  ];
  var bootStatus = ['ONLINE','CONNECTED','ACTIVE','READY'];
  var bootLinesEl = document.getElementById('bootLines');
  bootLinesData.forEach(function(label, i){
    var row = document.createElement('div');
    row.className = 'boot-line';
    row.innerHTML = '<span class="dots">' + label + '</span><span class="stat">' + bootStatus[i] + '</span>';
    bootLinesEl.appendChild(row);
  });
  var bootRows = bootLinesEl.querySelectorAll('.boot-line');
  bootRows.forEach(function(row, i){ setTimeout(function(){ row.classList.add('on'); }, 260 + i * 300); });
  setGaugeArc(0);
  setTimeout(function(){ setGaugeArc(240); }, 80);
  setTimeout(function(){ setGaugeArc(0); }, 950);
  setTimeout(function(){
    document.getElementById('boot').classList.add('hide');
    document.getElementById('cabin').classList.add('ready');
    startLiveSystems();
  }, 1700);

  /* ---------- clock / telemetry ---------- */
  var clockEl = document.getElementById('hudClock');
  var teleTimeEl = document.getElementById('teleTime');
  function tick(){
    var now = new Date();
    var hh = now.getHours().toString().padStart(2,'0'), mm = now.getMinutes().toString().padStart(2,'0'), ss = now.getSeconds().toString().padStart(2,'0');
    clockEl.textContent = hh + ':' + mm;
    teleTimeEl.textContent = hh + ':' + mm + ':' + ss;
  }
  tick(); setInterval(tick, 1000);

  /* ---------- speed / battery / sync drift ---------- */
  var speedEl = document.getElementById('speedVal');
  var battEl = document.getElementById('hudBatt');
  var syncEl = document.getElementById('teleSync');
  var clusterSpeedEl = document.getElementById('clusterSpeed');
  var clusterGaugeFill = document.getElementById('clusterGaugeFill');
  var clusterGaugeNeedle = document.getElementById('clusterGaugeNeedle');
  var clusterBattEl = document.getElementById('clusterBatt');
  var clusterRangeEl = document.getElementById('clusterRange');
  var GAUGE_C = 2 * Math.PI * 50; // ~314.16, matches the SVG circle r=50
  var GAUGE_MAX_SPEED = 240;
  var speed = 86, batt = 78;
  function setGaugeArc(spd){
    var frac = Math.max(0, Math.min(1, spd / GAUGE_MAX_SPEED));
    var visible = GAUGE_C * 0.75; // 270deg sweep
    var len = frac * visible;
    if (clusterGaugeFill) clusterGaugeFill.style.strokeDasharray = len.toFixed(1) + ' ' + (GAUGE_C - len).toFixed(1);
    if (clusterGaugeNeedle){
      var angleRad = (frac * 270) * Math.PI / 180; // same unrotated frame as the track/fill circles
      var nx = 60 + 50 * Math.cos(angleRad);
      var ny = 60 + 50 * Math.sin(angleRad);
      clusterGaugeNeedle.setAttribute('cx', nx.toFixed(1));
      clusterGaugeNeedle.setAttribute('cy', ny.toFixed(1));
    }
  }
  function driftLive(){
    speed += (Math.random() - 0.5) * 5;
    speed = Math.max(52, Math.min(112, speed));
    var speedStr = Math.round(speed).toString().padStart(3,'0');
    speedEl.textContent = speedStr;
    if (clusterSpeedEl) clusterSpeedEl.textContent = speedStr;
    setGaugeArc(speed);
    if (Math.random() < 0.12 && batt > 20){
      batt -= 1; battEl.textContent = batt + '%';
      if (clusterBattEl) clusterBattEl.textContent = batt + '%';
      if (clusterRangeEl) clusterRangeEl.textContent = Math.round(batt * 5.28) + ' km';
    }
    syncEl.textContent = (97 + Math.round(Math.random()*3)) + '%';
  }

  /* ---------- streetlights receding into the distance ---------- */
  var streetlightsHost = document.getElementById('streetlights');
  var slSides = [12, 20, 30, 70, 80, 88];
  slSides.forEach(function(leftPct, i){
    var s = document.createElement('div');
    s.className = 'streetlight';
    var size = 10 + (i % 2) * 3;
    s.style.left = leftPct + '%';
    s.style.width = size + 'px'; s.style.height = size + 'px';
    s.style.animationDelay = (i * 0.55) + 's';
    streetlightsHost.appendChild(s);
  });

  /* ---------- depth rings (forward motion cue) ---------- */
  var ringsHost = document.getElementById('depthRings');
  for (var r = 0; r < 5; r++){
    var ring = document.createElement('div');
    ring.className = 'depth-ring';
    ring.style.animationDelay = (r * 0.48) + 's';
    ringsHost.appendChild(ring);
  }

  /* ==========================================================
     AR HAZARD SYSTEM — physically anchored, depth-scaled, approaching
     ========================================================== */
  var hazards = [
    { id:'h1', name:'Pothole',           loc:'Near Main Gate',   severity:'critical', distance:210, lateral:-0.25, far:210, confidence:96 },
    { id:'h2', name:'Streetlight fault', loc:'SJT Road',         severity:'caution',  distance:340, lateral:-0.7,  far:340, confidence:88 },
    { id:'h3', name:'Water logging',     loc:'Golf Course Road', severity:'caution',  distance:410, lateral:0.6,   far:410, confidence:91 },
    { id:'h4', name:'Fallen debris',     loc:'Hostel Zone',      severity:'critical', distance:150, lateral:0.35,  far:150, confidence:94 },
    { id:'h5', name:'Repair crew — clear',loc:'Sports Complex Rd',severity:'safe',    distance:480, lateral:0.05,  far:480, confidence:99 }
  ];

  var arLayer = document.getElementById('arLayer');
  var roadGlow = document.getElementById('roadGlow');
  var cabinEl = document.getElementById('cabin');
  var mapNote = document.getElementById('mapNote');
  var alertRoute = document.getElementById('alertRoute');

  function severityLabel(s){ return s === 'critical' ? 'High severity' : s === 'caution' ? 'Moderate severity' : 'Cleared'; }
  function lerp(a,b,t){ return a + (b - a) * t; }
  function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }

  /* project a hazard's distance/lateral position into windshield screen space */
  var MAX_DIST = 500;
  function project(hz){
    var t = clamp(hz.distance / MAX_DIST, 0, 1); // 0 = at the car, 1 = far horizon
    var halfWidth = lerp(0.40, 0.06, t);           // road narrows toward the vanishing point
    var top = lerp(83, 29, t);                     // near = low on screen, far = near horizon
    var left = 50 + hz.lateral * halfWidth * 100;
    var scale = lerp(1.5, 0.32, t);
    var opacity = lerp(1, 0.4, t);
    return { top:top, left:left, scale:scale, opacity:opacity, t:t };
  }

  var markerEls = {};
  hazards.forEach(function(hz){
    var el = document.createElement('div');
    el.className = 'ar-marker';
    el.tabIndex = 0;
    el.dataset.severity = hz.severity;
    el.dataset.id = hz.id;
    el.innerHTML =
      '<div class="ar-beam" style="height:34px;"></div>' +
      '<div class="ar-ground" style="width:26px;height:8px;"></div>' +
      '<div class="ar-reticle">' +
        '<div class="ar-reticle-ring">' +
          '<span class="ar-corner tl"></span><span class="ar-corner tr"></span>' +
          '<span class="ar-corner bl"></span><span class="ar-corner br"></span>' +
          '<span class="ar-scan"></span>' +
        '</div>' +
      '</div>' +
      '<div class="ar-readout">' +
        '<span class="ar-name">' + hz.name + '</span>' +
        '<span class="ar-distance">' + hz.distance + 'm <em>ahead</em></span>' +
        '<span class="ar-sev">' + severityLabel(hz.severity) + '</span>' +
        '<span class="ar-confidence">CONF ' + hz.confidence + '% · #RG-' + hz.id.toUpperCase() + '</span>' +
      '</div>';
    el.addEventListener('click', function(){ triggerAlert(hz); });
    el.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); triggerAlert(hz); } });
    arLayer.appendChild(el);
    markerEls[hz.id] = el;
  });

  var criticalFired = {};
  function renderMarkers(){
    hazards.forEach(function(hz){
      var el = markerEls[hz.id];
      var p = project(hz);
      var reticleSize = 30 + p.scale * 46;
      el.style.left = p.left + '%';
      el.style.top = p.top + '%';
      el.style.opacity = p.opacity * (fogActive ? lerp(1, 0.15, p.t) : 1);
      el.querySelector('.ar-reticle').style.width = reticleSize + 'px';
      el.querySelector('.ar-reticle').style.height = reticleSize + 'px';
      el.querySelector('.ar-beam').style.height = (18 + p.scale * 30) + 'px';
      el.querySelector('.ar-ground').style.width = (14 + p.scale * 22) + 'px';
      el.querySelector('.ar-distance').innerHTML = Math.max(0, Math.round(hz.distance)) + 'm <em>ahead</em>';
      el.querySelector('.ar-reticle').style.fontSize = (11 + p.scale * 4) + 'px';

      var nearCritical = hz.severity === 'critical' && hz.distance < 70;
      el.classList.toggle('critical-near', nearCritical);
      if (nearCritical && !criticalFired[hz.id]){
        criticalFired[hz.id] = true;
        triggerCriticalMoment(hz, p);
      }
      if (hz.distance > 90) criticalFired[hz.id] = false;
    });
  }

  /* ---------- approach simulation: distance continuously decreases ---------- */
  function stepDistances(){
    hazards.forEach(function(hz){
      var rate = fogActive ? 2.2 : 3.4;
      hz.distance -= rate + Math.random() * 2;
      if (hz.distance < 4){ hz.distance = hz.far; criticalFired[hz.id] = false; }
    });
    renderMarkers();
  }

  /* ---------- hazard filter ---------- */
  document.querySelectorAll('.filter-pill input').forEach(function(cb){
    cb.addEventListener('change', function(){
      var sev = cb.dataset.severity, on = cb.checked;
      document.querySelectorAll('.ar-marker[data-severity="' + sev + '"]').forEach(function(m){ m.dataset.hidden = on ? 'false' : 'true'; });
    });
  });

  /* ---------- driver safety alert ---------- */
  var alertSlide = document.getElementById('alertSlide');
  var alertSub = document.getElementById('alertSlideSub');
  var alertTimer = null;
  function triggerAlert(hz){
    alertSub.textContent = hz.name + ' · ' + Math.round(Math.max(0,hz.distance)) + 'm · ' + severityLabel(hz.severity);
    alertRoute.style.color = hz.severity === 'critical' ? 'var(--emerald)' : 'var(--text-3)';
    alertRoute.textContent = hz.severity === 'critical' ? 'Safe route available' : 'On current route';
    alertSlide.classList.add('show');
    clearTimeout(alertTimer);
    alertTimer = setTimeout(function(){ alertSlide.classList.remove('show'); }, 4800);
  }
  document.getElementById('alertClose').addEventListener('click', function(){ alertSlide.classList.remove('show'); clearTimeout(alertTimer); });

  /* ---------- the critical hazard moment: controlled hierarchy, not a red flash ---------- */
  function triggerCriticalMoment(hz, p){
    triggerAlert(hz);
    roadGlow.style.left = p.left + '%';
    roadGlow.style.top = p.top + '%';
    var size = 40 + p.scale * 90;
    roadGlow.style.width = size + 'px';
    roadGlow.style.height = (size * 0.5) + 'px';
    roadGlow.style.transform = 'translate(-50%,-50%)';
    roadGlow.classList.add('active');
    setTimeout(function(){ roadGlow.classList.remove('active'); }, 2600);

    cabinEl.classList.add('critical-focus');
    setTimeout(function(){ cabinEl.classList.remove('critical-focus'); }, 2400);

    mapNote.classList.add('show');
    setTimeout(function(){ mapNote.classList.remove('show'); }, 4200);

    var mapDot = hz.id === 'h1' ? document.getElementById('mmH1') : hz.id === 'h4' ? document.getElementById('mmH2') : null;
    if (mapDot){ mapDot.setAttribute('r', 5); setTimeout(function(){ mapDot.setAttribute('r', 2.8); }, 2200); }

    var aeb = document.getElementById('ciAeb');
    if (aeb){ aeb.classList.add('active'); setTimeout(function(){ aeb.classList.remove('active'); }, 2400); }
  }

  /* ---------- weather: clear / rain / fog ---------- */
  var windshield = document.getElementById('windshield');
  var rainLayer = document.getElementById('rainLayer');
  var fogLayer = document.getElementById('fogLayer');
  var fogActive = false;
  var rainBuilt = false;
  function buildRain(){
    if (rainBuilt) return; rainBuilt = true;
    for (var i = 0; i < 70; i++){
      var d = document.createElement('span');
      d.className = 'raindrop';
      var w = (1 + Math.random() * 1.6).toFixed(1);
      var h = (40 + Math.random() * 70).toFixed(0);
      d.style.width = w + 'px'; d.style.height = h + 'px';
      d.style.left = (Math.random() * 100) + '%';
      d.style.animationDuration = (0.45 + Math.random() * 0.55) + 's';
      d.style.animationDelay = (Math.random() * 2) + 's';
      d.style.opacity = (0.25 + Math.random() * 0.5).toFixed(2);
      rainLayer.appendChild(d);
    }
  }
  document.getElementById('weatherSeg').addEventListener('click', function(e){
    var btn = e.target.closest('button[data-weather]');
    if (!btn) return;
    document.querySelectorAll('.weather-seg button').forEach(function(b){ b.classList.remove('active'); });
    btn.classList.add('active');
    var mode = btn.dataset.weather;
    fogActive = mode === 'fog';
    if (mode === 'rain'){ buildRain(); rainLayer.classList.add('active'); windshield.classList.add('raining'); }
    else { rainLayer.classList.remove('active'); windshield.classList.remove('raining'); }
    fogLayer.classList.toggle('active', fogActive);
  });

  /* ---------- ambient mood light ---------- */
  document.querySelectorAll('.swatch').forEach(function(sw){
    sw.addEventListener('click', function(){
      document.querySelectorAll('.swatch').forEach(function(s){ s.classList.remove('active'); });
      sw.classList.add('active');
      var c = sw.dataset.color;
      document.documentElement.style.setProperty('--ambient', c);
      document.documentElement.style.setProperty('--ambient-soft', c + '2e');
    });
  });

  /* ---------- settings panel ---------- */
  var fab = document.getElementById('settingsFab');
  var panel = document.getElementById('settingsPanel');
  fab.addEventListener('click', function(){ var open = panel.classList.toggle('open'); fab.classList.toggle('open', open); });
  document.addEventListener('click', function(e){
    if (!panel.contains(e.target) && !fab.contains(e.target)){ panel.classList.remove('open'); fab.classList.remove('open'); }
  });

  /* ---------- quick actions ---------- */
  var voiceBtn = document.getElementById('voiceBtn');
  var voiceToast = document.getElementById('voiceToast');
  voiceBtn.addEventListener('click', function(){
    voiceBtn.classList.add('listening'); voiceToast.classList.add('show');
    setTimeout(function(){
      voiceBtn.classList.remove('listening');
      voiceToast.textContent = 'Report captured ✓';
      setTimeout(function(){ voiceToast.classList.remove('show'); voiceToast.textContent = 'Listening…'; }, 1500);
    }, 1900);
  });
  var logBtn = document.getElementById('logBtn');
  var logToast = document.getElementById('logToast');
  logBtn.addEventListener('click', function(){ logToast.classList.add('show'); setTimeout(function(){ logToast.classList.remove('show'); }, 1700); });

  /* ---------- start the live systems after boot ---------- */
  function startLiveSystems(){
    renderMarkers();
    driftLive();
    setInterval(driftLive, 1800);
    setInterval(stepDistances, 900);
  }

})();