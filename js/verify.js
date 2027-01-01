import { supabase, callRpc, adminSignedIn, friendlyError, formatDate, setText } from './supabase.js';

const statusPanel = document.querySelector('#card-status');
const statusSymbol = document.querySelector('#status-symbol');
const statusKicker = document.querySelector('#status-kicker');
const statusTitle = document.querySelector('#status-title');
const statusCopy = document.querySelector('#status-copy');
const memberSummary = document.querySelector('#member-summary');
const expirySummary = document.querySelector('#expiry-summary');
const activationForm = document.querySelector('#activate-form');
const activationError = document.querySelector('#activate-error');
const code = (new URLSearchParams(location.search).get('c') || '').trim().toUpperCase();

function setStatus(type, kicker, title, copy) {
  statusPanel.classList.remove('status-pending', 'status-valid', 'status-expired', 'status-invalid', 'status-inactive');
  statusPanel.classList.add(`status-${type}`);
  setText(statusKicker, kicker);
  setText(statusTitle, title);
  setText(statusCopy, copy);
  setText(statusSymbol, type === 'valid' ? '✓' : type === 'pending' ? '…' : '!');
}

function showMember(card) {
  setText(document.querySelector('#member-name'), card.member_name, 'CashCodes member');
  setText(document.querySelector('#member-expiry'), formatDate(card.expiry));
  memberSummary.classList.remove('hidden');
  expirySummary.classList.remove('hidden');
}

async function showBlankCard() {
  setStatus('inactive', 'MEMBERSHIP INACTIVE', 'Card not active.', 'Ask the CashCodes team to activate this card before it can be used.');
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session || !await adminSignedIn()) return;
  setText(statusTitle, 'Ready to activate.');
  setText(statusCopy, 'Complete the form below to start this member’s one-year membership.');
  activationForm.classList.remove('hidden');
}

async function loadCard() {
  if (!/^[0-9A-F]{16}$/.test(code)) {
    setStatus('invalid', 'CARD NOT FOUND', 'Card not found.', 'Check the QR code or ask the CashCodes team for help.');
    return;
  }
  try {
    const card = await callRpc('get_card', { p_code: code });
    if (!card?.found) {
      setStatus('invalid', 'CARD NOT FOUND', 'Card not found.', 'This code is not in the CashCodes system.');
      return;
    }
    if (card.status === 'inactive') {
      await showBlankCard();
      return;
    }
    showMember(card);
    if (card.status === 'valid') {
      setStatus('valid', 'VALID MEMBERSHIP', 'VALID', 'This CashCodes membership is active.');
      return;
    }
    if (card.status === 'expired') {
      setStatus('expired', 'MEMBERSHIP EXPIRED', 'Expired.', 'This membership is no longer valid for shop offers.');
      return;
    }
    setStatus('invalid', 'CARD NOT FOUND', 'Card not found.', 'Check the QR code or ask the CashCodes team for help.');
  } catch (error) {
    setStatus('invalid', 'CHECK UNAVAILABLE', 'We could not check this card.', friendlyError(error));
  }
}

activationForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = document.querySelector('#activate-submit');
  const form = new FormData(activationForm);
  submit.disabled = true;
  submit.textContent = 'Activating…';
  activationError.textContent = '';
  activationError.classList.add('hidden');
  try {
    await callRpc('activate_card', {
      p_code: code,
      p_name: String(form.get('name') || '').trim(),
      p_phone: String(form.get('phone') || '').trim(),
      p_birth_month: form.get('birth_month') ? Number(form.get('birth_month')) : null,
      p_whatsapp_ok: Boolean(form.get('whatsapp_ok'))
    });
    activationForm.classList.add('hidden');
    await loadCard();
  } catch (error) {
    activationError.textContent = friendlyError(error);
    activationError.classList.remove('hidden');
  } finally {
    submit.disabled = false;
    submit.textContent = 'Activate membership →';
  }
});

loadCard();
