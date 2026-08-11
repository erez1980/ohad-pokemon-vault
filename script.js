'use strict';

const API_URL = 'https://api.pokemontcg.io/v2/cards';
const PAGE_SIZE = 20;

const els = {
  form: document.querySelector('#searchForm'),
  input: document.querySelector('#searchInput'),
  type: document.querySelector('#typeFilter'),
  rarity: document.querySelector('#rarityFilter'),
  reset: document.querySelector('#resetBtn'),
  grid: document.querySelector('#cardGrid'),
  status: document.querySelector('#status'),
  meta: document.querySelector('#resultsMeta'),
  title: document.querySelector('#resultsTitle'),
  loadMore: document.querySelector('#loadMoreBtn'),
  modal: document.querySelector('#cardModal'),
  modalContent: document.querySelector('#modalContent'),
  modalClose: document.querySelector('#modalClose'),
  toast: document.querySelector('#toast'),
  surprise: document.querySelector('#surpriseBtn')
};

const hebrewNames = {
  'פיקאצ׳ו': 'Pikachu', 'פיקאצו': 'Pikachu', 'פיקאצ\'ו': 'Pikachu',
  'צ׳אריזרד': 'Charizard', 'צאריזרד': 'Charizard', 'צ׳ריזרד': 'Charizard',
  'מיו': 'Mew', 'מיוטו': 'Mewtwo', 'איווי': 'Eevee', 'לוקאריו': 'Lucario',
  'בלבזור': 'Bulbasaur', 'צ׳רמנדר': 'Charmander', 'צרמנדר': 'Charmander',
  'סקווירטל': 'Squirtle', 'גרנינג׳ה': 'Greninja', 'גרנינגה': 'Greninja',
  'גנגאר': 'Gengar', 'סנורלקס': 'Snorlax', 'ראיקווזה': 'Rayquaza',
  'דרגונייט': 'Dragonite', 'גרידוס': 'Gyarados', 'ג׳יגליפאף': 'Jigglypuff'
};

const typeLabels = {
  Fire: '🔥 אש', Water: '💧 מים', Lightning: '⚡ חשמל', Grass: '🌿 עשב',
  Psychic: '🔮 על־חושי', Fighting: '🥊 לחימה', Darkness: '🌙 אופל',
  Metal: '⚙️ מתכת', Dragon: '🐉 דרקון', Colorless: '⭐ חסר צבע', Fairy: '🧚 פיה'
};

let state = { page: 1, total: 0, cards: [], loading: false, controller: null, lastFocus: null };

const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
}[char]));

function normalizedSearch(raw) {
  const clean = raw.trim();
  if (!clean) return '';
  return hebrewNames[clean] || clean.replace(/[^a-zA-Z0-9À-ÿ.'’\- ]/g, '').trim();
}

function buildQuery() {
  const parts = [];
  const name = normalizedSearch(els.input.value);
  if (name) parts.push(`name:\"${name.replace(/["*:\\]/g, '')}\"`);
  if (els.type.value) parts.push(`types:\"${els.type.value}\"`);
  if (els.rarity.value) parts.push(`rarity:\"${els.rarity.value}\"`);
  if (!parts.length) parts.push('name:\"Pikachu\"');
  return parts.join(' ');
}

function getMarket(card) {
  const entries = [];
  const prices = card.tcgplayer?.prices || {};
  for (const [variant, data] of Object.entries(prices)) {
    const amount = data?.market ?? data?.mid;
    if (Number.isFinite(amount) && amount > 0) entries.push({ amount, currency: 'USD', source: `TCGplayer · ${variant}` });
  }
  if (entries.length) {
    const preferred = entries.find(item => /holofoil/i.test(item.source)) || entries[0];
    return { ...preferred, url: card.tcgplayer?.url };
  }
  const cm = card.cardmarket?.prices;
  const euro = cm?.averageSellPrice ?? cm?.trendPrice;
  if (Number.isFinite(euro) && euro > 0) return { amount: euro, currency: 'EUR', source: 'Cardmarket', url: card.cardmarket?.url };
  return null;
}

function money(market) {
  if (!market) return 'לא זמין';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: market.currency, maximumFractionDigits: 2 }).format(market.amount);
}

function rarityClass(rarity = '') {
  if (/secret|ultra|hyper|illustration/i.test(rarity)) return 'legendary';
  if (/rare/i.test(rarity)) return 'rare';
  return 'standard';
}

function cardTemplate(card) {
  const market = getMarket(card);
  const image = card.images?.small || card.images?.large || '';
  const types = (card.types || []).map(type => typeLabels[type] || type).join(' · ') || 'קלף מאמן';
  return `
    <button class="pokemon-card ${rarityClass(card.rarity)}" type="button" data-card-id="${escapeHtml(card.id)}" aria-label="פתיחת פרטים על ${escapeHtml(card.name)}">
      <div class="card-image-wrap">
        <span class="rarity-tag">${escapeHtml(card.rarity || 'נדירות לא ידועה')}</span>
        <img src="${escapeHtml(image)}" alt="קלף ${escapeHtml(card.name)}" loading="lazy" width="245" height="342">
      </div>
      <div class="card-info">
        <div class="card-title-row"><h3 dir="ltr">${escapeHtml(card.name)}</h3>${card.hp ? `<span class="hp">HP ${escapeHtml(card.hp)}</span>` : ''}</div>
        <p class="card-set">${escapeHtml(card.set?.name || 'סדרה לא ידועה')} · #${escapeHtml(card.number || '—')}</p>
        <div class="card-bottom"><span class="type-chip">${escapeHtml(types)}</span><span class="price-mini">${market ? `≈ ${money(market)}` : 'מחיר לא זמין'}</span></div>
      </div>
    </button>`;
}

function setStatus(kind, message) {
  els.status.hidden = false;
  if (kind === 'loading') {
    els.status.innerHTML = `<span class="loader-ball" aria-hidden="true"></span><p>${escapeHtml(message)}</p>`;
  } else if (kind === 'error') {
    els.status.innerHTML = `<div class="empty-icon">⚠️</div><h3>אופס, החיבור השתבש</h3><p>${escapeHtml(message)}</p><button class="retry" type="button">נסו שוב</button>`;
    els.status.querySelector('.retry').addEventListener('click', () => search(false));
  } else {
    els.status.innerHTML = `<div class="empty-icon">🔍</div><h3>לא מצאנו קלפים</h3><p>${escapeHtml(message)}</p>`;
  }
}

async function fetchWithRetry(url, options, attempts = 2) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, options);
      if (response.ok || response.status < 500) return response;
      lastError = new Error(`שגיאת שרת (${response.status})`);
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      lastError = error;
    }
    if (attempt < attempts - 1) await new Promise(resolve => setTimeout(resolve, 650));
  }
  throw lastError;
}

async function search(append = false) {
  if (state.loading) state.controller?.abort();
  state.controller = new AbortController();
  state.loading = true;
  if (!append) {
    state.page = 1;
    state.cards = [];
    els.grid.innerHTML = '';
    els.loadMore.hidden = true;
  }
  setStatus('loading', append ? 'מביאים עוד קלפים לכספת...' : 'מחפשים בקטלוג הקלפים...');

  const params = new URLSearchParams({ q: buildQuery(), page: state.page, pageSize: PAGE_SIZE, orderBy: '-set.releaseDate' });
  try {
    const response = await fetchWithRetry(`${API_URL}?${params}`, { signal: state.controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`שגיאת שרת (${response.status})`);
    const payload = await response.json();
    const cards = Array.isArray(payload.data) ? payload.data : [];
    state.total = Number(payload.totalCount) || cards.length;
    state.cards.push(...cards);

    if (!cards.length && !append) {
      setStatus('empty', 'נסו שם באנגלית, או בחרו סוג אחר. אפשר גם לנסות Pikachu!');
      els.title.textContent = 'לא נמצאו תוצאות';
      els.meta.textContent = 'החיפוש מתבצע בקטלוג החי של Pokémon TCG API.';
      return;
    }

    els.status.hidden = true;
    els.grid.insertAdjacentHTML('beforeend', cards.map(cardTemplate).join(''));
    const shown = state.cards.length;
    els.title.textContent = els.input.value.trim() ? `תוצאות עבור „${els.input.value.trim()}”` : 'קלפי Pikachu מומלצים';
    els.meta.textContent = `מציגים ${shown} מתוך ${state.total.toLocaleString('he-IL')} תוצאות בקטלוג`;
    els.loadMore.hidden = shown >= state.total || cards.length < PAGE_SIZE;
  } catch (error) {
    if (error.name === 'AbortError') return;
    setStatus('error', 'בדקו שיש אינטרנט ונסו שוב בעוד רגע.');
    els.meta.textContent = 'לא הצלחנו להתחבר כרגע ל־Pokémon TCG API.';
  } finally {
    state.loading = false;
  }
}

function modalTemplate(card) {
  const market = getMarket(card);
  const attacks = (card.attacks || []).map(attack => `
    <div class="attack"><b><span>${escapeHtml(attack.name)}</span><span>${escapeHtml(attack.damage || '—')}</span></b>
    ${attack.text ? `<p>${escapeHtml(attack.text)}</p>` : ''}</div>`).join('');
  const types = (card.types || []).map(type => typeLabels[type] || type).join(' · ') || 'ללא סוג';
  const marketLink = market?.url ? `<a class="api-link" href="${escapeHtml(market.url)}" target="_blank" rel="noopener noreferrer">למקור נתוני השוק ↗</a>` : '';
  return `<div class="modal-layout">
    <div class="modal-visual"><img src="${escapeHtml(card.images?.large || card.images?.small || '')}" alt="קלף ${escapeHtml(card.name)}"></div>
    <div class="modal-details">
      <span class="kicker">${escapeHtml(card.rarity || 'נדירות לא ידועה')}</span>
      <h2 id="modalTitle" dir="ltr">${escapeHtml(card.name)}</h2>
      <p class="modal-sub">${escapeHtml(card.set?.name || 'סדרה לא ידועה')} · קלף #${escapeHtml(card.number || '—')}</p>
      <div class="stats">
        <div class="stat"><small>HP</small><b>${escapeHtml(card.hp || '—')}</b></div>
        <div class="stat"><small>סוג</small><b>${escapeHtml(types)}</b></div>
        <div class="stat"><small>אמן/ית</small><b>${escapeHtml(card.artist || '—')}</b></div>
      </div>
      <section class="attacks"><h3>⚔️ מתקפות</h3>${attacks || '<p>אין מידע על מתקפות בקלף הזה.</p>'}</section>
      <section class="market"><h3>💰 הערכת מחיר</h3>
        <div class="price-box">${market ? `<strong>≈ ${money(market)}</strong><small>הערכת נתוני שוק מ־${escapeHtml(market.source)}. המחיר בפועל תלוי במצב הקלף, גרסה, דירוג וביקוש.</small>` : '<strong>לא זמין כרגע</strong><small>לכרטיס הזה לא התקבלו נתוני שוק מה־API.</small>'}</div>
        ${marketLink}
      </section>
    </div>
  </div>`;
}

function openCard(id) {
  const card = state.cards.find(item => item.id === id);
  if (!card) return;
  state.lastFocus = document.activeElement;
  els.modalContent.innerHTML = modalTemplate(card);
  if (typeof els.modal.showModal === 'function') els.modal.showModal();
  else els.modal.setAttribute('open', '');
  els.modalClose.focus();
}

function closeModal() {
  els.modal.close();
  state.lastFocus?.focus();
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove('show'), 2600);
}

function surprise() {
  const colors = ['#ffd83d', '#ef3e4d', '#45d8ff', '#7ee081', '#8f6cff'];
  for (let i = 0; i < 45; i += 1) {
    const piece = document.createElement('i');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * .7}s`;
    piece.style.transform = `rotate(${Math.random() * 180}deg)`;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 3300);
  }
  showToast('אוהד, אתה מאמן אגדי! ⚡');
}

els.form.addEventListener('submit', event => { event.preventDefault(); search(false); document.querySelector('#results').scrollIntoView({ behavior: 'smooth' }); });
els.type.addEventListener('change', () => search(false));
els.rarity.addEventListener('change', () => search(false));
els.reset.addEventListener('click', () => { els.form.reset(); search(false); });
els.loadMore.addEventListener('click', () => { state.page += 1; search(true); });
els.grid.addEventListener('click', event => { const card = event.target.closest('[data-card-id]'); if (card) openCard(card.dataset.cardId); });
els.modalClose.addEventListener('click', closeModal);
els.modal.addEventListener('click', event => { if (event.target === els.modal) closeModal(); });
els.surprise.addEventListener('click', surprise);
document.querySelectorAll('[data-search]').forEach(button => button.addEventListener('click', () => { els.input.value = button.dataset.search; search(false); document.querySelector('#results').scrollIntoView({ behavior: 'smooth' }); }));

window.addEventListener('load', () => {
  setTimeout(() => document.querySelector('#splash')?.classList.add('hide'), 1450);
  search(false);
});
