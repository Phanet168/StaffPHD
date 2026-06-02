// 1) After deploying Google Apps Script Web App, paste URL here.
const API_URL = 'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE';

// 2) Telegram bot username, without @. Example: my_staff_update_bot
// In BotFather, link the bot domain to your GitHub Pages domain before using Telegram Login.
const TELEGRAM_BOT_USERNAME = 'PUT_YOUR_TELEGRAM_BOT_USERNAME_HERE';

let sessionToken = localStorage.getItem('staff_update_token') || '';
let editableHeaders = [];
let currentStaff = null;
let selectedPhotoDataUrl = '';
let currentTelegramUser = null;

const loginCard = document.getElementById('loginCard');
const profileCard = document.getElementById('profileCard');
const loginForm = document.getElementById('loginForm');
const updateForm = document.getElementById('updateForm');
const loginMsg = document.getElementById('loginMsg');
const updateMsg = document.getElementById('updateMsg');
const telegramMsg = document.getElementById('telegramMsg');
const telegramWidget = document.getElementById('telegramWidget');
const linkTelegramBtn = document.getElementById('linkTelegramBtn');
const readonlyBox = document.getElementById('readonlyBox');
const editableFields = document.getElementById('editableFields');
const staffName = document.getElementById('staffName');
const staffInfo = document.getElementById('staffInfo');
const photoInput = document.getElementById('photoInput');
const photoPreview = document.getElementById('photoPreview');
const logoutBtn = document.getElementById('logoutBtn');

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setMsg(loginMsg, 'កំពុងចូលប្រព័ន្ធ...', '');

  try {
    const res = await apiPost({
      action: 'login',
      staffCode: document.getElementById('staffCode').value,
      pin: document.getElementById('pin').value,
      dob: document.getElementById('dob').value
    });

    if (!res.ok) throw new Error(res.message || 'Login failed');
    setSessionAndRender(res);
    setMsg(loginMsg, '', '');
  } catch (err) {
    setMsg(loginMsg, err.message, 'err');
  }
});

linkTelegramBtn.addEventListener('click', async () => {
  if (!currentTelegramUser) {
    setMsg(telegramMsg, 'សូមចុច Login with Telegram ជាមុនសិន។', 'err');
    return;
  }

  setMsg(telegramMsg, 'កំពុងភ្ជាប់ Telegram ជាមួយអត្តលេខ...', '');

  try {
    const res = await apiPost({
      action: 'linkTelegram',
      telegramUser: currentTelegramUser,
      staffCode: document.getElementById('staffCode').value,
      pin: document.getElementById('pin').value,
      dob: document.getElementById('dob').value
    });

    if (!res.ok) throw new Error(res.message || 'Telegram link failed');
    setSessionAndRender(res);
    setMsg(telegramMsg, res.message || 'បានភ្ជាប់ Telegram រួចរាល់។', 'ok');
  } catch (err) {
    setMsg(telegramMsg, err.message, 'err');
  }
});

updateForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setMsg(updateMsg, 'កំពុងរក្សាទុក...', '');

  const fields = {};
  editableHeaders.forEach(header => {
    const el = document.querySelector(`[data-field="${cssEscape(header)}"]`);
    if (el) fields[header] = el.value;
  });

  try {
    const res = await apiPost({
      action: 'updateMyData',
      token: sessionToken,
      fields,
      photoDataUrl: selectedPhotoDataUrl
    });

    if (!res.ok) throw new Error(res.message || 'Save failed');
    selectedPhotoDataUrl = '';
    photoInput.value = '';
    currentStaff = res.staff;
    editableHeaders = res.editableHeaders || editableHeaders;
    renderStaff();
    setMsg(updateMsg, res.message || 'រក្សាទុករួចរាល់', 'ok');
  } catch (err) {
    setMsg(updateMsg, err.message, 'err');
  }
});

photoInput.addEventListener('change', async () => {
  const file = photoInput.files && photoInput.files[0];
  selectedPhotoDataUrl = '';
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    setMsg(updateMsg, 'សូមជ្រើសរើសតែ file រូបភាព។', 'err');
    photoInput.value = '';
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    setMsg(updateMsg, 'ទំហំរូបថតធំពេក។ សូមប្រើរូបតិចជាង 2MB។', 'err');
    photoInput.value = '';
    return;
  }

  selectedPhotoDataUrl = await fileToDataUrl(file);
  photoPreview.src = selectedPhotoDataUrl;
  photoPreview.classList.remove('hidden');
});

logoutBtn.addEventListener('click', () => {
  localStorage.removeItem('staff_update_token');
  sessionToken = '';
  currentStaff = null;
  selectedPhotoDataUrl = '';
  currentTelegramUser = null;
  profileCard.classList.add('hidden');
  loginCard.classList.remove('hidden');
});

// Telegram Login Widget calls this function after successful Telegram authorization.
window.onTelegramAuth = async function onTelegramAuth(user) {
  currentTelegramUser = user;
  linkTelegramBtn.disabled = false;

  const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || user.id;
  setMsg(telegramMsg, `បានទទួល Telegram: ${displayName}។ កំពុងពិនិត្យមើលថាបានភ្ជាប់រួចឬនៅ...`, '');

  try {
    const res = await apiPost({ action: 'loginByTelegram', telegramUser: user });

    if (res.ok) {
      setSessionAndRender(res);
      setMsg(telegramMsg, res.message || 'ចូលតាម Telegram បានជោគជ័យ។', 'ok');
      return;
    }

    if (res.code === 'TELEGRAM_NOT_LINKED') {
      setMsg(telegramMsg, res.message, 'err');
      return;
    }

    throw new Error(res.message || 'Telegram login failed');
  } catch (err) {
    setMsg(telegramMsg, err.message, 'err');
  }
};

function initTelegramLoginWidget() {
  if (!telegramWidget) return;

  if (!TELEGRAM_BOT_USERNAME || TELEGRAM_BOT_USERNAME.includes('PUT_')) {
    telegramWidget.innerHTML = '<span class="hint">បើចង់ប្រើ Telegram Login សូមកំណត់ TELEGRAM_BOT_USERNAME ក្នុង app.js។</span>';
    linkTelegramBtn.disabled = true;
    return;
  }

  telegramWidget.innerHTML = '';
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  script.setAttribute('data-telegram-login', TELEGRAM_BOT_USERNAME);
  script.setAttribute('data-size', 'large');
  script.setAttribute('data-userpic', 'false');
  script.setAttribute('data-request-access', 'write');
  script.setAttribute('data-onauth', 'onTelegramAuth(user)');
  telegramWidget.appendChild(script);
}

async function apiPost(payload) {
  if (!API_URL || API_URL.includes('PASTE_YOUR')) {
    throw new Error('សូមកំណត់ API_URL ក្នុង app.js ជាមុនសិន។');
  }

  const response = await fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
    redirect: 'follow'
  });
  return await response.json();
}

function setSessionAndRender(res) {
  sessionToken = res.token;
  localStorage.setItem('staff_update_token', sessionToken);
  editableHeaders = res.editableHeaders || [];
  currentStaff = res.staff;
  renderStaff();
}

function renderStaff() {
  const readonly = currentStaff?.readonly || {};
  const editable = currentStaff?.editable || {};

  staffName.textContent = readonly['គោត្តនាម និងនាម'] || 'ទិន្នន័យបុគ្គលិក';
  staffInfo.textContent = [readonly['អត្តលេខ'], readonly['តួនាទី'], readonly['អង្គភាព']]
    .filter(Boolean).join(' • ');

  readonlyBox.innerHTML = Object.entries(readonly)
    .filter(([k]) => !['PhotoURL', 'TelegramPhotoURL'].includes(k))
    .map(([k, v]) => `<div class="readonly-item"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`)
    .join('');

  editableFields.innerHTML = editableHeaders.map(header => {
    const value = editable[header] || '';
    const type = guessInputType(header, value);
    if (isLongText(header)) {
      return `<label>${escapeHtml(header)}<textarea data-field="${escapeHtml(header)}">${escapeHtml(value)}</textarea></label>`;
    }
    return `<label>${escapeHtml(header)}<input data-field="${escapeHtml(header)}" type="${type}" value="${escapeHtml(value)}" /></label>`;
  }).join('');

  const photoUrl = readonly['PhotoURL'] || '';
  if (photoUrl && !selectedPhotoDataUrl) {
    photoPreview.src = photoUrl;
    photoPreview.classList.remove('hidden');
  } else if (!selectedPhotoDataUrl) {
    photoPreview.classList.add('hidden');
  }

  loginCard.classList.add('hidden');
  profileCard.classList.remove('hidden');
}

function guessInputType(header, value) {
  if (String(header).includes('ថ្ងៃ') && /^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date';
  if (String(header).includes('អ៊ីមែល')) return 'email';
  if (String(header).includes('ទូរស័ព្ទ')) return 'tel';
  return 'text';
}

function isLongText(header) {
  return String(header).includes('អាសយដ្ឋាន') || String(header).includes('កំណត់សម្គាល់');
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function setMsg(el, text, type) {
  el.textContent = text || '';
  el.className = 'message' + (type ? ` ${type}` : '');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function cssEscape(value) {
  if (window.CSS && CSS.escape) return CSS.escape(value);
  return String(value).replaceAll('"', '\\"');
}

(async function init() {
  initTelegramLoginWidget();

  if (!sessionToken || !API_URL || API_URL.includes('PASTE_YOUR')) return;
  try {
    const res = await apiPost({ action: 'getMyData', token: sessionToken });
    if (res.ok) {
      currentStaff = res.staff;
      editableHeaders = res.editableHeaders || [];
      renderStaff();
    }
  } catch (_) {
    localStorage.removeItem('staff_update_token');
  }
})();
