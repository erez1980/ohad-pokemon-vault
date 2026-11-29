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
  surprise: document.querySelector('#surpriseBtn'),
  theme: document.querySelector('#themeBtn'),
  install: document.querySelector('#installBtn'),
  photo: document.querySelector('#cardPhoto'),
  preview: document.querySelector('#photoPreview'),
  photoPlaceholder: document.querySelector('#cameraPlaceholder'),
  ocrProgress: document.querySelector('#ocrProgress'),
  cameraConfirm: document.querySelector('#cameraConfirm'),
  recognizedName: document.querySelector('#recognizedName'),
  confirmRecognition: document.querySelector('#confirmRecognition'),
  photoReset: document.querySelector('#photoReset'),
  themeColor: document.querySelector('#themeColor')
  ,collectionBtn: document.querySelector('#collectionBtn'), wishlistBtn: document.querySelector('#wishlistBtn'),
  collectionCount: document.querySelector('#collectionCount'), wishlistCount: document.querySelector('#wishlistCount'),
  collectionDialog: document.querySelector('#collectionDialog'), wishlistDialog: document.querySelector('#wishlistDialog'),
  collectionList: document.querySelector('#collectionList'), wishlistList: document.querySelector('#wishlistList'),
  collectionSummary: document.querySelector('#collectionSummary'), candidateArea: document.querySelector('#candidateArea'),
  candidateStrip: document.querySelector('#candidateStrip'), challengeCard: document.querySelector('#challengeCard'),
  challengeScore: document.querySelector('#challengeScore')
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

const rarityLabels = {
  Common: 'נפוץ', Uncommon: 'לא נפוץ', Rare: 'נדיר', 'Rare Holo': 'נדיר הולוגרפי',
  'Rare Ultra': 'אולטרה נדיר', 'Rare Secret': 'נדיר סודי',
  'Illustration Rare': 'איור נדיר', 'Special Illustration Rare': 'איור מיוחד נדיר',
  'Hyper Rare': 'הייפר נדיר', Promo: 'קלף קידום', 'Amazing Rare': 'נדיר מדהים',
  'Radiant Rare': 'נדיר זוהר', 'Rare Rainbow': 'נדיר קשת', 'Rare Shiny': 'נדיר נוצץ',
  'Rare Shining': 'נדיר זוהר', 'Rare ACE': 'נדיר אייס', 'Double Rare': 'נדיר כפול'
};

function rarityHebrew(rarity) {
  if (!rarity) return 'נדירות לא ידועה';
  return rarityLabels[rarity] || rarity.replace(/Rare/gi, 'נדיר').replace(/Holo/gi, 'הולוגרפי').replace(/Ultra/gi, 'אולטרה').replace(/Secret/gi, 'סודי');
}

let state = { page: 1, total: 0, cards: [], loading: false, controller: null, lastFocus: null };

const STORAGE = { collection: 'ohad-collection-v1', wishlist: 'ohad-wishlist-v1', challenge: 'ohad-daily-challenge-v1' };
const safeRead = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
let collection = safeRead(STORAGE.collection, []);
let wishlist = safeRead(STORAGE.wishlist, []);
const persist = () => { localStorage.setItem(STORAGE.collection, JSON.stringify(collection)); localStorage.setItem(STORAGE.wishlist, JSON.stringify(wishlist)); };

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

function compactCard(card) {
  const market = getMarket(card);
  return { id: card.id, name: card.name, image: card.images?.small || card.images?.large || '', set: card.set?.name || 'סדרה לא ידועה', number: card.number || '—', rarity: card.rarity || '', price: market?.amount || null, currency: market?.currency || '', condition: 'טוב', quantity: 1, dex: Array.isArray(card.nationalPokedexNumbers) ? card.nationalPokedexNumbers : [] };
}
function findSaved(list, id) { return list.find(item => item.id === id); }
function updateSavedUI() {
  els.collectionCount.textContent = collection.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  els.wishlistCount.textContent = wishlist.length;
  renderCollection(); renderWishlist();
}
function addToCollection(card) {
  const existing = findSaved(collection, card.id);
  if (existing) { existing.quantity += 1; if (!existing.dex?.length && card.nationalPokedexNumbers) existing.dex = card.nationalPokedexNumbers; }
  else collection.push(compactCard(card));
  persist(); updateSavedUI(); showToast(existing ? 'נוספה עוד עותק לאוסף 🎒' : 'הקלף נוסף לאוסף! 🎒');
}
function toggleWishlist(card) {
  const index = wishlist.findIndex(item => item.id === card.id);
  if (index >= 0) { wishlist.splice(index, 1); showToast('הוסר מרשימת המשאלות'); }
  else { wishlist.push({ ...compactCard(card), target: '', targetCurrency: getMarket(card)?.currency || 'USD' }); showToast('נוסף לרשימת המשאלות ⭐'); }
  persist(); updateSavedUI();
}
function renderCollection() {
  if (!els.collectionList) return;
  const total = collection.reduce((sum, item) => sum + item.quantity, 0);
  els.collectionSummary.textContent = total ? `${total} קלפים ב־${collection.length} סוגים שונים, נשמרים במכשיר הזה.` : 'עוד אין קלפים באוסף — פתחו קלף והוסיפו אותו.';
  els.collectionList.innerHTML = collection.length ? collection.map(item => `<article class="saved-card"><img src="${escapeHtml(item.image)}" alt=""><div><b dir="ltr">${escapeHtml(item.name)}</b><small>${escapeHtml(item.set)} · ${escapeHtml(rarityHebrew(item.rarity))}</small><label>מצב <select data-collection-condition="${escapeHtml(item.id)}"><option ${item.condition === 'חדש' ? 'selected' : ''}>חדש</option><option ${item.condition === 'טוב' ? 'selected' : ''}>טוב</option><option ${item.condition === 'משומש' ? 'selected' : ''}>משומש</option></select></label></div><div class="quantity-controls"><button data-collection-change="${escapeHtml(item.id)}" data-delta="-1" aria-label="הסרת עותק">−</button><b>${item.quantity}</b><button data-collection-change="${escapeHtml(item.id)}" data-delta="1" aria-label="הוספת עותק">+</button></div>${goSectionTemplate(item)}</article>`).join('') : '<p class="empty-saved">התחילו לחפש והוסיפו את הקלף הראשון שלכם.</p>';
  collection.filter(item => goOpen.has(item.id)).forEach(item => refreshGoPanel(item));
}

/* ---------- Pokémon GO: CP & IV per collection item ---------- */
const GO_STATS = [['atk', 'התקפה'], ['def', 'הגנה'], ['sta', 'HP']];
const goOpen = new Set();
function getGo(item) {
  const go = item.go && typeof item.go === 'object' ? item.go : {};
  if (!item.go) { const guess = window.PogoCalc?.guessSpecies(item.name, item.dex); go.species = guess?.key || null; }
  go.level = PogoCalc.clampLevel(go.level ?? 20);
  for (const [stat] of GO_STATS) go[stat] = PogoCalc.clampIv(go[stat] ?? 0);
  const cp = Number(go.cp); go.cp = go.cp === null || go.cp === '' || !Number.isFinite(cp) ? null : Math.round(cp);
  item.go = go;
  return go;
}
function goMax(go) { return PogoCalc.calcCP(PogoCalc.getSpecies(go.species), go, go.level); }
function goSummary(item) {
  if (!item.go) return 'הוסיפו CP ו־IV';
  const go = getGo(item);
  return `${go.cp ? `CP ${go.cp} · ` : ''}IV ${PogoCalc.ivPercent(go)}% · רמה ${go.level}`;
}
function goSectionTemplate(item) {
  if (!window.PogoCalc) return '';
  const id = escapeHtml(item.id);
  const open = goOpen.has(item.id);
  return `<div class="go-section"><button class="go-toggle" type="button" data-go-toggle="${id}" aria-expanded="${open}"><span>📊 Pokémon GO</span><small data-go-summary>${escapeHtml(goSummary(item))}</small></button>${open ? goPanelTemplate(item) : ''}</div>`;
}
function goPanelTemplate(item) {
  const go = getGo(item); const id = escapeHtml(item.id); const sp = PogoCalc.getSpecies(go.species);
  const levelOptions = PogoCalc.levels.map(level => `<option value="${level}" ${level === go.level ? 'selected' : ''}>${level}</option>`).join('');
  const bars = GO_STATS.map(([stat, label]) => `<div class="iv-row"><span class="iv-name">${label}</span><button class="iv-step" type="button" data-go-step="${id}" data-stat="${stat}" data-delta="1" aria-label="הוספת ${label}">+</button><div class="iv-bar" dir="ltr" role="slider" tabindex="0" data-go-iv="${id}" data-stat="${stat}" aria-label="IV ${label}" aria-valuemin="0" aria-valuemax="15" aria-valuenow="${go[stat]}"><i></i><span class="iv-ticks"></span></div><button class="iv-step" type="button" data-go-step="${id}" data-stat="${stat}" data-delta="-1" aria-label="הורדת ${label}">−</button><b class="iv-num" data-iv-num="${stat}">${go[stat]}</b></div>`).join('');
  return `<div class="go-panel" data-go-panel="${id}">
    <label class="go-field">פוקימון <input type="text" list="goSpeciesList" dir="ltr" autocomplete="off" data-go-species="${id}" value="${escapeHtml(sp?.label || '')}" placeholder="בחרו פוקימון"></label>
    <label class="go-field">רמה (Level) <select data-go-level="${id}">${levelOptions}</select></label>
    <div class="iv-block"><div class="iv-head">IV <span>הקישו על הפס כדי לשנות (0 עד 15)</span></div>${bars}<p class="iv-summary" data-go-appraisal></p></div>
    <label class="go-field go-cp">CP <input type="number" inputmode="numeric" min="10" step="1" data-go-cp="${id}" value="${go.cp ?? ''}" placeholder="למשל 1500"></label>
    <p class="go-max" data-go-max></p>
    <p class="go-warning" data-go-warning role="alert" hidden></p>
  </div>`;
}
function goPanelFor(id) { return [...els.collectionList.querySelectorAll('[data-go-panel]')].find(panel => panel.dataset.goPanel === id); }
function goWarn(panel, message) { const box = panel.querySelector('[data-go-warning]'); box.textContent = message || ''; box.hidden = !message; }
/** Keeps CP at or below the real maximum. Returns a Hebrew message when it had to clamp. */
function goClamp(go, sp) {
  const max = goMax(go);
  if (max === null || go.cp === null || go.cp <= max) return '';
  const old = go.cp; go.cp = max;
  return `${old} CP זה יותר מדי! ל־${sp.label} ברמה ${go.level} עם IV ${go.atk}/${go.def}/${go.sta} המקסימום הוא ${max} CP, אז עדכנו ל־${max}.`;
}
function refreshGoPanel(item, message) {
  const panel = goPanelFor(item.id); if (!panel) return;
  const go = getGo(item); const sp = PogoCalc.getSpecies(go.species); const max = goMax(go);
  for (const [stat] of GO_STATS) {
    const bar = panel.querySelector(`.iv-bar[data-stat="${stat}"]`);
    bar.style.setProperty('--fill', `${go[stat] / 15 * 100}%`); bar.classList.toggle('full', go[stat] === 15); bar.setAttribute('aria-valuenow', go[stat]);
    panel.querySelector(`[data-iv-num="${stat}"]`).textContent = go[stat];
  }
  const appraisal = PogoCalc.appraisal(go);
  panel.querySelector('[data-go-appraisal]').innerHTML = `<b>${PogoCalc.ivPercent(go)}%</b> <span class="iv-stars ${appraisal.stars === 4 ? 'perfect' : ''}" aria-label="${appraisal.stars} כוכבים">${'★'.repeat(Math.min(appraisal.stars, 3))}${'☆'.repeat(3 - Math.min(appraisal.stars, 3))}</span> ${appraisal.text} · ${go.atk}/${go.def}/${go.sta}`;
  const cpInput = panel.querySelector('[data-go-cp]');
  const maxBox = panel.querySelector('[data-go-max]');
  if (max === null) {
    cpInput.removeAttribute('max');
    maxBox.textContent = 'לא זיהינו איזה פוקימון זה. בחרו פוקימון מהרשימה כדי לחשב את ה־CP המקסימלי.';
  } else {
    cpInput.max = max;
    maxBox.innerHTML = `CP מקסימלי ל־<span class="go-name" dir="ltr">${escapeHtml(sp.label)}</span> ברמה ${go.level} עם ה־IV האלה: <strong>${max}</strong> <button type="button" class="go-fill" data-go-fill="${escapeHtml(item.id)}">קבעו ל־${max}</button>`;
  }
  if (String(cpInput.value) !== String(go.cp ?? '') && document.activeElement !== cpInput) cpInput.value = go.cp ?? '';
  if (message !== undefined) goWarn(panel, message);
  const summary = panel.parentElement.querySelector('[data-go-summary]'); if (summary) summary.textContent = goSummary(item);
}
function goUpdate(id, change) {
  const item = findSaved(collection, id); if (!item) return;
  const go = getGo(item); change(go);
  const message = goClamp(go, PogoCalc.getSpecies(go.species));
  const panel = goPanelFor(id);
  if (panel && message) panel.querySelector('[data-go-cp]').value = go.cp;
  persist(); refreshGoPanel(item, message || '');
}
function ivFromPointer(bar, event) {
  const rect = bar.getBoundingClientRect();
  return PogoCalc.clampIv((event.clientX - rect.left) / rect.width * 15);
}
function setupGoList() {
  if (!window.PogoCalc || document.querySelector('#goSpeciesList')) return;
  const list = document.createElement('datalist'); list.id = 'goSpeciesList';
  list.innerHTML = PogoCalc.species.map(sp => `<option value="${escapeHtml(sp.label)}">#${sp.dex}</option>`).join('');
  document.body.append(list);
}
function renderWishlist() {
  if (!els.wishlistList) return;
  els.wishlistList.innerHTML = wishlist.length ? wishlist.map(item => {
    const target = Number(item.target); const reached = target > 0 && item.price && item.currency === item.targetCurrency && item.price <= target;
    return `<article class="saved-card wish-card ${reached ? 'target-hit' : ''}"><img src="${escapeHtml(item.image)}" alt=""><div><b dir="ltr">${escapeHtml(item.name)}</b><small>${escapeHtml(item.set)} · מחיר קטלוג: ${item.price ? money({ amount: item.price, currency: item.currency }) : 'לא זמין'}</small><label>יעד מחיר <span class="target-input"><input data-wishlist-target="${escapeHtml(item.id)}" type="number" min="0" step="0.01" inputmode="decimal" value="${escapeHtml(item.target)}" aria-label="מחיר יעד עבור ${escapeHtml(item.name)}"><select data-wishlist-currency="${escapeHtml(item.id)}"><option value="USD" ${item.targetCurrency === 'USD' ? 'selected' : ''}>USD</option><option value="EUR" ${item.targetCurrency === 'EUR' ? 'selected' : ''}>EUR</option></select></span></label>${reached ? '<strong class="target-message">🎯 המחיר הנוכחי שווה או נמוך מהיעד שלך</strong>' : ''}</div><button class="remove-saved" data-wishlist-remove="${escapeHtml(item.id)}" aria-label="הסרה מרשימת המשאלות">×</button></article>`;
  }).join('') : '<p class="empty-saved">אין משאלות עדיין. הוסיפו קלף מחלון הפרטים.</p>';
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
        <span class="rarity-tag">${escapeHtml(rarityHebrew(card.rarity))}</span>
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
  const saved = Boolean(findSaved(collection, card.id));
  const wished = Boolean(findSaved(wishlist, card.id));
  const attacks = (card.attacks || []).map(attack => `
    <div class="attack"><b><span>${escapeHtml(attack.name)}</span><span>${escapeHtml(attack.damage || '—')}</span></b>
    ${attack.text ? `<p>${escapeHtml(attack.text)}</p>` : ''}</div>`).join('');
  const types = (card.types || []).map(type => typeLabels[type] || type).join(' · ') || 'ללא סוג';
  const marketLink = market?.url ? `<a class="api-link" href="${escapeHtml(market.url)}" target="_blank" rel="noopener noreferrer">למקור נתוני השוק ↗</a>` : '';
  return `<div class="modal-layout">
    <div class="modal-visual"><img src="${escapeHtml(card.images?.large || card.images?.small || '')}" alt="קלף ${escapeHtml(card.name)}"></div>
    <div class="modal-details">
      <span class="kicker">${escapeHtml(rarityHebrew(card.rarity))}</span>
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
      <div class="save-actions"><button class="save-btn collection-save" data-add-collection="${escapeHtml(card.id)}" type="button">${saved ? '🎒 הוסיפו עוד עותק לאוסף' : '🎒 הוסיפו לאוסף שלי'}</button><button class="save-btn wish-save" data-toggle-wishlist="${escapeHtml(card.id)}" type="button">${wished ? '★ הסירו ממשאלות' : '☆ הוסיפו לרשימת משאלות'}</button></div>
    </div>
  </div>`;
}

function openCard(id) {
  const card = state.cards.find(item => item.id === id);
  if (!card) return;
  state.lastFocus = document.activeElement;
  els.modalContent.innerHTML = modalTemplate(card);
  els.modalContent.querySelector('[data-add-collection]')?.addEventListener('click', () => addToCollection(card));
  els.modalContent.querySelector('[data-toggle-wishlist]')?.addEventListener('click', event => { toggleWishlist(card); event.currentTarget.textContent = findSaved(wishlist, card.id) ? '★ הסירו ממשאלות' : '☆ הוסיפו לרשימת משאלות'; });
  if (typeof els.modal.showModal === 'function') els.modal.showModal();
  else els.modal.setAttribute('open', '');
  els.modalClose.focus();
}

async function showCandidates(rawName) {
  const name = normalizedSearch(rawName).replace(/["*:\\]/g, '').slice(0, 48);
  if (!name) return;
  els.candidateArea.hidden = false;
  els.candidateStrip.innerHTML = '<p class="candidate-loading">מחפשים התאמות אפשריות…</p>';
  try {
    const query = new URLSearchParams({ q: `name:"${name}"`, pageSize: '8', orderBy: '-set.releaseDate' });
    const response = await fetchWithRetry(`${API_URL}?${query}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('candidate request failed');
    const payload = await response.json();
    const candidates = Array.isArray(payload.data) ? payload.data : [];
    if (!candidates.length) { els.candidateStrip.innerHTML = '<p class="candidate-loading">לא נמצאו התאמות בטוחות. נסו לתקן את השם ולחפש שוב.</p>'; return; }
    candidates.forEach(card => { if (!state.cards.some(item => item.id === card.id)) state.cards.push(card); });
    els.candidateStrip.innerHTML = candidates.map(card => `<button class="candidate-card" type="button" data-candidate-id="${escapeHtml(card.id)}"><img src="${escapeHtml(card.images?.small || '')}" alt="קלף ${escapeHtml(card.name)}"><span dir="ltr">${escapeHtml(card.name)}</span><small>${escapeHtml(card.set?.name || '')}</small><em>${escapeHtml(rarityHebrew(card.rarity))}</em><b>זה הקלף שלי</b></button>`).join('');
  } catch (error) {
    els.candidateStrip.innerHTML = '<p class="candidate-loading">לא הצלחנו להביא התאמות כרגע. אפשר לחפש ידנית למעלה.</p>';
  }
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


function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  els.theme.setAttribute('aria-pressed', String(dark));
  els.theme.setAttribute('aria-label', dark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה');
  els.theme.textContent = dark ? '☀️ מצב בהיר' : '🌙 מצב כהה';
  els.themeColor?.setAttribute('content', dark ? '#070b20' : '#111a45');
}

function initializeTheme() {
  const saved = localStorage.getItem('ohad-theme');
  const preferred = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(saved || preferred);
}

function resetPhoto() {
  if (els.preview.src?.startsWith('blob:')) URL.revokeObjectURL(els.preview.src);
  els.photo.value = '';
  els.preview.removeAttribute('src');
  els.preview.hidden = true;
  els.photoPlaceholder.hidden = false;
  els.photoReset.hidden = true;
  els.cameraConfirm.hidden = true;
  els.recognizedName.value = '';
  els.ocrProgress.textContent = 'מוכנים לצילום';
}

function likelyPokemonName(text) {
  const ignored = /^(basic|stage|hp|ability|trainer|energy|weakness|resistance|retreat|rule|pokemon|pokémon|illus)/i;
  const lines = text.split(/\n+/).map(line => line.replace(/[^A-Za-zÀ-ÿ.'’ -]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const candidates = lines.map((line, index) => ({
    value: line.replace(/\b(VMAX|VSTAR|EX|GX|V|LV\.?X|BREAK)\b.*$/i, '').trim(), index
  })).filter(item => item.value.length >= 3 && item.value.length <= 28 && !ignored.test(item.value) && item.value.split(' ').length <= 3);
  candidates.sort((a, b) => a.index - b.index || a.value.length - b.value.length);
  return candidates[0]?.value || '';
}

async function recognizePhoto(file) {
  els.ocrProgress.textContent = 'קוראים את שם הקלף… זה עשוי לקחת כמה שניות';
  els.cameraConfirm.hidden = true;
  if (!window.Tesseract?.recognize) {
    els.ocrProgress.textContent = 'רכיב הזיהוי לא נטען. אפשר להקליד את השם ידנית כאן.';
    els.cameraConfirm.hidden = false;
    els.recognizedName.focus();
    return;
  }
  try {
    const result = await window.Tesseract.recognize(file, 'eng', {
      logger: progress => {
        if (progress.status === 'recognizing text') els.ocrProgress.textContent = `קוראים את הקלף… ${Math.round((progress.progress || 0) * 100)}%`;
      }
    });
    const name = normalizedSearch(likelyPokemonName(result.data?.text || ''));
    els.cameraConfirm.hidden = false;
    if (!name) {
      els.ocrProgress.textContent = 'לא הצלחנו לזהות שם בביטחון. הקלידו אותו ידנית באנגלית.';
      els.recognizedName.focus();
      return;
    }
    els.recognizedName.value = name;
    els.ocrProgress.textContent = `זוהה כנראה: ${name}. מציגים התאמות — בדקו ותקנו אם צריך.`;
    els.input.value = name;
    await Promise.all([search(false), showCandidates(name)]);
  } catch (error) {
    console.warn('זיהוי התמונה נכשל', error);
    els.ocrProgress.textContent = 'לא הצלחנו לקרוא את התמונה. נסו צילום ברור יותר או הקלידו שם ידנית.';
    els.cameraConfirm.hidden = false;
    els.recognizedName.focus();
  }
}

const dailyTrivia = [
  { question: 'איזה סוג הוא Pikachu?', answers: ['חשמל', 'מים', 'אש', 'עשב'], correct: 0, fact: 'Pikachu הוא פוקימון מסוג חשמל.' },
  { question: 'כמה HP יש ל־Bulbasaur הבסיסי במשחקי Pokémon הראשונים?', answers: ['45', '35', '55', '25'], correct: 0, fact: 'במשחקים הראשונים ל־Bulbasaur היו 45 HP בסיסיים.' },
  { question: 'איזה סוג הוא Charizard בדרך כלל במשחקי Pokémon?', answers: ['אש ומעופף', 'אש ומים', 'דרקון וחשמל', 'עשב ורעל'], correct: 0, fact: 'Charizard הוא אש ומעופף במשחקי הליבה; בקלפי TCG סוגו עשוי להשתנות.' },
  { question: 'מה מתפתח מ־Eevee?', answers: ['כמה התפתחויות שונות', 'רק Vaporeon', 'רק Pikachu', 'הוא לא מתפתח'], correct: 0, fact: 'ל־Eevee יש כמה התפתחויות שונות, כל אחת מסוג אחר.' },
  { question: 'איזו אבן עוזרת בדרך כלל ל־Pikachu להתפתח ל־Raichu?', answers: ['אבן רעם', 'אבן מים', 'אבן אש', 'אבן ירח'], correct: 0, fact: 'אבן רעם משמשת בדרך כלל להתפתחות של Pikachu ל־Raichu.' }
];
function localDateKey() { return new Date().toLocaleDateString('en-CA', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }); }
function hashText(text) { return [...text].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7); }
function renderChallenge() {
  const day = localDateKey(); const index = hashText(day) % dailyTrivia.length; const trivia = dailyTrivia[index];
  let progress = safeRead(STORAGE.challenge, { points: 0, streak: 0, lastDay: '', answered: {} });
  progress.answered ||= {};
  const answer = progress.answered[day];
  els.challengeScore.textContent = `⭐ ${progress.points || 0} נקודות · 🔥 רצף ${progress.streak || 0}`;
  els.challengeCard.innerHTML = `<p class="challenge-date">האתגר של ${new Intl.DateTimeFormat('he-IL', { dateStyle: 'long' }).format(new Date())}</p><h3>${trivia.question}</h3><div class="challenge-options">${trivia.answers.map((item, i) => `<button type="button" data-challenge-answer="${i}" ${answer !== undefined ? 'disabled' : ''}>${escapeHtml(item)}</button>`).join('')}</div><p class="challenge-feedback" id="challengeFeedback">${answer !== undefined ? (answer === trivia.correct ? `✅ מעולה! ${trivia.fact}` : `❌ לא הפעם. ${trivia.fact}`) : 'תשובה נכונה שווה נקודה אחת. חוזרים מחר לאתגר חדש!'}</p>`;
  els.challengeCard.querySelectorAll('[data-challenge-answer]').forEach(button => button.addEventListener('click', () => {
    const choice = Number(button.dataset.challengeAnswer); const correct = choice === trivia.correct;
    progress = safeRead(STORAGE.challenge, { points: 0, streak: 0, lastDay: '', answered: {} }); progress.answered ||= {};
    if (progress.answered[day] !== undefined) return;
    progress.points = (progress.points || 0) + (correct ? 1 : 0);
    progress.streak = correct ? (progress.lastDay === day ? progress.streak : (progress.streak || 0) + 1) : 0;
    progress.lastDay = day; progress.answered[day] = choice; localStorage.setItem(STORAGE.challenge, JSON.stringify(progress)); renderChallenge();
  }));
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  els.install.hidden = false;
});
window.addEventListener('appinstalled', () => { els.install.hidden = true; installPrompt = null; showToast('האפליקציה הותקנה בהצלחה! ⚡'); });

initializeTheme();
updateSavedUI();
renderChallenge();
els.theme.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('ohad-theme', next);
  applyTheme(next);
});
els.install.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  els.install.hidden = true;
});
els.photo.addEventListener('change', () => {
  const file = els.photo.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { showToast('בחרו קובץ תמונה בלבד'); resetPhoto(); return; }
  els.preview.src = URL.createObjectURL(file);
  els.preview.hidden = false;
  els.photoPlaceholder.hidden = true;
  els.photoReset.hidden = false;
  recognizePhoto(file);
});
els.photoReset.addEventListener('click', resetPhoto);
els.confirmRecognition.addEventListener('click', () => {
  const name = normalizedSearch(els.recognizedName.value);
  if (!name) { els.ocrProgress.textContent = 'הקלידו שם פוקימון כדי לחפש.'; els.recognizedName.focus(); return; }
  els.input.value = name;
  els.ocrProgress.textContent = `מחפשים התאמות עבור ${name}…`;
  search(false);
  showCandidates(name);
  document.querySelector('#results').scrollIntoView({ behavior: 'smooth' });
});
els.recognizedName.addEventListener('keydown', event => { if (event.key === 'Enter') els.confirmRecognition.click(); });

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('רישום מצב האפליקציה נכשל', error)));

els.form.addEventListener('submit', event => { event.preventDefault(); search(false); document.querySelector('#results').scrollIntoView({ behavior: 'smooth' }); });
els.type.addEventListener('change', () => search(false));
els.rarity.addEventListener('change', () => search(false));
els.reset.addEventListener('click', () => { els.form.reset(); search(false); });
els.loadMore.addEventListener('click', () => { state.page += 1; search(true); });
els.grid.addEventListener('click', event => { const card = event.target.closest('[data-card-id]'); if (card) openCard(card.dataset.cardId); });
els.candidateStrip.addEventListener('click', event => { const button = event.target.closest('[data-candidate-id]'); if (!button) return; openCard(button.dataset.candidateId); });
els.modalClose.addEventListener('click', closeModal);
els.modal.addEventListener('click', event => { if (event.target === els.modal) closeModal(); });
function openPanel(dialog) { dialog.showModal(); }
els.collectionBtn.addEventListener('click', () => openPanel(els.collectionDialog));
els.wishlistBtn.addEventListener('click', () => openPanel(els.wishlistDialog));
document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => document.querySelector(`#${button.dataset.closeDialog}`).close()));
[els.collectionDialog, els.wishlistDialog].forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); }));
els.collectionList.addEventListener('click', event => {
  const button = event.target.closest('[data-collection-change]'); if (!button) return;
  const index = collection.findIndex(item => item.id === button.dataset.collectionChange); if (index < 0) return;
  collection[index].quantity += Number(button.dataset.delta); if (collection[index].quantity <= 0) collection.splice(index, 1);
  persist(); updateSavedUI();
});
els.collectionList.addEventListener('change', event => { const select = event.target.closest('[data-collection-condition]'); if (!select) return; const item = findSaved(collection, select.dataset.collectionCondition); if (item) { item.condition = select.value; persist(); updateSavedUI(); } });
els.wishlistList.addEventListener('change', event => {
  const input = event.target.closest('[data-wishlist-target]'); const currency = event.target.closest('[data-wishlist-currency]'); const id = (input || currency)?.dataset.wishlistTarget || (input || currency)?.dataset.wishlistCurrency; const item = findSaved(wishlist, id); if (!item) return;
  if (input) item.target = input.value; if (currency) item.targetCurrency = currency.value; persist(); updateSavedUI();
});
els.wishlistList.addEventListener('click', event => { const button = event.target.closest('[data-wishlist-remove]'); if (!button) return; wishlist = wishlist.filter(item => item.id !== button.dataset.wishlistRemove); persist(); updateSavedUI(); });
els.surprise.addEventListener('click', surprise);
document.querySelectorAll('[data-search]').forEach(button => button.addEventListener('click', () => { els.input.value = button.dataset.search; search(false); document.querySelector('#results').scrollIntoView({ behavior: 'smooth' }); }));

window.addEventListener('load', () => {
  setTimeout(() => document.querySelector('#splash')?.classList.add('hide'), 2850);
  search(false);
});

setupGoList();
els.collectionList.addEventListener('click', event => {
  const toggle = event.target.closest('[data-go-toggle]');
  if (toggle) {
    const id = toggle.dataset.goToggle; const item = findSaved(collection, id); if (!item) return;
    if (goOpen.has(id)) goOpen.delete(id); else { goOpen.add(id); getGo(item); persist(); }
    renderCollection();
    els.collectionList.querySelector(`[data-go-toggle="${CSS.escape(id)}"]`)?.focus();
    return;
  }
  const step = event.target.closest('[data-go-step]');
  if (step) { goUpdate(step.dataset.goStep, go => { go[step.dataset.stat] = PogoCalc.clampIv(go[step.dataset.stat] + Number(step.dataset.delta)); }); return; }
  const fill = event.target.closest('[data-go-fill]');
  if (fill) goUpdate(fill.dataset.goFill, go => { go.cp = goMax(go); });
});
els.collectionList.addEventListener('pointerdown', event => {
  const bar = event.target.closest('[data-go-iv]'); if (!bar) return;
  event.preventDefault(); bar.setPointerCapture?.(event.pointerId); bar.focus({ preventScroll: true });
  const apply = ev => { const value = ivFromPointer(bar, ev); goUpdate(bar.dataset.goIv, go => { go[bar.dataset.stat] = value; }); };
  apply(event);
  const move = ev => apply(ev);
  const end = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', end); bar.removeEventListener('pointercancel', end); };
  bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
});
els.collectionList.addEventListener('keydown', event => {
  const bar = event.target.closest('[data-go-iv]'); if (!bar) return;
  const keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -15, End: 15, PageUp: 5, PageDown: -5 };
  if (!(event.key in keys)) return;
  event.preventDefault();
  goUpdate(bar.dataset.goIv, go => { go[bar.dataset.stat] = PogoCalc.clampIv(go[bar.dataset.stat] + keys[event.key]); });
});
els.collectionList.addEventListener('input', event => {
  const speciesInput = event.target.closest('[data-go-species]');
  if (speciesInput) { const sp = PogoCalc.findByLabel(speciesInput.value); if (sp) goUpdate(speciesInput.dataset.goSpecies, go => { go.species = sp.key; }); return; }
  const cp = event.target.closest('[data-go-cp]');
  if (cp) {
    const item = findSaved(collection, cp.dataset.goCp); if (!item) return;
    const go = getGo(item); const value = cp.value === '' ? null : Math.floor(Number(cp.value));
    go.cp = Number.isFinite(value) ? value : null;
    const message = goClamp(go, PogoCalc.getSpecies(go.species));
    if (message) cp.value = go.cp;
    persist(); refreshGoPanel(item, message);
  }
});
els.collectionList.addEventListener('change', event => {
  const cp = event.target.closest('[data-go-cp]');
  if (cp) {
    const item = findSaved(collection, cp.dataset.goCp); if (!item) return;
    const go = getGo(item);
    if (go.cp !== null && go.cp < 10) { go.cp = 10; cp.value = 10; persist(); refreshGoPanel(item, 'ה־CP הכי נמוך במשחק הוא 10, אז עדכנו ל־10.'); }
    return;
  }
  const level = event.target.closest('[data-go-level]');
  if (level) { goUpdate(level.dataset.goLevel, go => { go.level = PogoCalc.clampLevel(level.value); }); return; }
  const speciesInput = event.target.closest('[data-go-species]');
  if (speciesInput) {
    const sp = PogoCalc.findByLabel(speciesInput.value);
    const item = findSaved(collection, speciesInput.dataset.goSpecies); if (!item) return;
    if (!sp) { const panel = goPanelFor(item.id); goWarn(panel, 'לא מצאנו פוקימון בשם הזה. בחרו שם מהרשימה (באנגלית).'); return; }
    goUpdate(item.id, go => { go.species = sp.key; });
  }
});
