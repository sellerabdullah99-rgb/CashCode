import { supabase, friendlyError, setText } from './supabase.js';

const list = document.querySelector('#shop-directory');
const search = document.querySelector('#shop-search');
const categoryFilter = document.querySelector('#shop-category');
const areaFilter = document.querySelector('#shop-area');
const count = document.querySelector('#shops-count');
const empty = document.querySelector('#shops-empty');
const errorBox = document.querySelector('#shops-error');
let shops = [];

function makeLink(label, href, ariaLabel) {
  const link = document.createElement('a');
  link.textContent = label;
  link.href = href;
  if (ariaLabel) link.setAttribute('aria-label', ariaLabel);
  if (href.startsWith('https://') || href.startsWith('http://')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
}

function renderShop(shop) {
  const card = document.createElement('article');
  card.className = 'shop-card';
  const top = document.createElement('div');
  top.className = 'shop-card-top';
  const mark = document.createElement('span');
  mark.className = 'shop-avatar';
  mark.textContent = (shop.name || 'C').trim().charAt(0).toUpperCase();
  top.append(mark);
  if (shop.category) {
    const category = document.createElement('span');
    category.className = 'shop-category';
    category.textContent = shop.category;
    top.append(category);
  }
  const title = document.createElement('h2');
  title.textContent = shop.name;
  const meta = document.createElement('p');
  meta.className = 'shop-meta';
  meta.textContent = [shop.area, shop.category].filter(Boolean).join(' · ') || 'CashCodes partner';
  const address = document.createElement('p');
  address.className = 'shop-address';
  address.textContent = shop.address || 'Ask the shop for its address.';
  const offer = document.createElement('div');
  offer.className = 'shop-offer-callout';
  offer.textContent = shop.offer || 'Ask in store for the current offer.';
  const actions = document.createElement('div');
  actions.className = 'shop-card-actions';
  if (shop.phone) actions.append(makeLink('Call shop', `tel:${shop.phone}`, `Call ${shop.name}`));
  if (shop.map_link) actions.append(makeLink('Directions ↗', shop.map_link, `Directions to ${shop.name}`));
  if (!shop.phone && !shop.map_link) {
    const note = document.createElement('span');
    note.className = 'fineprint';
    note.textContent = 'Contact details coming soon.';
    actions.append(note);
  }
  card.append(top, title, meta, address, offer, actions);
  return card;
}

function populateFilter(select, values, defaultLabel) {
  const current = select.value;
  select.replaceChildren(new Option(defaultLabel, ''));
  values.filter(Boolean).sort((a, b) => a.localeCompare(b)).forEach(value => {
    select.add(new Option(value, value));
  });
  if (values.includes(current)) select.value = current;
}

function render() {
  const query = search.value.trim().toLocaleLowerCase();
  const category = categoryFilter.value;
  const area = areaFilter.value;
  const visible = shops.filter(shop => {
    const haystack = [shop.name, shop.address, shop.area, shop.category].join(' ').toLocaleLowerCase();
    return (!query || haystack.includes(query))
      && (!category || shop.category === category)
      && (!area || shop.area === area);
  });
  list.replaceChildren(...visible.map(renderShop));
  setText(count, `${visible.length} ${visible.length === 1 ? 'partner shop' : 'partner shops'}`);
  empty.classList.toggle('hidden', visible.length > 0);
}

async function load() {
  if (!supabase) {
    errorBox.textContent = friendlyError('not configured');
    errorBox.classList.remove('hidden');
    count.textContent = 'Directory unavailable';
    return;
  }
  try {
    const { data, error } = await supabase.from('public_shops').select('*').order('name');
    if (error) throw error;
    shops = data || [];
    populateFilter(categoryFilter, [...new Set(shops.map(shop => shop.category).filter(Boolean))], 'All categories');
    populateFilter(areaFilter, [...new Set(shops.map(shop => shop.area).filter(Boolean))], 'All areas');
    render();
  } catch (error) {
    errorBox.textContent = friendlyError(error);
    errorBox.classList.remove('hidden');
    count.textContent = 'Directory unavailable';
  }
}

[search, categoryFilter, areaFilter].forEach(control => control.addEventListener('input', render));
load();
