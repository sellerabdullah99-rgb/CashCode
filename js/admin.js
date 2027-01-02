import { supabase, callRpc, adminSignedIn, friendlyError, formatDate } from './supabase.js';
import { CASHCODES_CONFIG } from './config.js';

const loginWrap = document.querySelector('#admin-login-wrap');
const adminLayout = document.querySelector('#admin-layout');
const loginForm = document.querySelector('#admin-login-form');
const loginError = document.querySelector('#admin-login-error');
const loginErrorDetails = document.querySelector('#admin-login-error-details');
const loginErrorTechnical = document.querySelector('#admin-login-error-technical');
const shopForm = document.querySelector('#shop-form');
const memberPinForm = document.querySelector('#member-pin-form');
const printPanel = document.querySelector('#print-panel');
let requestDialog;

function showMessage(element, message) {
  element.textContent = message;
  element.classList.remove('hidden');
}
function hideMessage(element) {
  element.textContent = '';
  element.classList.add('hidden');
}
function clearLoginError() {
  hideMessage(loginError);
  loginErrorDetails.classList.add('hidden');
  loginErrorTechnical.textContent = '';
}
function showLoginFailure(error) {
  showMessage(loginError, friendlyError(error));
  const rawMessage = String(error?.message || error || 'Unknown error')
    .replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, '[redacted API key]')
    .replace(/eyJ[A-Za-z0-9._-]{24,}/g, '[redacted token]');
  let host = 'Could not parse the Supabase URL in js/config.js';
  try { host = new URL(CASHCODES_CONFIG.supabaseUrl).host; } catch { /* Keep the safe fallback. */ }
  const lines = [`Error: ${error?.name || 'Error'}: ${rawMessage}`];
  if (error?.status) lines.push(`HTTP status: ${error.status}`);
  if (error?.code) lines.push(`Error code: ${error.code}`);
  lines.push(`Configured Supabase host: ${host}`);
  if (/failed to fetch|networkerror|fetch failed/i.test(rawMessage)) {
    lines.push('Network request did not reach Supabase. Compare this host with Project Settings → API → Project URL. For DNS codes such as ERR_NAME_NOT_RESOLVED, also check the browser Console.');
  }
  loginErrorTechnical.textContent = lines.join('\n');
  loginErrorDetails.classList.remove('hidden');
}
function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}
function appendTextCell(row, value) {
  const cell = document.createElement('td');
  cell.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
  row.append(cell);
  return cell;
}
function createTable(container, headings) {
  const table = document.createElement('table');
  table.className = 'data-table';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headings.forEach(title => headRow.append(make('th', '', title)));
  thead.append(headRow);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  container.replaceChildren(table);
  return tbody;
}

function renderMetrics(metrics) {
  const container = document.querySelector('#admin-metrics');
  const values = [
    ['Partner shops', metrics.shops],
    ['Cards created', metrics.cards],
    ['Active members', metrics.active_members]
  ];
  container.replaceChildren(...values.map(([label, value]) => {
    const card = make('article', 'metric-card');
    card.append(make('strong', '', value ?? 0), make('span', '', label));
    return card;
  }));
}

function renderCards(cards) {
  const tbody = createTable(document.querySelector('#cards-table'), ['Card number', 'Code', 'Member', 'Status', 'Expiry']);
  if (!cards.length) {
    const row = document.createElement('tr');
    const cell = appendTextCell(row, 'No cards generated yet.');
    cell.colSpan = 5;
    cell.className = 'empty-message';
    tbody.append(row);
    return;
  }
  cards.forEach(card => {
    const row = document.createElement('tr');
    appendTextCell(row, card.card_number);
    appendTextCell(row, card.code);
    appendTextCell(row, card.member_name || '—');
    const statusCell = document.createElement('td');
    const chip = make('span', `status-chip ${card.status}`, card.status === 'valid' ? 'Valid' : card.status === 'blank' ? 'Blank' : 'Expired');
    statusCell.append(chip);
    row.append(statusCell);
    appendTextCell(row, card.expiry ? formatDate(card.expiry) : '—');
    tbody.append(row);
  });
}

function renderShops(shops) {
  const tbody = createTable(document.querySelector('#shops-table'), ['Shop', 'Category', 'Area', 'Current offer', 'State', 'Actions']);
  if (!shops.length) {
    const row = document.createElement('tr');
    const cell = appendTextCell(row, 'No partner shops yet. Add your first shop above.');
    cell.colSpan = 6;
    cell.className = 'empty-message';
    tbody.append(row);
    return;
  }
  shops.forEach(shop => {
    const row = document.createElement('tr');
    appendTextCell(row, shop.name);
    appendTextCell(row, shop.category);
    appendTextCell(row, shop.area);
    appendTextCell(row, shop.offer);
    const status = document.createElement('td');
    status.append(make('span', `status-chip ${shop.active ? '' : 'inactive'}`, shop.active ? 'Active' : 'Paused'));
    row.append(status);
    const actions = document.createElement('td');
    actions.className = 'table-actions';
    const edit = make('button', 'button-quiet', 'Edit');
    edit.type = 'button';
    edit.addEventListener('click', () => fillShopForm(shop));
    const toggle = make('button', 'button-quiet', shop.active ? 'Pause' : 'Enable');
    toggle.type = 'button';
    toggle.addEventListener('click', async () => {
      toggle.disabled = true;
      try {
        await callRpc('set_shop_active', { p_shop_id: shop.id, p_active: !shop.active });
        await refreshAdmin();
      } catch (error) {
        window.alert(friendlyError(error));
        toggle.disabled = false;
      }
    });
    actions.append(edit, toggle);
    row.append(actions);
    tbody.append(row);
  });
}

function ensureRequestDialog() {
  if (requestDialog) return requestDialog;
  requestDialog = document.createElement('dialog');
  requestDialog.className = 'request-modal';
  requestDialog.setAttribute('aria-labelledby', 'request-modal-title');
  const top = make('div', 'request-modal-top');
  const heading = document.createElement('div');
  heading.append(make('span', 'section-label', 'PARTNERSHIP REQUEST'), make('h2', '', 'Request details'));
  const close = make('button', 'button-quiet', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close request');
  close.addEventListener('click', () => requestDialog.close());
  top.append(heading, close);
  const title = make('h2', 'sr-only', 'Request details');
  title.id = 'request-modal-title';
  const details = make('dl', 'request-detail-list');
  requestDialog.append(title, top, details);
  requestDialog.addEventListener('click', event => {
    if (event.target === requestDialog) requestDialog.close();
  });
  document.body.append(requestDialog);
  return requestDialog;
}

function showRequest(request) {
  const dialog = ensureRequestDialog();
  const details = dialog.querySelector('.request-detail-list');
  const fields = [
    ['Business', request.shop_name], ['Contact', request.contact_name], ['Email', request.email],
    ['Phone', request.phone], ['Message', request.message], ['Received', formatDate(request.created_at)],
    ['Status', request.converted_shop_id ? `Added as shop #${request.converted_shop_id}` : 'Awaiting review']
  ];
  details.replaceChildren();
  fields.forEach(([label, value]) => {
    details.append(make('dt', '', label), make('dd', '', value || '—'));
  });
  dialog.showModal();
}

function renderRequests(requests) {
  const tbody = createTable(document.querySelector('#requests-table'), ['Business', 'Contact', 'Email', 'Received', 'State', 'Actions']);
  if (!requests.length) {
    const row = document.createElement('tr');
    const cell = appendTextCell(row, 'No partnership requests yet.');
    cell.colSpan = 6;
    cell.className = 'empty-message';
    tbody.append(row);
    return;
  }
  requests.forEach(request => {
    const row = document.createElement('tr');
    appendTextCell(row, request.shop_name);
    appendTextCell(row, request.contact_name);
    appendTextCell(row, request.email);
    appendTextCell(row, formatDate(request.created_at));
    const state = document.createElement('td');
    state.append(make('span', `status-chip ${request.converted_shop_id ? '' : 'pending'}`, request.converted_shop_id ? `Added #${request.converted_shop_id}` : 'New'));
    row.append(state);
    const actions = document.createElement('td');
    actions.className = 'table-actions';
    const view = make('button', 'button-quiet', 'View');
    view.type = 'button';
    view.addEventListener('click', () => showRequest(request));
    actions.append(view);
    if (!request.converted_shop_id) {
      const add = make('button', 'button-quiet request-add-button', 'Add as shop');
      add.type = 'button';
      add.addEventListener('click', () => {
        fillRequestForm(request);
        document.querySelector('#shop-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
        document.querySelector('[name="offer"]').focus({ preventScroll: true });
      });
      actions.append(add);
    }
    row.append(actions);
    tbody.append(row);
  });
}

async function refreshAdmin() {
  const result = await callRpc('admin_dashboard');
  renderMetrics(result.metrics || {});
  renderCards(result.cards || []);
  renderShops(result.shops || []);
  renderRequests(result.requests || []);
}

function setAdminVisible(visible) {
  loginWrap.classList.toggle('hidden', visible);
  adminLayout.classList.toggle('hidden', !visible);
}

async function loadAdmin() {
  if (!supabase) {
    setAdminVisible(false);
    showMessage(loginError, friendlyError('not configured'));
    return;
  }
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    setAdminVisible(false);
    return;
  }
  if (!await adminSignedIn()) {
    setAdminVisible(false);
    showMessage(loginError, 'This account is not listed in the CashCodes admins table. Ask the project owner to add its Supabase user ID.');
    return;
  }
  setAdminVisible(true);
  try {
    await refreshAdmin();
  } catch (error) {
    setAdminVisible(false);
    showLoginFailure(error);
  }
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  clearLoginError();
  if (!supabase) {
    showMessage(loginError, friendlyError('not configured'));
    return;
  }
  const submit = document.querySelector('#admin-login-submit');
  const data = new FormData(loginForm);
  submit.disabled = true;
  submit.textContent = 'Signing in…';
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: String(data.get('email') || '').trim(),
      password: String(data.get('password') || '')
    });
    if (error) throw error;
    await loadAdmin();
  } catch (error) {
    showLoginFailure(error);
  } finally {
    submit.disabled = false;
    submit.textContent = 'Sign in securely →';
  }
});

document.querySelector('#admin-logout').addEventListener('click', async () => {
  await supabase?.auth.signOut();
  setAdminVisible(false);
  loginForm.reset();
});

memberPinForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = document.querySelector('#member-pin-submit');
  const errorBox = document.querySelector('#member-pin-error');
  const success = document.querySelector('#member-pin-success');
  hideMessage(errorBox);
  hideMessage(success);
  const data = new FormData(memberPinForm);
  const code = String(data.get('code') || '').trim().toUpperCase();
  const pin = String(data.get('pin') || '');
  if (!/^[0-9A-F]{16}$/.test(code)) {
    showMessage(errorBox, 'Enter the 16-character code printed in this member’s QR.');
    return;
  }
  if (!/^[0-9]{6}$/.test(pin)) {
    showMessage(errorBox, 'Choose a six-digit member dashboard PIN.');
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Saving secure PIN…';
  try {
    const result = await callRpc('admin_set_member_pin', { p_code: code, p_pin: pin });
    memberPinForm.reset();
    showMessage(success, `Dashboard PIN saved for ${result.card_number || 'this card'}. Give the PIN to the member privately; it cannot be retrieved from CashCodes.`);
  } catch (error) {
    showMessage(errorBox, friendlyError(error));
  } finally {
    submit.disabled = false;
    submit.textContent = 'Save member PIN →';
  }
});

function resetShopForm() {
  shopForm.reset();
  shopForm.elements.shop_id.value = '';
  shopForm.elements.request_id.value = '';
  document.querySelector('#shop-form-title').textContent = 'Add a shop';
  document.querySelector('#shop-save-submit').textContent = 'Save shop →';
  document.querySelector('#shop-form-cancel').classList.add('hidden');
  document.querySelector('#active-field').classList.add('hidden');
  shopForm.elements.active.checked = true;
  shopForm.elements.pin.required = true;
  shopForm.elements.pin.placeholder = 'Six digits';
  hideMessage(document.querySelector('#shop-form-error'));
  hideMessage(document.querySelector('#shop-form-success'));
}

function fillShopForm(shop) {
  resetShopForm();
  shopForm.elements.shop_id.value = String(shop.id);
  shopForm.elements.name.value = shop.name || '';
  shopForm.elements.category.value = shop.category || '';
  shopForm.elements.area.value = shop.area || '';
  shopForm.elements.contact_name.value = shop.contact_name || '';
  shopForm.elements.phone.value = shop.phone || '';
  shopForm.elements.email.value = shop.email || '';
  shopForm.elements.address.value = shop.address || '';
  shopForm.elements.map_link.value = shop.map_link || '';
  shopForm.elements.offer.value = shop.offer || '';
  shopForm.elements.offer_terms.value = shop.offer_terms || '';
  shopForm.elements.offer_end.value = shop.offer_end || '';
  shopForm.elements.active.checked = Boolean(shop.active);
  shopForm.elements.pin.required = false;
  shopForm.elements.pin.placeholder = 'Leave blank to keep current PIN';
  document.querySelector('#shop-form-title').textContent = 'Edit partner shop';
  document.querySelector('#shop-save-submit').textContent = 'Save changes →';
  document.querySelector('#shop-form-cancel').classList.remove('hidden');
  document.querySelector('#active-field').classList.remove('hidden');
  document.querySelector('#shop-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function fillRequestForm(request) {
  resetShopForm();
  shopForm.elements.request_id.value = request.id;
  shopForm.elements.name.value = request.shop_name || '';
  shopForm.elements.contact_name.value = request.contact_name || '';
  shopForm.elements.phone.value = request.phone || '';
  shopForm.elements.email.value = request.email || '';
  shopForm.elements.pin.required = true;
  shopForm.elements.pin.placeholder = 'Choose a six-digit PIN';
  document.querySelector('#shop-form-title').textContent = 'Add shop from request';
  document.querySelector('#shop-save-submit').textContent = 'Add shop securely →';
  document.querySelector('#active-field').classList.remove('hidden');
}

document.querySelector('#shop-form-cancel').addEventListener('click', resetShopForm);

shopForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = document.querySelector('#shop-save-submit');
  const errorBox = document.querySelector('#shop-form-error');
  const success = document.querySelector('#shop-form-success');
  hideMessage(errorBox);
  hideMessage(success);
  const data = new FormData(shopForm);
  const editing = Boolean(String(data.get('shop_id') || ''));
  const requestId = String(data.get('request_id') || '');
  if (!editing && !/^[0-9]{6}$/.test(String(data.get('pin') || ''))) {
    showMessage(errorBox, 'Choose a six-digit PIN for this shop.');
    return;
  }
  const args = {
    p_shop_id: editing ? Number(data.get('shop_id')) : null,
    p_name: String(data.get('name') || '').trim(),
    p_category: String(data.get('category') || '').trim(),
    p_area: String(data.get('area') || '').trim(),
    p_address: String(data.get('address') || '').trim(),
    p_phone: String(data.get('phone') || '').trim(),
    p_email: String(data.get('email') || '').trim(),
    p_contact_name: String(data.get('contact_name') || '').trim(),
    p_map_link: String(data.get('map_link') || '').trim(),
    p_offer: String(data.get('offer') || '').trim(),
    p_offer_terms: String(data.get('offer_terms') || '').trim(),
    p_offer_end: String(data.get('offer_end') || '') || null,
    p_pin: String(data.get('pin') || ''),
    p_active: Boolean(data.get('active'))
  };
  submit.disabled = true;
  submit.textContent = 'Saving shop…';
  try {
    if (requestId) {
      const { p_shop_id, ...requestArgs } = args;
      await callRpc('add_shop_from_request', { p_request_id: requestId, ...requestArgs });
    } else {
      await callRpc('save_shop', args);
    }
    resetShopForm();
    showMessage(success, requestId ? 'Request added as a partner shop. The request is now linked and cannot be converted twice.' : 'Shop saved successfully.');
    await refreshAdmin();
  } catch (error) {
    showMessage(errorBox, friendlyError(error));
  } finally {
    submit.disabled = false;
    const currentEditing = Boolean(shopForm.elements.shop_id.value);
    const currentRequest = Boolean(shopForm.elements.request_id.value);
    submit.textContent = currentRequest ? 'Add shop securely →' : currentEditing ? 'Save changes →' : 'Save shop →';
  }
});

document.querySelector('#generate-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = document.querySelector('#generate-submit');
  const errorBox = document.querySelector('#generate-error');
  hideMessage(errorBox);
  const count = Number(new FormData(form).get('count'));
  submit.disabled = true;
  submit.textContent = 'Saving unique cards…';
  try {
    const cards = await callRpc('generate_cards', { p_count: count });
    const batch = Array.isArray(cards) ? cards : [];
    await renderPrintBatch(batch);
    printPanel.classList.remove('hidden');
    printPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await refreshAdmin();
  } catch (error) {
    showMessage(errorBox, friendlyError(error));
  } finally {
    submit.disabled = false;
    submit.textContent = 'Generate card batch →';
  }
});

async function ensureQrLibrary() {
  if (window.QRCode) return;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('QR printing library could not load. Check the internet connection and retry.'));
    document.head.append(script);
  });
}

async function renderPrintBatch(cards) {
  await ensureQrLibrary();
  const batch = document.querySelector('#print-batch');
  batch.replaceChildren();
  cards.forEach(card => {
    const article = make('article', 'print-card');
    const header = make('div', 'print-card-header');
    header.append(make('span', 'print-monogram', 'C'), make('strong', '', 'cashcodes'), make('span', '', 'LOCAL MEMBERSHIP'));
    const message = make('div', 'print-card-message');
    message.append(document.createTextNode('GOOD THINGS '));
    message.append(make('strong', '', 'RIGHT AROUND'));
    message.append(document.createElement('br'));
    message.append(document.createTextNode('THE CORNER.'));
    const number = make('div', 'print-card-number', card.card_number || `AC-${String(card.id).padStart(4, '0')}`);
    const qr = make('div', 'print-card-qr');
    qr.setAttribute('aria-label', `QR for card ${card.card_number || card.id}`);
    const glow = make('span', 'print-card-glow');
    article.append(header, message, number, qr, glow);
    batch.append(article);
    const url = new URL('./v.html', location.href);
    url.searchParams.set('c', card.code);
    new window.QRCode(qr, {
      text: url.href,
      width: 240,
      height: 240,
      colorDark: '#111111',
      colorLight: '#ffffff',
      correctLevel: window.QRCode.CorrectLevel.M
    });
  });
}

document.querySelector('#print-button').addEventListener('click', () => window.print());
document.querySelector('#close-print').addEventListener('click', () => printPanel.classList.add('hidden'));

if (supabase) {
  supabase.auth.getSession().then(({ data }) => {
    if (data.session) loadAdmin();
  });
} else {
  showMessage(loginError, friendlyError('not configured'));
}
