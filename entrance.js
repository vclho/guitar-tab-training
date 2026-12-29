// The entrance to the web version. The key in the private link (after the #) and the password together decrypt app.bin,
// which holds the whole app. Without both, nothing on the web can be read. lock/build.mjs makes the encrypted files.

const $ = (id) => document.getElementById(id);
const gate = $('gate');
const password = $('password');
const passwordNote = $('passwordNote');

const utf8 = new TextEncoder();
const linkKey = location.hash.slice(1);
const isLinkKey = (text) => /^[\w-]{43}$/.test(text);

async function download(path, cache) {
  try {
    const response = await fetch(path, { cache });
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
  } catch (_) {}
  throw new Error('下載唔到，請檢查網絡再試。');
}

// An encrypted file starts with a 12-byte nonce. Its own path is part of the seal, so files cannot be swapped.
const decrypt = (key, path, bytes) =>
  crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: utf8.encode(path) },
    key,
    bytes.subarray(12)
  );

/** The app, or null if the link or the password is wrong. The numbers must match lock/build.mjs. */
async function unlock() {
  const secret = utf8.encode(`${linkKey}\n${password.value}`);
  const file = await download('app.bin', 'no-cache');
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: file.subarray(0, 16), iterations: 650000 },
    await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const app = await decrypt(key, 'app.bin', file.subarray(16)).catch(() => null);
  return app && JSON.parse(new TextDecoder().decode(app));
}

/** Puts the app in place of the entrance, on the same page. */
async function start({ title, styles, body, script, scores, scoreKey }) {
  const rawKey = Uint8Array.from(atob(scoreKey), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const opened = new Map();

  // src/app.js opens score pictures and PDFs through this. One that fails is fetched again the next time.
  window.openScoreFile = (path) => {
    if (!opened.has(path)) {
      const { file, type } = scores[path];
      const url = download(file, 'force-cache')
        .then((bytes) => decrypt(key, file, bytes))
        .then((bytes) => URL.createObjectURL(new Blob([bytes], { type })));
      url.catch(() => opened.delete(path));
      opened.set(path, url);
    }
    return opened.get(path);
  };

  const style = document.createElement('style');
  style.textContent = styles;
  document.title = title;
  document.querySelector('link[rel="stylesheet"]').replaceWith(style);
  document.body.innerHTML = body;
  window.scrollTo(0, 0);
  await import(URL.createObjectURL(new Blob([script], { type: 'text/javascript' })));
}

const strings = [...document.querySelectorAll('.strings i')].reverse(); // from the low E
const button = gate.querySelector('button');

function showDigits() {
  strings.forEach((string, i) => string.classList.toggle('typed', i < password.value.length));
}

function complain(form, text) {
  form.classList.add('wrong');
  form.querySelector('[role="alert"]').textContent = text;
}

password.addEventListener('input', () => {
  password.value = password.value.replace(/\D/g, '');
  passwordNote.textContent = '六位數字';
  gate.classList.remove('wrong');
  showDigits();
  if (password.value.length === 6) gate.requestSubmit();
});

gate.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (button.disabled) return;
  if (password.value.length < 6) {
    complain(gate, '密碼要有六位數字。');
    password.focus();
    return;
  }

  button.disabled = true;
  button.textContent = '正在解鎖…';
  try {
    const app = await unlock();
    if (app) return await start(app);
    complain(gate, '密碼或者專用連結唔啱，請再試。');
    password.value = '';
    showDigits();
    password.focus();
  } catch (error) {
    complain(gate, error.message);
    if (!gate.isConnected) document.body.replaceChildren(passwordNote); // the app itself did not start
  }
  button.disabled = false;
  button.textContent = '開始練習';
});

const missing = $('missing');
missing.addEventListener('submit', (e) => {
  e.preventDefault();
  const [address, key] = $('link').value.trim().split('#');
  if (address === location.origin + location.pathname && isLinkKey(key)) location.hash = key;
  else complain(missing, '唔係專用連結。要貼成條，包括 # 後面嗰段。');
});

// The same page with another key after the # does not load again by itself
window.addEventListener('hashchange', () => location.reload());

const screen = isLinkKey(linkKey) ? gate : missing;
screen.hidden = false;
// Ready to type at once, except on phones and tablets: there it takes a tap to bring up the keyboard
if (matchMedia('(hover: hover)').matches) screen.querySelector('input').focus();
