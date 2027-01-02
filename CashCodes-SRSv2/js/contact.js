import { callRpc, friendlyError } from './supabase.js';

const form = document.querySelector('#partner-form');
const submit = document.querySelector('#partner-submit');
const success = document.querySelector('#partner-success');
const errorBox = document.querySelector('#partner-error');

form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(form);
  success.classList.add('hidden');
  errorBox.classList.add('hidden');
  if (String(data.get('company_website') || '').trim()) return;
  submit.disabled = true;
  submit.textContent = 'Sending…';
  try {
    await callRpc('submit_partner_request', {
      p_shop_name: String(data.get('shop_name') || '').trim(),
      p_contact_name: String(data.get('contact_name') || '').trim(),
      p_email: String(data.get('email') || '').trim(),
      p_phone: String(data.get('phone') || '').trim(),
      p_message: String(data.get('message') || '').trim()
    });
    form.reset();
    success.textContent = 'Thanks — your partnership request has been sent for review.';
    success.classList.remove('hidden');
  } catch (error) {
    errorBox.textContent = friendlyError(error);
    errorBox.classList.remove('hidden');
  } finally {
    submit.disabled = false;
    submit.textContent = 'Send partnership request →';
  }
});
