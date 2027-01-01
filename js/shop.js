import { callRpc, friendlyError, formatDate, supabase } from './supabase.js';

const loginPanel = document.querySelector('#shop-login-panel');
const dashboard = document.querySelector('#shop-dashboard');
const loginForm = document.querySelector('#shop-login-form');
const loginError = document.querySelector('#shop-login-error');
const shopError = document.querySelector('#shop-error');
const resultPanel = document.querySelector('#redemption-member');
const redeemForm = document.querySelector('#redeem-form');
const redeemButton = document.querySelector('#redeem-button');
const redeemMessage = document.querySelector('#redeem-message');
let token = '';
let currentCode = '';
let scanner = null;
let storedInLocal = false;

function showError(element, message) {
  element.textContent = message;
  element.classList.remove('hidden');
}
function hideError(element) {
  element.textContent = '';
  element.classList.add('hidden');
}

function loadToken() {
  try {
    const remembered = localStorage.getItem('cashcodes_shop_token');
    if (remembered) {
      storedInLocal = true;
      return remembered;
    }
    storedInLocal = false;
    return sessionStorage.getItem('cashcodes_shop_token') || '';
  } catch {
    storedInLocal = false;
    return '';
  }
}

function saveToken(value, remember) {
  token = value;
  try {
    localStorage.removeItem('cashcodes_shop_token');
    sessionStorage.removeItem('cashcodes_shop_token');
    if (remember) {
      localStorage.setItem('cashcodes_shop_token', value);
      storedInLocal = true;
    } else {
      sessionStorage.setItem('cashcodes_shop_token', value);
      storedInLocal = false;
    }
  } catch {
    sessionStorage.setItem('cashcodes_shop_token', value);
    storedInLocal = false;
  }
}

function clearToken() {
  try {
    localStorage.removeItem('cashcodes_shop_token');
    sessionStorage.removeItem('cashcodes_shop_token');
  } catch { /* Browser storage may be disabled. */ }
  token = '';
  storedInLocal = false;
}

function renderShop(shop) {
  loginPanel.classList.add('hidden');
  dashboard.classList.remove('hidden');
  document.querySelector('#shop-title').textContent = shop.name;
  document.querySelector('#shop-offer').textContent = shop.offer || 'Contact CashCodes admin to add the current offer.';
  document.querySelector('#shop-offer-terms').textContent = shop.offer_terms || '';
  document.querySelector('#shop-offer-end').textContent = shop.offer_end ? `Offer ends ${formatDate(shop.offer_end)}` : 'No listed end date';
}

async function openDashboard(savedToken) {
  token = savedToken;
  try {
    const data = await callRpc('get_shop_dashboard', { p_token: token });
    renderShop(data.shop);
  } catch (error) {
    clearToken();
    dashboard.classList.add('hidden');
    loginPanel.classList.remove('hidden');
    if (savedToken) showError(loginError, friendlyError(error));
  }
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  hideError(loginError);
  const submit = document.querySelector('#shop-login-submit');
  const data = new FormData(loginForm);
  submit.disabled = true;
  submit.textContent = 'Checking PIN…';
  try {
    const result = await callRpc('shop_login', {
      p_shop_name: String(data.get('shop_name') || '').trim(),
      p_pin: String(data.get('pin') || '')
    });
    saveToken(result.token, Boolean(data.get('remember')));
    await openDashboard(result.token);
    if (!dashboard.classList.contains('hidden')) loginForm.reset();
  } catch (error) {
    showError(loginError, friendlyError(error));
  } finally {
    submit.disabled = false;
    submit.textContent = 'Sign in securely →';
  }
});

document.querySelector('#shop-logout').addEventListener('click', async () => {
  if (token) {
    try { await callRpc('shop_logout', { p_token: token }); } catch { /* Local sign-out must still work. */ }
  }
  clearToken();
  resultPanel.classList.add('hidden');
  redeemForm.classList.add('hidden');
  hideError(shopError);
  dashboard.classList.add('hidden');
  loginPanel.classList.remove('hidden');
});

function codeFromScan(rawValue) {
  try {
    const parsed = new URL(rawValue, location.href);
    const parameter = parsed.searchParams.get('c');
    if (parameter) return parameter.trim().toUpperCase();
  } catch { /* The QR may contain the code by itself. */ }
  const code = String(rawValue || '').trim().toUpperCase();
  return /^[0-9A-F]{16}$/.test(code) ? code : '';
}

async function checkCard(code) {
  hideError(shopError);
  currentCode = '';
  redeemForm.reset();
  redeemMessage.classList.add('hidden');
  resultPanel.classList.add('hidden');
  redeemForm.classList.add('hidden');
  if (!/^[0-9A-F]{16}$/.test(code)) {
    showError(shopError, 'Card not found. Scan again or enter the 16-character card code.');
    return;
  }
  try {
    const card = await callRpc('check_shop_card', { p_token: token, p_code: code });
    if (!card.found) throw new Error('Card not found. Check the code and try again.');
    if (card.status === 'inactive') throw new Error('This card is not active yet.');
    if (card.status === 'expired') throw new Error('This membership has expired.');
    currentCode = code;
    document.querySelector('#result-status').textContent = 'VALID MEMBERSHIP';
    document.querySelector('#result-name').textContent = card.member_name || 'CashCodes member';
    document.querySelector('#result-expiry').textContent = `Valid through ${formatDate(card.expiry)}. Member phone stays private.`;
    resultPanel.classList.remove('hidden');
    redeemForm.classList.remove('hidden');
  } catch (error) {
    showError(shopError, friendlyError(error));
    if (/sign-in expired/i.test(error.message)) {
      clearToken();
      dashboard.classList.add('hidden');
      loginPanel.classList.remove('hidden');
    }
  }
}

document.querySelector('#card-code-form').addEventListener('submit', async event => {
  event.preventDefault();
  const code = String(new FormData(event.currentTarget).get('code') || '').trim().toUpperCase();
  await checkCard(code);
});

redeemForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentCode || !token) return;
  const form = new FormData(redeemForm);
  const billAmount = Number(form.get('bill_amount'));
  const discountAmount = Number(form.get('discount_amount'));
  redeemButton.disabled = true;
  redeemButton.textContent = 'Recording visit…';
  redeemMessage.classList.add('hidden');
  try {
    const result = await callRpc('redeem_card', {
      p_token: token,
      p_code: currentCode,
      p_pin: String(form.get('pin') || ''),
      p_bill_amount: billAmount,
      p_discount_amount: discountAmount
    });
    redeemMessage.textContent = `${result.message} Receipt #${result.visit_id}. Shop: ${result.shop_name}. Card: ${result.card_number}. Offer: ${result.offer}. Bill: PKR ${result.bill_amount}. Discount: PKR ${result.discount_amount}. Recorded: ${formatDate(result.visit_date)}.`;
    redeemMessage.classList.remove('hidden');
    redeemForm.classList.add('hidden');
    redeemForm.reset();
    document.querySelector('#result-status').textContent = 'VISIT RECORDED';
    currentCode = '';
  } catch (error) {
    showError(shopError, friendlyError(error));
    if (/sign-in expired/i.test(error.message)) {
      clearToken();
      dashboard.classList.add('hidden');
      loginPanel.classList.remove('hidden');
    }
  } finally {
    redeemButton.disabled = false;
    redeemButton.textContent = 'Confirm discount →';
  }
});

async function loadScannerLibrary() {
  if (window.Html5Qrcode) return;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Camera scanner could not load. Enter the code manually instead.'));
    document.head.append(script);
  });
}

async function stopScanner() {
  if (scanner) {
    try { await scanner.stop(); } catch { /* It may already have stopped. */ }
    try { await scanner.clear(); } catch { /* Keep manual entry available. */ }
    scanner = null;
  }
  document.querySelector('#scanner-box').classList.add('hidden');
  document.querySelector('#start-scan').classList.remove('hidden');
}

document.querySelector('#start-scan').addEventListener('click', async () => {
  hideError(shopError);
  const button = document.querySelector('#start-scan');
  button.disabled = true;
  button.textContent = 'Opening camera…';
  try {
    if (!window.isSecureContext) throw new Error('Camera access needs HTTPS. Open the secure CashCodes site or enter the code manually.');
    await loadScannerLibrary();
    document.querySelector('#scanner-box').classList.remove('hidden');
    button.classList.add('hidden');
    scanner = new window.Html5Qrcode('qr-reader');
    await scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1.0 },
      async decodedText => {
        const code = codeFromScan(decodedText);
        if (!code) {
          showError(shopError, 'That QR is not a CashCodes membership card. Try another QR or enter the code.');
          return;
        }
        document.querySelector('[name="code"]').value = code;
        await stopScanner();
        await checkCard(code);
      },
      () => {}
    );
  } catch (error) {
    await stopScanner();
    showError(shopError, friendlyError(error));
  } finally {
    button.disabled = false;
    button.textContent = 'Open camera scanner ⌖';
  }
});

document.querySelector('#stop-scan').addEventListener('click', stopScanner);

if (!supabase) {
  showError(loginError, friendlyError('not configured'));
}
const existingToken = loadToken();
if (existingToken) openDashboard(existingToken);
