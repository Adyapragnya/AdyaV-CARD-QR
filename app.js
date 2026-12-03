'use strict';

const byId = (id) => document.getElementById(id);
const limits = { first: 60, last: 60, title: 100, company: 120, phone: 35, email: 160,
  website: 200, address: 240, services: 200, description: 300 };
const keys = Object.keys(limits);
const storageKey = 'adyavcard.library.v1';
const encoder = new TextEncoder();
const fullName = (card) => [card.first, card.last].filter(Boolean).join(' ');
const escapeValue = (value) => value.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

function validateCard(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid card.');
  const card = Object.fromEntries(keys.map((key) => {
    const raw = Object.hasOwn(input, key) ? input[key] : '';
    if (typeof raw !== 'string') throw new Error('Check the ' + key + ' field.');
    const value = key === 'description' ? raw.replace(/\r\n?/g, '\n') : raw;
    const controlCheck = key === 'description' ? value.replaceAll('\n', '') : value;
    if (value.length > limits[key] || /[\x00-\x1f\x7f]/.test(controlCheck)) {
      throw new Error('Check the ' + key + ' field.');
    }
    return [key, value.trim()];
  }));
  if (!card.first) throw new Error('Enter a first name.');
  if (card.website && !/^https?:\/\/[^\s]+$/i.test(card.website)) {
    throw new Error('Enter a website starting with https:// or http://.');
  }
  if (card.email && !/^[^\s@]+@[^\s@]+$/.test(card.email)) throw new Error('Enter a valid email address.');
  return card;
}

function foldLine(line) {
  let bytes = 0;
  let result = '';
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += character;
    bytes += size;
  }
  return result;
}

function vCard(card, fold = true) {
  const lines = [
    'BEGIN:VCARD', 'VERSION:3.0',
    'N:' + [card.last, card.first, '', '', ''].map(escapeValue).join(';'),
    'FN:' + escapeValue(fullName(card)),
  ];
  const fields = { title: 'TITLE', company: 'ORG', phone: 'TEL;TYPE=WORK,VOICE',
    email: 'EMAIL;TYPE=WORK,INTERNET', website: 'URL' };
  for (const [field, property] of Object.entries(fields)) {
    if (card[field]) lines.push(property + ':' + escapeValue(card[field]));
  }
  if (card.address) lines.push('ADR;TYPE=WORK:;;' + escapeValue(card.address) + ';;;;');
  const note = [card.services, card.description].filter(Boolean).join('\n\n');
  if (note) lines.push('NOTE:' + escapeValue(note));
  lines.push('END:VCARD');
  return (fold ? lines.map(foldLine) : lines).join('\r\n') + '\r\n';
}

function downloadBlob(content, mime, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  clickDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function clickDownload(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

function filenameFor(card) {
  return fullName(card).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'contact';
}

function hostedUrl(card) {
  const url = new URL(location.href);
  url.search = '';
  const compact = Object.fromEntries(Object.entries(card).filter(([, value]) => value));
  url.hash = 'card=' + btoa(String.fromCharCode(...encoder.encode(JSON.stringify(compact))))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return url.href;
}

function showRecipient() {
  byId('editor').hidden = true;
  byId('recipient').hidden = false;
  byId('recipient-name').textContent = 'Contact card';
  byId('recipient-role').textContent = '';
  byId('recipient-services').textContent = '';
  const link = byId('recipient-save');
  link.hidden = true;
  link.onclick = null;
  try {
    const payload = location.hash.slice(6);
    if (!/^[\w-]{1,12000}$/.test(payload)) throw new Error('Invalid link.');
    const decoded = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
    const card = validateCard(JSON.parse(new TextDecoder('utf-8', { fatal: true })
      .decode(Uint8Array.from(decoded, (letter) => letter.charCodeAt(0)))));
    byId('recipient-name').textContent = fullName(card);
    byId('recipient-role').textContent = [card.title, card.company].filter(Boolean).join(' · ');
    byId('recipient-services').textContent = card.services;
    byId('recipient-description').textContent = card.description;
    byId('description-section').hidden = !card.description;
    byId('recipient-hint').textContent = 'If your phone downloads a file, open the .vcf file to import the contact.';
    link.href = '#';
    link.onclick = (event) => {
      event.preventDefault();
      downloadBlob(vCard(card), 'text/vcard;charset=utf-8', filenameFor(card) + '.vcf');
    };
    link.hidden = false;
  } catch {
    byId('recipient-hint').textContent = 'This contact link is invalid. Ask the sender for a fresh QR.';
  }
}

function drawQr(canvas, payload) {
  qrcode.stringToBytes = (value) => Array.from(encoder.encode(value));
  const code = qrcode(0, 'M');
  code.addData(payload, 'Byte');
  code.make();
  const size = code.getModuleCount();
  const quietZone = 4;
  const scale = Math.max(1, Math.floor(1200 / (size + quietZone * 2)));
  canvas.width = canvas.height = (size + quietZone * 2) * scale;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000';
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (code.isDark(row, col)) context.fillRect((col + quietZone) * scale, (row + quietZone) * scale, scale, scale);
    }
  }
}

function readLibrary(raw) {
  const backup = JSON.parse(raw);
  if (backup?.version !== 1 || !Array.isArray(backup.cards) || backup.cards.length > 1000) {
    throw new Error('Choose a valid AdyaVCard JSON backup with up to 1,000 cards.');
  }
  return backup.cards.map(validateCard);
}

function startEditor() {
  const form = byId('fields');
  const library = byId('library');
  const canvas = byId('qr');
  const mode = byId('mode');
  const status = byId('status');
  const libraryStatus = byId('library-status');
  const hostedPreview = byId('hosted-preview');
  const file = byId('file');
  let cards = [];
  let active = -1;
  let generated = null;
  byId('editor').hidden = false;

  const hostedOption = mode.querySelector('[value="hosted"]');
  hostedOption.disabled = location.protocol !== 'https:' ||
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  function updateMode() {
    byId('mode-help').textContent = mode.value === 'hosted'
      ? 'The contact page displays the description and lets visitors save the contact.'
      : 'The description goes in the contact’s Notes field. Some scanner previews leave Notes out. Open Contacts after saving to check.';
  }

  function resetOutput() {
    generated = null;
    canvas.hidden = true;
    byId('generated-description').hidden = true;
    hostedPreview.hidden = true;
    hostedPreview.removeAttribute('href');
    byId('png').disabled = byId('vcf').disabled = true;
    status.textContent = '';
  }

  function refreshLibrary() {
    library.replaceChildren(new Option(cards.length ? 'Choose a saved card' : 'No saved cards', '-1'));
    cards.forEach((card, index) => {
      library.add(new Option([fullName(card), card.company].filter(Boolean).join(' · '), String(index)));
    });
    library.value = String(active);
  }

  function fill(card, index = -1) {
    active = index;
    for (const key of keys) form.elements.namedItem(key).value = card?.[key] ?? '';
    refreshLibrary();
    resetOutput();
  }

  function storeLibrary(next) {
    cards = next;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, cards }));
      return true;
    } catch {
      return false;
    }
  }

  function currentCard() {
    return validateCard(Object.fromEntries(new FormData(form)));
  }

  try {
    const data = localStorage.getItem(storageKey);
    if (data) cards = readLibrary(data);
  } catch {
    libraryStatus.textContent = 'The browser library could not be loaded. You can import a JSON backup.';
  }
  refreshLibrary();
  updateMode();

  form.addEventListener('input', resetOutput);
  mode.addEventListener('change', () => {
    updateMode();
    resetOutput();
  });
  byId('new-card').addEventListener('click', () => {
    fill(null);
    form.elements.namedItem('first').focus();
  });
  library.addEventListener('change', () => {
    const index = Number(library.value);
    fill(cards[index], index);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    resetOutput();
    try {
      const card = currentCard();
      const pageUrl = mode.value === 'hosted' ? hostedUrl(card) : null;
      try {
        drawQr(canvas, pageUrl ?? vCard(card, false));
      } catch {
        throw new Error('The QR could not be generated. Try shortening the contact details.');
      }
      generated = card;
      canvas.hidden = false;
      byId('generated-description-text').textContent = card.description || 'No description entered.';
      byId('generated-description').hidden = false;
      if (pageUrl) {
        hostedPreview.href = pageUrl;
        hostedPreview.hidden = false;
      }
      byId('png').disabled = byId('vcf').disabled = false;
      status.textContent = 'QR ready for ' + fullName(card) + '.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  byId('save-card').addEventListener('click', () => {
    if (!form.reportValidity()) return;
    try {
      const card = currentCard();
      const next = cards.slice();
      if (active < 0) {
        if (cards.length >= 1000) throw new Error('The library limit is 1,000 cards.');
        active = next.length;
      }
      next[active] = card;
      const stored = storeLibrary(next);
      refreshLibrary();
      status.textContent = stored ? 'Card saved to this browser.' : 'Card saved for this session. Export JSON before leaving.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  byId('png').addEventListener('click', () => {
    if (generated) clickDownload(canvas.toDataURL('image/png'), filenameFor(generated) + '-qr.png');
  });
  byId('vcf').addEventListener('click', () => {
    if (generated) downloadBlob(vCard(generated), 'text/vcard;charset=utf-8', filenameFor(generated) + '.vcf');
  });
  byId('export').addEventListener('click', () => {
    downloadBlob(JSON.stringify({ version: 1, cards }, null, 2) + '\n', 'application/json', 'adyavcard-library.json');
    libraryStatus.textContent = 'JSON export started.';
  });
  byId('import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const selected = file.files[0];
    if (!selected) return;
    try {
      if (selected.size > 6_000_000) throw new Error('Choose a JSON file under 6 MB.');
      const imported = readLibrary(await selected.text());
      const merged = new Map(cards.map((card) => [JSON.stringify(card), card]));
      imported.forEach((card) => merged.set(JSON.stringify(card), card));
      if (merged.size > 1000) throw new Error('This import would exceed 1,000 saved cards.');
      const stored = storeLibrary([...merged.values()]);
      fill(imported[0] ?? cards[active], imported.length ? cards.indexOf(merged.get(JSON.stringify(imported[0]))) : active);
      libraryStatus.textContent = stored ? 'JSON imported into the library.' : 'Imported for this session. Export JSON before leaving.';
    } catch (error) {
      libraryStatus.textContent = 'Import failed. ' + error.message;
    } finally {
      file.value = '';
    }
  });
}

if (location.hash.startsWith('#card=')) {
  showRecipient();
} else {
  startEditor();
}
window.addEventListener('hashchange', () => location.reload());
