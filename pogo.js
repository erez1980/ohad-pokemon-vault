'use strict';
/* Pokémon GO CP / IV helpers. Data comes from data/pogo-data.js (window.POGO_DATA). */
(function (root) {
  const data = root.POGO_DATA || { cpm: [], species: [], minLevel: 1, maxLevel: 51 };
  const FORM_LABELS = {
    MEGA: 'Mega', MEGA_X: 'Mega X', MEGA_Y: 'Mega Y', PRIMAL: 'Primal', ALOLA: 'Alolan', GALARIAN: 'Galarian',
    HISUIAN: 'Hisuian', PALDEA: 'Paldean', A: 'Armored', ORIGIN: 'Origin', THERIAN: 'Therian'
  };
  const formLabel = form => FORM_LABELS[form] || form.toLowerCase().split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const species = data.species.map(([dex, name, form, atk, def, sta]) => ({
    key: form ? `${dex}-${form}` : String(dex), dex, name, form, atk, def, sta,
    label: form ? `${name} (${formLabel(form)})` : name
  }));
  const byKey = new Map(species.map(item => [item.key, item]));
  const byLabel = new Map(species.map(item => [item.label.toLowerCase(), item]));
  const squash = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9♀♂]/g, '');
  const baseByName = new Map();
  species.forEach(item => { if (!item.form && !baseByName.has(squash(item.name))) baseByName.set(squash(item.name), item); });

  const levels = [];
  for (let level = data.minLevel; level <= data.maxLevel; level += 0.5) levels.push(level);
  const clampLevel = level => {
    const value = Math.round(Number(level) * 2) / 2;
    if (!Number.isFinite(value)) return 20;
    return Math.min(data.maxLevel, Math.max(data.minLevel, value));
  };
  const cpmFor = level => data.cpm[Math.round((clampLevel(level) - data.minLevel) * 2)];
  const clampIv = value => Math.min(15, Math.max(0, Math.round(Number(value)) || 0));

  /** Official Pokémon GO formula: floor((A+a)·√(D+d)·√(S+s)·CPM² / 10), never below 10. */
  function calcCP(base, iv, level) {
    if (!base) return null;
    const cpm = cpmFor(level);
    const raw = (base.atk + clampIv(iv.atk)) * Math.sqrt(base.def + clampIv(iv.def)) * Math.sqrt(base.sta + clampIv(iv.sta)) * cpm * cpm / 10;
    return Math.max(10, Math.floor(raw));
  }
  const ivTotal = iv => clampIv(iv.atk) + clampIv(iv.def) + clampIv(iv.sta);
  const ivPercent = iv => Math.round(ivTotal(iv) / 45 * 1000) / 10;
  /** Same thresholds as the in-game appraisal (total out of 45). */
  function appraisal(iv) {
    const total = ivTotal(iv);
    if (total === 45) return { stars: 4, text: 'מושלם! 💯' };
    if (total >= 37) return { stars: 3, text: 'מדהים!' };
    if (total >= 30) return { stars: 2, text: 'חזק מאוד' };
    if (total >= 23) return { stars: 1, text: 'טוב' };
    return { stars: 0, text: 'רגיל' };
  }

  const REGIONAL = { alolan: 'ALOLA', galarian: 'GALARIAN', hisuian: 'HISUIAN', paldean: 'PALDEA' };
  const SUFFIX = /(\s*[-\s](ex|gx|v|vmax|vstar|v-union|break|lv\.?\s?x|prime|legend|star|δ|☆|◇|prism star|radiant|tera))+$/i;
  /** Best guess of the GO species for a TCG card name (and its national Pokédex numbers, when known). */
  function guessSpecies(cardName, dexNumbers) {
    let name = String(cardName || '').replace(/[’`]/g, "'").trim();
    if (!name) return null;
    name = name.split(/\s*&\s*/)[0];
    let wantForm = '';
    const megaMatch = name.match(/^(?:m|mega)\s+(.+?)(?:\s+([xy]))?(?:\s*-?\s*(?:ex|EX))?$/i);
    if (megaMatch) { name = megaMatch[1]; wantForm = megaMatch[2] ? `MEGA_${megaMatch[2].toUpperCase()}` : 'MEGA'; }
    name = name.replace(/^.*?'s\s+/i, '').replace(/^(radiant|dark|light|shining|primal|single strike|rapid strike|ice rider|shadow rider|origin forme?|ultra)\s+/i, '');
    const regional = name.match(/^(alolan|galarian|hisuian|paldean)\s+/i);
    if (regional) { wantForm = REGIONAL[regional[1].toLowerCase()]; name = name.slice(regional[0].length); }
    for (let i = 0; i < 4; i += 1) name = name.replace(SUFFIX, '').trim();
    name = name.replace(/\s+(x|y)$/i, (_, xy) => { if (wantForm === 'MEGA') wantForm = `MEGA_${xy.toUpperCase()}`; return ''; });
    let base = null;
    const dex = Array.isArray(dexNumbers) ? Number(dexNumbers[0]) : NaN;
    if (Number.isFinite(dex)) base = species.find(item => item.dex === dex && !item.form) || species.find(item => item.dex === dex);
    if (!base) base = baseByName.get(squash(name));
    if (!base) {
      const words = name.split(/\s+/);
      for (let n = words.length - 1; n > 0 && !base; n -= 1) base = baseByName.get(squash(words.slice(0, n).join(' '))) || baseByName.get(squash(words.slice(-n).join(' ')));
    }
    if (!base) return null;
    if (wantForm) return byKey.get(`${base.dex}-${wantForm}`) || (wantForm === 'MEGA' && byKey.get(`${base.dex}-MEGA_X`)) || base;
    return base;
  }

  root.PogoCalc = {
    species, levels, formLabel, clampLevel, clampIv, cpmFor, calcCP, ivTotal, ivPercent, appraisal, guessSpecies,
    getSpecies: key => byKey.get(String(key)) || null,
    findByLabel: label => byLabel.get(String(label || '').trim().toLowerCase()) || null,
    minLevel: data.minLevel, maxLevel: data.maxLevel
  };
})(typeof window !== 'undefined' ? window : globalThis);
