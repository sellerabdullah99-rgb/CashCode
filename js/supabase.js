import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.53.0/+esm';
import { CASHCODES_CONFIG } from './config.js';

const configured = CASHCODES_CONFIG.supabaseUrl.startsWith('https://')
  && !CASHCODES_CONFIG.supabaseUrl.includes('YOUR_')
  && !CASHCODES_CONFIG.supabaseAnonKey.includes('YOUR_');

export const supabase = configured
  ? createClient(CASHCODES_CONFIG.supabaseUrl, CASHCODES_CONFIG.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export function friendlyError(error) {
  const message = String(error?.original?.message || error?.originalMessage || error?.message || error || '');
  if (!supabase) return 'CashCodes is not connected yet. Add your Supabase project URL and public key in js/config.js.';
  if (/Invalid login credentials|invalid_credentials/i.test(message)) return 'Email or password is not correct.';
  if (/Email not confirmed/i.test(message)) return 'Confirm this email in Supabase before signing in.';
  if (/Admin access required|admin/i.test(message) && /access|required|permission/i.test(message)) {
    return 'This account is not set up as a CashCodes admin. Check the user ID in Supabase public.admins.';
  }
  if (/already been activated/i.test(message)) return 'This card has already been activated.';
  if (/already redeemed|already been used/i.test(message)) return 'This member has already redeemed at this shop today.';
  if (/bill and discount amounts/i.test(message)) return 'Enter valid non-negative bill and discount amounts in PKR.';
  if (/Member dashboard is not set up yet|Member dashboard access has not been set up|Member dashboard login is not set up/i.test(message)) return 'Dashboard access has not been set up for this card. Ask CashCodes admin for your PIN.';
  if (/Card code or PIN is incorrect|Member card code or PIN is incorrect|Member.*PIN is incorrect/i.test(message)) return 'Card code or dashboard PIN is incorrect. Check both and try again.';
  if (/Too many tries.*Dashboard access is locked for 15 minutes|Member dashboard.*locked for 15 minutes/i.test(message)) return 'Too many tries. Member dashboard access is locked for 15 minutes.';
  if (/Member sign-in expired|Member dashboard sign-in expired/i.test(message)) return 'Your dashboard session expired. Sign in again with your QR card and PIN.';
  if (/Activated member card not found|Activated card not found/i.test(message)) return 'No activated membership was found for that card code.';
  if (/Shop PIN is incorrect/i.test(message)) return 'Shop PIN is incorrect. Check the six-digit PIN and try again.';
  if (/Shop name or PIN/i.test(message)) return 'Shop name or PIN is incorrect.';
  if (/locked for 15 minutes/i.test(message)) return 'Too many tries. Shop access is locked for 15 minutes.';
  if (/Shop sign-in expired/i.test(message)) return 'Shop sign-in expired. Please sign in again.';
  if (/shop is paused/i.test(message)) return 'This shop is paused. Contact CashCodes admin.';
  if (/offer has ended/i.test(message)) return 'This shop’s offer has ended. Contact the shop for current details.';
  if (/camera access needs HTTPS/i.test(message)) return 'Camera access needs the secure CashCodes site. Enter the card code manually if needed.';
  if (/camera scanner could not load/i.test(message)) return 'Camera scanner could not load. Enter the code manually instead.';
  if (/camera|permission|notallowederror|notreadableerror|could not start video/i.test(message)) return 'Camera access is unavailable. Allow camera permission or enter the card code manually.';
  if (/not active yet|not activated/i.test(message)) return 'This card is not active yet.';
  if (/expired/i.test(message)) return 'This membership has expired.';
  if (/Card not found/i.test(message)) return 'Card not found. Check the code and try again.';
  if (/already been added as a shop/i.test(message)) return 'This request has already been added as a shop.';
  if (/duplicate key|shops_name_key/i.test(message)) return 'A shop with this exact name already exists.';
  if (/Could not find the function|function.*not found/i.test(message)) return 'CashCodes database setup is incomplete. Run sql/schema.sql in Supabase first.';
  if (/Failed to fetch|NetworkError|fetch/i.test(message)) return 'Could not connect. Check your internet and try again.';
  return 'Something went wrong. Please try again. If it continues, contact the CashCodes admin.';
}

export async function callRpc(name, args = {}) {
  if (!supabase) throw new Error(friendlyError('not configured'));
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const safe = new Error(friendlyError(error));
    safe.original = error;
    throw safe;
  }
  if (data && typeof data === 'object' && data.ok === false) {
    const originalMessage = data.error || 'Request could not be completed.';
    const safe = new Error(friendlyError(originalMessage));
    safe.originalMessage = originalMessage;
    throw safe;
  }
  return data;
}

export async function adminSignedIn() {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return false;
  try {
    return Boolean(await callRpc('is_admin'));
  } catch {
    return false;
  }
}

export function setText(element, value, fallback = '') {
  if (element) element.textContent = value == null || value === '' ? fallback : String(value);
}

export function formatDate(value) {
  if (!value) return 'No end date';
  const raw = String(value);
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw);
  return Number.isNaN(date.valueOf()) ? String(value) : new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric'
  }).format(date);
}
