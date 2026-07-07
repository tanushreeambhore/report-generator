const REPORTS_KEY = "lpg_daily_reports";
const DRAFT_KEY = "lpg_daily_report_draft";
const AUTH_KEY = "lpg_station_login";
const USERS_KEY = "lpg_station_users";
const GOOGLE_SCRIPT_URL = "";

const loginScreen = document.querySelector("#loginScreen");
const dashboardApp = document.querySelector("#dashboardApp");
const loginForm = document.querySelector("#loginForm");
const registerForm = document.querySelector("#registerForm");
const loginError = document.querySelector("#loginError");
const registerError = document.querySelector("#registerError");
const activeStation = document.querySelector("#activeStation");
const form = document.querySelector("#reportForm");
const saveState = document.querySelector("#saveState");
const toast = document.querySelector("#toast");

// Surface uncaught errors to console and the toast UI so users can see them
console.log('app.js loaded');
window.addEventListener('error', (ev) => {
  try {
    console.error('Uncaught error', ev.error || ev.message || ev);
    const t = document.querySelector('#toast');
    if (t) {
      t.textContent = (ev && ev.error && ev.error.message) || ev.message || String(ev);
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 6000);
    }
  } catch (e) {
    // ignore
  }
});
window.addEventListener('unhandledrejection', (ev) => {
  try {
    console.error('Unhandled promise rejection', ev.reason);
    const t = document.querySelector('#toast');
    if (t) {
      t.textContent = String(ev.reason);
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 6000);
    }
  } catch (e) {}
});

const fields = [
  "plantName",
  "plantCode",
  "date",
  "opening",
  "tankerReceived",
  "sqcFilledCylReceived",
  "gainBook",
  "total",
  "cylinderDispatch",
  "tankerDispatchQty",
  "tankerDispatchNo",
  "closing",
  "tankerAtUnloadingPoint",
  "loadTankerInPlant",
  "emptyTankerStanding",
  "storageTankerLoaded",
  "totalLpgStockMt",
  "cumulativeDispatch",
  "bullet1Capacity",
  "bullet1R",
  "bullet1L",
  "bullet1P",
  "bullet2Capacity",
  "bullet2R",
  "bullet2L",
  "bullet2P"
];

// Helpers
function safeUUID() {
  try {
    if (crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch (e) {}
  return 'id-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
}

function escapeCsvCell(value) {
  const s = String(value ?? "");
  if (typeof s.replaceAll === 'function') return '"' + s.replaceAll('"', '""') + '"';
  return '"' + s.replace(/"/g, '""') + '"';
}

function normalizeStationName(value) {
  return value.trim().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
}

function stationKey(value) {
  return normalizeStationName(value).toLowerCase();
}

function formatStationName(value) {
  return normalizeStationName(value)
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function getRegisteredStations() {
  return JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
}

function saveRegisteredStations(stations) {
  localStorage.setItem(USERS_KEY, JSON.stringify(stations));
}

function findStation(stationName, password) {
  const key = stationKey(stationName);
  const normalizedPassword = password.trim();

  return getRegisteredStations().find(
    (station) => station.key === key && station.password === normalizedPassword
  ) || null;
}

function showDashboard(stationName) {
  loginScreen.classList.add("hidden");
  dashboardApp.classList.remove("hidden");
  dashboardApp.removeAttribute("aria-hidden");
  activeStation.textContent = formatStationName(stationName);

  if (!form.elements.plantName.value) {
    form.elements.plantName.value = formatStationName(stationName);
    saveDraft();
  }
  setTodayIfMissing();
}

function showLogin() {
  dashboardApp.classList.add("hidden");
  dashboardApp.setAttribute("aria-hidden", "true");
  registerForm.classList.add("hidden");
  loginForm.classList.remove("hidden");
  loginScreen.classList.remove("hidden");
  loginForm.reset();
  loginError.textContent = "";
  loginForm.elements.stationName.focus();
}

function showRegister() {
  dashboardApp.classList.add("hidden");
  dashboardApp.setAttribute("aria-hidden", "true");
  loginForm.classList.add("hidden");
  registerForm.classList.remove("hidden");
  loginScreen.classList.remove("hidden");
  registerForm.reset();
  registerError.textContent = "";
  registerForm.elements.registerStationName.focus();
}

function getReports() {
  return JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]");
}

function saveReports(reports) {
  localStorage.setItem(REPORTS_KEY, JSON.stringify(reports));
}

function formToReport() {
  const data = Object.fromEntries(new FormData(form).entries());

  return {
    id: safeUUID(),
    submittedAt: new Date().toISOString(),
    ...data
  };
}

function fillDraft() {
  const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}");

  Object.entries(draft).forEach(([key, value]) => {
    const control = form.elements.namedItem(key);
    if (control) {
      control.value = value;
    }
  });
}

function initMultiInputs() {
  const containers = document.querySelectorAll(".multi-input");
  containers.forEach((container) => {
    const name = container.dataset.name;
    const hidden = container.querySelector('.multi-hidden');
    const chips = container.querySelector('.chips');
    const text = container.querySelector('.multi-text');

    function parseValue(val) {
      if (!val) return [];
      return String(val)
        .split(/\s*,\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    }

    function render(items) {
      chips.innerHTML = "";
      items.forEach((it, idx) => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = it;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'chip-remove';
        remove.textContent = '×';
        remove.addEventListener('click', () => {
          items.splice(idx, 1);
          hidden.value = items.join(',');
          render(items);
          saveDraft();
        });
        chip.appendChild(remove);
        chips.appendChild(chip);
      });
    }

    function addFromText(raw) {
      const parts = parseValue(raw.replace(/\s+/g, ' ')) ;
      const current = parseValue(hidden.value);
      const combined = current.concat(parts).filter(Boolean);
      hidden.value = combined.join(',');
      render(combined);
      saveDraft();
    }

    // init from existing value
    const initial = parseValue(hidden.value || form.elements.namedItem(name)?.value || '');
    hidden.value = initial.join(',');
    render(initial);

    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const v = text.value.trim();
        if (v) addFromText(v);
        text.value = '';
      } else if (e.key === 'Backspace' && text.value === '') {
        // remove last
        const items = parseValue(hidden.value);
        items.pop();
        hidden.value = items.join(',');
        render(items);
        saveDraft();
      }
    });

    text.addEventListener('blur', () => {
      if (text.value.trim()) {
        addFromText(text.value.trim());
        text.value = '';
      }
    });

    // allow paste of comma/newline separated lists
    text.addEventListener('paste', (e) => {
      const paste = (e.clipboardData || window.clipboardData).getData('text');
      if (paste && /[,\n]/.test(paste)) {
        e.preventDefault();
        addFromText(paste);
        text.value = '';
      }
    });
  });
}

function setTodayIfMissing() {
  if (!form) return;
  const today = new Date();
  const day = String(today.getDate()).padStart(2, "0");
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const year = String(today.getFullYear()).slice(-2);

  const formatted = `${day}/${month}/${year}`;
  if (form.elements.date && !form.elements.date.value) form.elements.date.value = formatted;

  saveDraft();
}

function saveDraft() {
  const draft = Object.fromEntries(new FormData(form).entries());
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  saveState.textContent = "Draft saved locally";
}

function toCsv(reports) {
  const header = fields.concat(["submittedAt"]);
  const rows = reports.map((report) =>
    header.map((field) => escapeCsvCell(report[field])).join(",")
  );
  return [header.join(","), ...rows].join("\n");
}

function downloadCsv(filename, reports) {
  const blob = new Blob([toCsv(reports)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function syncToGoogleSheets(report) {
  if (!GOOGLE_SCRIPT_URL) {
    return { skipped: true };
  }

  return fetch(GOOGLE_SCRIPT_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report)
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
  form.reset();
  saveState.textContent = "Draft cleared";
  showToast("Draft cleared.");
}

document.querySelector("#showRegisterBtn").addEventListener("click", () => {
  showRegister();
});

document.querySelector("#showLoginBtn").addEventListener("click", () => {
  showLogin();
});

registerForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const stationName = registerForm.elements.registerStationName.value;
  const password = registerForm.elements.registerPassword.value.trim();
  const confirmPassword = registerForm.elements.confirmPassword.value.trim();
  const key = stationKey(stationName);
  const stations = getRegisteredStations();

  if (!key) {
    registerError.textContent = "Enter station name.";
    return;
  }

  if (password.length < 4) {
    registerError.textContent = "Password must be at least 4 characters.";
    registerForm.elements.registerPassword.focus();
    return;
  }

  if (password !== confirmPassword) {
    registerError.textContent = "Passwords do not match.";
    registerForm.elements.confirmPassword.value = "";
    registerForm.elements.confirmPassword.focus();
    return;
  }

  if (stations.some((station) => station.key === key)) {
    registerError.textContent = "This station is already registered. Please login.";
    return;
  }

  const station = {
    key,
    stationName: normalizeStationName(stationName),
    password
  };

  stations.push(station);
  saveRegisteredStations(stations);
  sessionStorage.setItem(AUTH_KEY, station.stationName);
  showDashboard(station.stationName);
  showToast("Station registered and logged in.");
});

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const stationName = loginForm.elements.stationName.value;
  const password = loginForm.elements.stationPassword.value;
  const station = findStation(stationName, password);

  if (!station) {
    loginError.textContent = "Station name or password does not match registered login.";
    loginForm.elements.stationPassword.value = "";
    loginForm.elements.stationPassword.focus();
    return;
  }

  sessionStorage.setItem(AUTH_KEY, station.stationName);
  showDashboard(station.stationName);
  showToast("Login successful.");
});

form.addEventListener("input", () => {
  saveDraft();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const report = formToReport();
  const reports = getReports();
  reports.push(report);
  saveReports(reports);
  saveDraft();

  try {
    const result = await syncToGoogleSheets(report);
    showToast(result.skipped ? "Report saved locally. Add Google Script URL to enable live sync." : "Report submitted and synced.");
  } catch (error) {
    showToast("Report saved locally. Google Sheets sync failed.");
  }
});

document.querySelector("#exportCsvBtn").addEventListener("click", () => {
  downloadCsv("lpg-daily-reports.csv", getReports());
});

document.querySelector("#clearDraftBtn").addEventListener("click", clearDraft);

document.querySelector("#logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem(AUTH_KEY);
  showLogin();
  showToast("Logged out.");
});

// Attach event listeners safely (if elements exist)
const _showRegisterBtn = document.querySelector("#showRegisterBtn");
if (_showRegisterBtn) _showRegisterBtn.addEventListener("click", showRegister);

const _showLoginBtn = document.querySelector("#showLoginBtn");
if (_showLoginBtn) _showLoginBtn.addEventListener("click", showLogin);

if (registerForm) {
  registerForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const stationName = registerForm.elements.registerStationName.value;
    const password = registerForm.elements.registerPassword.value.trim();
    const confirmPassword = registerForm.elements.confirmPassword.value.trim();
    const key = stationKey(stationName);
    const stations = getRegisteredStations();

    if (!key) {
      registerError.textContent = "Enter station name.";
      return;
    }

    if (password.length < 4) {
      registerError.textContent = "Password must be at least 4 characters.";
      registerForm.elements.registerPassword.focus();
      return;
    }

    if (password !== confirmPassword) {
      registerError.textContent = "Passwords do not match.";
      registerForm.elements.confirmPassword.value = "";
      registerForm.elements.confirmPassword.focus();
      return;
    }

    if (stations.some((station) => station.key === key)) {
      registerError.textContent = "This station is already registered. Please login.";
      return;
    }

    const station = {
      key,
      stationName: normalizeStationName(stationName),
      password
    };

    stations.push(station);
    saveRegisteredStations(stations);
    sessionStorage.setItem(AUTH_KEY, station.stationName);
    showDashboard(station.stationName);
    showToast("Station registered and logged in.");
  });
}

if (loginForm) {
  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const stationName = loginForm.elements.stationName.value;
    const password = loginForm.elements.stationPassword.value;
    const station = findStation(stationName, password);

    if (!station) {
      loginError.textContent = "Station name or password does not match registered login.";
      loginForm.elements.stationPassword.value = "";
      loginForm.elements.stationPassword.focus();
      return;
    }

    sessionStorage.setItem(AUTH_KEY, station.stationName);
    showDashboard(station.stationName);
    showToast("Login successful.");
  });
}

if (form) {
  form.addEventListener("input", () => {
    saveDraft();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const report = formToReport();
      const reports = getReports();
      reports.push(report);
      saveReports(reports);
      saveDraft();

      try {
        const result = await syncToGoogleSheets(report);
        showToast(result && result.skipped ? "Report saved locally. Add Google Script URL to enable live sync." : "Report submitted and synced.");
      } catch (error) {
        showToast("Report saved locally. Google Sheets sync failed.");
      }
    } catch (err) {
      console.error('Submit handler error', err);
      showToast('An error occurred while submitting the report.');
    }
  });
}

const _exportCsvBtn = document.querySelector("#exportCsvBtn");
if (_exportCsvBtn) _exportCsvBtn.addEventListener("click", () => {
  downloadCsv("lpg-daily-reports.csv", getReports());
});

const _clearDraftBtn = document.querySelector("#clearDraftBtn");
if (_clearDraftBtn) _clearDraftBtn.addEventListener("click", clearDraft);

const _logoutBtn = document.querySelector("#logoutBtn");
if (_logoutBtn) _logoutBtn.addEventListener("click", () => {
  sessionStorage.removeItem(AUTH_KEY);
  showLogin();
  showToast("Logged out.");
});

// Safe startup: run when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  try {
    fillDraft();
  } catch (e) {
    console.warn('fillDraft failed', e);
  }

  try {
    initMultiInputs();
  } catch (e) {
    console.warn('initMultiInputs failed', e);
  }

  try {
    setTodayIfMissing();
  } catch (e) {
    console.warn('setTodayIfMissing failed', e);
  }
});

const savedStation = sessionStorage.getItem(AUTH_KEY);
const registeredStations = getRegisteredStations();

if (savedStation && registeredStations.some((station) => station.key === stationKey(savedStation))) {
  showDashboard(savedStation);
} else if (registeredStations.length === 0) {
  showRegister();
} else {
  showLogin();
}
