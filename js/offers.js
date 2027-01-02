import { supabase, friendlyError, formatDate } from './supabase.js';

const list = document.querySelector('#offers-list');
const empty = document.querySelector('#offers-empty');
const errorBox = document.querySelector('#offers-error');

function makeLink(text, href) {
  const link = document.createElement('a');
  link.textContent = text;
  link.href = href;
  if (href.startsWith('http')) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
  return link;
}

function offerCard(shop) {
  const card = document.createElement('article');
  card.className = 'offer-card';
  const icon = document.createElement('span');
  icon.className = 'offer-icon';
  icon.textContent = '✳';
  const content = document.createElement('div');
  const title = document.createElement('h2');
  title.textContent = shop.shop_name;
  const area = document.createElement('p');
  area.className = 'offer-area';
  area.textContent = [shop.category, shop.area].filter(Boolean).join(' · ') || 'CashCodes partner';
  const offer = document.createElement('p');
  offer.className = 'offer-highlight';
  offer.textContent = shop.offer;
  const terms = document.createElement('p');
  terms.className = 'offer-terms';
  terms.textContent = shop.offer_terms || 'Ask the shop for any offer conditions.';
  const until = document.createElement('p');
  until.className = 'offer-dates';
  until.textContent = shop.offer_end ? `Offer ends ${formatDate(shop.offer_end)}` : 'No listed end date';
  content.append(title, area, offer, terms, until);
  const actions = document.createElement('div');
  actions.className = 'offer-actions';
  if (shop.phone) actions.append(makeLink('Call shop', `tel:${shop.phone}`));
  if (shop.map_link) actions.append(makeLink('Directions ↗', shop.map_link));
  card.append(icon, content);
  if (actions.childElementCount) card.append(actions);
  return card;
}

async function load() {
  if (!supabase) {
    errorBox.textContent = friendlyError('not configured');
    errorBox.classList.remove('hidden');
    return;
  }
  try {
    const { data, error } = await supabase.from('public_offers').select('*').order('shop_name');
    if (error) throw error;
    list.replaceChildren(...(data || []).map(offerCard));
    empty.classList.toggle('hidden', Boolean(data?.length));
  } catch (error) {
    errorBox.textContent = friendlyError(error);
    errorBox.classList.remove('hidden');
  }
}

load();
