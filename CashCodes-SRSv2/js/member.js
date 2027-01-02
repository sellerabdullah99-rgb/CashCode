import { callRpc, formatDate, friendlyError, supabase } from './supabase.js';

const loginPanel = document.querySelector('#member-login-panel');
const loginForm = document.querySelector('#member-login-form');
const loginError = document.querySelector('#member-login-error');
const dashboard = document.querySelector('#member-dashboard');
const dashboardError = document.querySelector('#member-dashboard-error');
const submitButton = document.querySelector('#member-login-submit');
const codeInput = loginForm.elements.code;
const codeField = document.querySelector('#member-code-field');
const detectedMessage = document.querySelector('#member-card-detected');
const sessionKey = 'cashcodes_member_token';
const scannedCode = (new URLSearchParams(location.search).get('c') || '').trim().toUpperCase();
let token = '';

function showMessage(element, message) {
  element.textContent = message;
  element.classList.remove('hidden');
}
function hideMessage(element) {
  element.textContent = '';
  element.classList.add('hidden');
}
function clearToken() {
  try { sessionStorage.removeItem(sessionKey); } catch { /* Storage may be disabled. */ }
  token = '';
}
function saveToken(value) {
  token = value;
  try { sessionStorage.setItem(sessionKey, value); } catch { /* The current page can still use the in-memory token. */ }
}
function formatMoney(value) {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('en-PK', {
    style: 'currency', currency: 'PKR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
}
function formatVisitTimestamp(value, fallbackDate) {
  if (!value) return formatDate(fallbackDate);
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return formatDate(fallbackDate || value);
  return new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi'
  }).format(date);
}
function appendTextCell(row, value) {
  const cell = document.createElement('td');
  cell.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
  row.append(cell);
}
function renderMetrics(metrics, expiry) {
  const values = [
    ['Total visits', metrics.visits ?? 0],
    ['Different shops', metrics.shops_visited ?? 0],
    ['Total discount saved', formatMoney(metrics.total_savings ?? 0)],
    ['Membership valid through', expiry ? formatDate(expiry) : 'Expired']
  ];
  const container = document.querySelector('#member-metrics');
  container.replaceChildren(...values.map(([label, value]) => {
    const card = document.createElement('article');
    card.className = 'member-stat-card';
    const strong = document.createElement('strong');
    strong.textContent = String(value);
    const labelElement = document.createElement('span');
    labelElement.textContent = label;
    card.append(strong, labelElement);
    return card;
  }));
}
function renderVisits(visits) {
  const tbody = document.querySelector('#member-visits-body');
  const tableWrap = document.querySelector('#member-visits-wrap');
  const empty = document.querySelector('#member-visits-empty');
  tbody.replaceChildren();
  if (!visits.length) {
    tableWrap.classList.add('hidden');
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  tableWrap.classList.remove('hidden');
  visits.forEach(visit => {
    const row = document.createElement('tr');
    appendTextCell(row, visit.shop_name);
    appendTextCell(row, visit.offer);
    appendTextCell(row, formatMoney(visit.bill_amount));
    appendTextCell(row, formatMoney(visit.discount_amount));
    appendTextCell(row, formatVisitTimestamp(visit.created_at, visit.visit_date));
    tbody.append(row);
  });
}
function displayDashboard(data) {
  const member = data.member || {};
  loginPanel.classList.add('hidden');
  dashboard.classList.remove('hidden');
  document.querySelector('#member-greeting').textContent = member.name ? `Hello, ${member.name}.` : 'Your dashboard';
  document.querySelector('#member-card-number').textContent = member.card_number || 'CashCodes member';
  document.querySelector('#member-expiry').textContent = member.expiry ? `Valid through ${formatDate(member.expiry)}` : 'Membership details unavailable';
  renderMetrics(data.metrics || {}, member.expiry);
  renderVisits(Array.isArray(data.history) ? data.history : []);
  hideMessage(dashboardError);
}
async function loadDashboard(savedToken) {
  token = savedToken;
  try {
    const data = await callRpc('member_dashboard', { p_token: token });
    displayDashboard(data);
    return true;
  } catch (error) {
    clearToken();
    dashboard.classList.add('hidden');
    loginPanel.classList.remove('hidden');
    showMessage(loginError, friendlyError(error));
    return false;
  }
}

if (/^[0-9A-F]{16}$/.test(scannedCode)) {
  codeInput.value = scannedCode;
  codeInput.required = false;
  codeField.classList.add('hidden');
  detectedMessage.classList.remove('hidden');
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  hideMessage(loginError);
  const code = (scannedCode || String(new FormData(loginForm).get('code') || '')).trim().toUpperCase();
  const pin = String(new FormData(loginForm).get('pin') || '');
  if (!/^[0-9A-F]{16}$/.test(code)) {
    showMessage(loginError, 'Scan your CashCodes QR or enter its 16-character card code.');
    return;
  }
  if (!/^[0-9]{6}$/.test(pin)) {
    showMessage(loginError, 'Enter the six-digit dashboard PIN given to you by CashCodes admin.');
    return;
  }
  submitButton.disabled = true;
  submitButton.textContent = 'Checking your PIN…';
  try {
    const result = await callRpc('member_login', { p_code: code, p_pin: pin });
    saveToken(result.token);
    if (scannedCode) codeInput.value = scannedCode;
    loginForm.elements.pin.value = '';
    await loadDashboard(token);
  } catch (error) {
    showMessage(loginError, friendlyError(error));
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Open my dashboard →';
  }
});

document.querySelector('#member-logout').addEventListener('click', async () => {
  if (token) {
    try { await callRpc('member_logout', { p_token: token }); } catch { /* Local sign-out must still work. */ }
  }
  clearToken();
  dashboard.classList.add('hidden');
  loginPanel.classList.remove('hidden');
  loginForm.elements.pin.value = '';
  hideMessage(loginError);
});

let savedToken = '';
try { savedToken = sessionStorage.getItem(sessionKey) || ''; } catch { /* Use PIN sign-in if storage is unavailable. */ }
if (savedToken && supabase) loadDashboard(savedToken);
else if (!supabase) showMessage(loginError, friendlyError('not configured'));
