'use strict';

/* ---------- 共享纯函数（core.js）与页面工具 ---------- */
const {
  pad2, isoDay, isIsoDate, isTime, localDate, dateLabel, formatShortDate, formatLocalDateTime,
  cleanLine, filterLastWeek, dailyAverages, formatTick, chartDomain,
  CONTEXT_ORDER, lastWeekRange, listContexts, filterReadings, moveItem,
  buildSummary, formatSummaryText, toCsv,
  SCOPES, MEMBER_STATUS_LABELS, effectiveMemberStatus, hasPermission, canAccessView,
  visibleReadings, visibleMeals, remindersForMember, createMemberInvitation
} = window.ChengTangCore;

const MEAL_TYPES = ['早餐', '午餐', '晚餐', '加餐'];
const PORTIONS = ['少', '适中', '多'];
const MAX_MEAL_ITEMS = 12;
const MAX_QUESTIONS = 30;
const VALID_VIEWS = ['overview', 'records', 'meals', 'family'];

const toNumber = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
};
const cleanNote = (value, max = 300) => (
  typeof value === 'string' ? value.trim().slice(0, max) : ''
);
const createId = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* ---------- 演示数据与本地存储键 ---------- */
const KEYS = {
  readings: 'chengTangReadings',
  meals: 'chengTangMeals',
  members: 'chengTangFamilyMembers',
  reminders: 'chengTangFamilyReminders',
  questions: 'chengTangQuestions',
  appointment: 'chengTangAppointment',
  session: 'chengTangDemoSession'
};

const initialReadings = [
  { id: 'r1', date: isoDay(0), time: '08:12', value: 8.1, context: '早餐后', note: '精神状态正常', followUp: false },
  { id: 'r2', date: isoDay(1), time: '20:36', value: 7.4, context: '晚餐后', note: '饭后散步 20 分钟', followUp: false },
  { id: 'r3', date: isoDay(2), time: '07:48', value: 6.8, context: '空腹', note: '', followUp: false },
  { id: 'r4', date: isoDay(3), time: '12:15', value: 9.1, context: '午餐后', note: '我想在复诊时讨论', followUp: true, followUpReason: '这周的午餐后读数想请医生一起看看' },
  { id: 'r5', date: isoDay(4), time: '08:04', value: 7.6, context: '早餐后', note: '', followUp: false },
  { id: 'r6', date: isoDay(5), time: '21:02', value: 8.4, context: '晚餐后', note: '睡前测量', followUp: false },
  { id: 'r7', date: isoDay(6), time: '07:55', value: 6.2, context: '空腹', note: '睡眠一般', followUp: false }
];
const initialMeals = [
  { id: 'm1', date: isoDay(0), time: '07:30', type: '早餐', name: '燕麦牛奶 · 水煮蛋', foods: '即食燕麦（适中）、牛奶（适中）、水煮蛋（适中）、香蕉（少）', items: [{ name: '即食燕麦', portion: '适中' }, { name: '牛奶', portion: '适中' }, { name: '水煮蛋', portion: '适中' }, { name: '香蕉', portion: '少' }], glucose: null, note: '早餐后 2 小时测量待补充', photo: false },
  { id: 'm2', date: isoDay(1), time: '12:20', type: '午餐', name: '杂粮饭 · 清蒸鱼', foods: '杂粮饭（适中）、清蒸鱼（适中）、西兰花（适中）', items: [{ name: '杂粮饭', portion: '适中' }, { name: '清蒸鱼', portion: '适中' }, { name: '西兰花', portion: '适中' }], glucose: 7.4, note: '餐后散步 20 分钟', photo: false },
  { id: 'm3', date: isoDay(2), time: '18:45', type: '晚餐', name: '番茄鸡蛋面', foods: '面条（适中）、番茄（适中）、鸡蛋（适中）、青菜（少）', items: [{ name: '面条', portion: '适中' }, { name: '番茄', portion: '适中' }, { name: '鸡蛋', portion: '适中' }, { name: '青菜', portion: '少' }], glucose: 8.0, note: '与家人一起用餐', photo: false },
  { id: 'm4', date: isoDay(3), time: '15:10', type: '加餐', name: '原味酸奶 · 杏仁', foods: '无糖酸奶（适中）、杏仁（少）', items: [{ name: '无糖酸奶', portion: '适中' }, { name: '杏仁', portion: '少' }], glucose: null, note: '餐后记录未填写', photo: false }
];
const DEFAULT_MEMBERS = [
  { id: 'self', name: '我（林女士）', relation: '本人' },
  { id: 'family-demo', name: '家人', relation: '协作成员', scope: 'reminder', status: 'active', invitedAt: '', inviteExpiresAt: '', respondedAt: '', revokedAt: '' }
];
const MEMBER_RELATIONS = ['协作成员', '家人', '伴侣', '子女', '其他照护者'];
const initialReminders = [
  { id: 'reminder-1', title: '补录今天的血糖记录', date: isoDay(), assignee: 'self', done: false },
  { id: 'reminder-2', title: '整理复诊时想讨论的问题', date: isoDay(-2), assignee: 'family-demo', done: false },
  { id: 'reminder-3', title: '回顾本周的记录', date: isoDay(), assignee: 'self', done: true }
];
const initialQuestions = [
  { id: 'q1', text: '这周的午餐后读数想请医生帮我一起看看' },
  { id: 'q2', text: '下次复查前需要提前准备什么？' }
];

/* ---------- 本地数据清洗：坏条目或坏缓存不阻断启动 ---------- */
function sanitizeReadings(raw) {
  return (Array.isArray(raw) ? raw : []).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const value = toNumber(item.value);
    const context = cleanLine(item.context, 20);
    if (!isIsoDate(item.date) || !isTime(item.time) || !context) return [];
    if (!Number.isFinite(value) || value < 0 || value > 80) return [];
    return [{
      id: cleanLine(item.id, 80) || createId('r'),
      date: item.date,
      time: item.time,
      value,
      context,
      note: cleanNote(item.note, 300),
      followUp: item.followUp === true,
      followUpReason: item.followUp === true ? cleanLine(item.followUpReason, 160) : '',
      source: item.source === 'proxy' ? 'proxy' : 'manual',
      recordedBy: item.source === 'proxy' ? cleanLine(item.recordedBy, 80) : '',
      recordedByName: item.source === 'proxy' ? cleanLine(item.recordedByName, 24) : ''
    }];
  });
}
function sanitizeMeals(raw) {
  return (Array.isArray(raw) ? raw : []).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const type = MEAL_TYPES.includes(item.type) ? item.type : '';
    const name = cleanLine(item.name, 60);
    if (!type || !name || !isIsoDate(item.date) || !isTime(item.time)) return [];
    const glucose = toNumber(item.glucose);
    return [{
      id: cleanLine(item.id, 80) || createId('m'),
      date: item.date,
      time: item.time,
      type,
      name,
      foods: cleanNote(item.foods, 400),
      items: sanitizeMealItems(item.items),
      glucose: Number.isFinite(glucose) && glucose >= 0 && glucose <= 80 ? glucose : null,
      note: cleanNote(item.note, 200),
      photo: item.photo === true
    }];
  });
}
function sanitizeMealItems(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_MEAL_ITEMS).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const name = cleanLine(item.name, 40);
    if (!name) return [];
    return [{ name, portion: PORTIONS.includes(item.portion) ? item.portion : '适中' }];
  });
}
function cleanTimestamp(value) {
  if (typeof value !== 'string' || !value) return '';
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}
function sanitizeMembers(raw) {
  const list = [];
  const seen = new Set();
  (Array.isArray(raw) ? raw : []).forEach(item => {
    if (!item || typeof item !== 'object') return;
    const name = cleanLine(item.name, 24);
    if (!name) return;
    const id = cleanLine(item.id, 80) || createId('member');
    if (seen.has(id)) return;
    seen.add(id);
    const relation = cleanLine(item.relation, 20) || (id === 'self' ? '本人' : '家人');
    if (id === 'self') {
      list.push({ id, name, relation });
      return;
    }
    // 旧数据没有授权字段时，按“协作中 + 仅提醒协作”的最小授权兼容
    const status = ['invited', 'active', 'revoked', 'rejected', 'expired'].includes(item.status) ? item.status : 'active';
    const scope = SCOPES.some(entry => entry.key === item.scope) ? item.scope : 'reminder';
    const invitedAt = cleanTimestamp(item.invitedAt);
    const inviteExpiresAt = cleanTimestamp(item.inviteExpiresAt);
    const respondedAt = cleanTimestamp(item.respondedAt);
    const revokedAt = cleanTimestamp(item.revokedAt);
    const effectiveStatus = status === 'invited' && inviteExpiresAt && Date.now() > Date.parse(inviteExpiresAt)
      ? 'expired'
      : status;
    list.push({ id, name, relation, scope, status: effectiveStatus, invitedAt, inviteExpiresAt, respondedAt, revokedAt });
  });
  if (!list.length) return DEFAULT_MEMBERS.map(member => ({ ...member }));
  if (!list.some(member => member.id === 'self')) list.unshift({ ...DEFAULT_MEMBERS[0] });
  return list;
}
function sanitizeReminders(raw, members) {
  const activeIds = new Set(
    (members || [])
      .filter(member => member && member.id !== 'self' && effectiveMemberStatus(member) === 'active')
      .map(member => member.id)
  );
  const seen = new Set();
  return (Array.isArray(raw) ? raw : []).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const title = cleanLine(item.title, 60);
    if (!title || !isIsoDate(item.date)) return [];
    const id = cleanLine(item.id, 80) || createId('reminder');
    if (seen.has(id)) return [];
    seen.add(id);
    return [{
      id,
      title,
      date: item.date,
      assignee: item.assignee === 'self' || activeIds.has(item.assignee) ? item.assignee : 'self',
      done: item.done === true
    }];
  });
}
function sanitizeQuestions(raw) {
  const list = [];
  const seen = new Set();
  (Array.isArray(raw) ? raw : []).forEach(item => {
    if (!item || typeof item !== 'object') return;
    const text = cleanLine(item.text, 160);
    if (!text) return;
    const id = cleanLine(item.id, 80) || createId('q');
    if (seen.has(id)) return;
    seen.add(id);
    list.push({ id, text });
  });
  return list.slice(0, MAX_QUESTIONS);
}
function loadCollection(key, fallback, sanitize) {
  let parsed;
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return sanitize(fallback);
    parsed = JSON.parse(saved);
  } catch {
    return sanitize(fallback);
  }
  if (!Array.isArray(parsed)) return sanitize(fallback);
  const cleaned = sanitize(parsed);
  // 整组缓存都不可用时回退演示数据；用户主动清空（空数组）则保留空态
  return cleaned.length === 0 && parsed.length > 0 ? sanitize(fallback) : cleaned;
}

let familyMembers = loadCollection(KEYS.members, DEFAULT_MEMBERS, sanitizeMembers);
let readings = loadCollection(KEYS.readings, initialReadings, sanitizeReadings);
let meals = loadCollection(KEYS.meals, initialMeals, sanitizeMeals);
let familyReminders = loadCollection(KEYS.reminders, initialReminders, raw => sanitizeReminders(raw, familyMembers));
let questions = loadCollection(KEYS.questions, initialQuestions, sanitizeQuestions);
let mealFilter = 'all';
let toastTimer;
let renderedDate = isoDay();
let appointment = readAppointment();
let pendingMealPhoto = null;
let pendingFlagId = null;
let photoReadToken = 0;
let viewAsMemberId = null;
const photoCache = new Map();

const toast = message => {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
};
const persist = () => {
  try {
    localStorage.setItem(KEYS.readings, JSON.stringify(readings));
    localStorage.setItem(KEYS.meals, JSON.stringify(meals));
    localStorage.setItem(KEYS.members, JSON.stringify(familyMembers));
    localStorage.setItem(KEYS.reminders, JSON.stringify(familyReminders));
    localStorage.setItem(KEYS.questions, JSON.stringify(questions));
  } catch {
    toast('当前浏览器无法保存本地数据');
  }
};

/* ---------- 家属视角模拟与授权校验（仅前端演示，不构成真实权限控制） ---------- */
const scopeInfoOf = scope => SCOPES.find(item => item.key === scope) || SCOPES[0];
const scopeLabelOf = scope => scopeInfoOf(scope).label;

function activePreviewMember() {
  if (!viewAsMemberId) return null;
  const member = familyMembers.find(item => item.id === viewAsMemberId && item.id !== 'self');
  return member && effectiveMemberStatus(member) === 'active' ? member : null;
}
function ensurePatient() {
  if (!viewAsMemberId) return true;
  toast('该操作仅限患者本人（当前为家属视角预览）');
  return false;
}
function ensureProxy() {
  if (!viewAsMemberId) return true;
  const member = activePreviewMember();
  if (member && hasPermission(member, 'proxyRecord')) return true;
  toast('当前家属视角未获授权代录血糖');
  return false;
}
function resetReadingFilters() {
  const search = $('#reading-search');
  const contextSelect = $('#reading-filter-context');
  const rangeSelect = $('#reading-filter-range');
  if (search) search.value = '';
  if (contextSelect) contextSelect.value = 'all';
  if (rangeSelect) rangeSelect.value = 'all';
}
function scopedReadings() {
  if (!viewAsMemberId) return readings;
  const member = activePreviewMember();
  return member ? visibleReadings(readings, member, isoDay()) : [];
}
function scopedMeals() {
  if (!viewAsMemberId) return meals;
  const member = activePreviewMember();
  return member ? visibleMeals(meals, member, isoDay()) : [];
}
function canViewRecordsNow() {
  if (!viewAsMemberId) return true;
  const member = activePreviewMember();
  return Boolean(member && hasPermission(member, 'viewRecords'));
}
function ensurePreviewValidity() {
  if (!viewAsMemberId) return;
  const member = familyMembers.find(item => item.id === viewAsMemberId && item.id !== 'self');
  if (member && effectiveMemberStatus(member) === 'active') return;
  viewAsMemberId = null;
  resetReadingFilters();
  toast('该成员的授权已失效，已退出家属视角');
}
function enterPreview(memberId) {
  if (!ensurePatient()) return;
  const member = familyMembers.find(item => item.id === memberId && item.id !== 'self');
  if (!member) {
    toast('未找到该成员');
    return;
  }
  if (effectiveMemberStatus(member) !== 'active') {
    toast('只有“协作中”的成员可以进入家属视角预览');
    return;
  }
  viewAsMemberId = member.id;
  resetReadingFilters();
  refresh();
  switchView('family');
  toast(`正在以 ${member.name} 的家属视角预览（仅本机模拟）`);
}
function exitPreview() {
  if (!viewAsMemberId) return;
  const member = familyMembers.find(item => item.id === viewAsMemberId);
  viewAsMemberId = null;
  resetReadingFilters();
  refresh();
  switchView('family');
  toast(`已退出 ${member ? member.name : '家属'} 的家属视角预览`);
}

/* ---------- 餐食照片：只保存在本机 IndexedDB，不上传 ---------- */
const PHOTO_DB = 'chengTangMedia';
const PHOTO_STORE = 'mealPhotos';
const MAX_PHOTO_EDGE = 1024;
const MAX_PHOTO_INPUT = 15 * 1024 * 1024;
let photoDbPromise = null;

function openPhotoDb() {
  if (photoDbPromise) return photoDbPromise;
  photoDbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('unsupported'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(PHOTO_DB, 1);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('open-failed'));
    request.onblocked = () => reject(new Error('blocked'));
  }).catch(error => {
    photoDbPromise = null;
    throw error;
  });
  return photoDbPromise;
}
function photoTransaction(mode, task) {
  return openPhotoDb().then(db => new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(PHOTO_STORE, mode);
    } catch (error) {
      reject(error);
      return;
    }
    let request;
    try {
      request = task(tx.objectStore(PHOTO_STORE));
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error || new Error('transaction-failed'));
    tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
  }));
}
const saveMealPhoto = (id, dataUrl) => photoTransaction('readwrite', store => store.put(dataUrl, id));
const deleteMealPhoto = id => photoTransaction('readwrite', store => store.delete(id));

function readPhotoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) {
      reject(new Error('type'));
      return;
    }
    if (file.size > MAX_PHOTO_INPUT) {
      reject(new Error('size'));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (!width || !height) throw new Error('decode');
        const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(width, height));
        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('canvas');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, targetWidth, targetHeight);
        context.drawImage(image, 0, 0, targetWidth, targetHeight);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('decode'));
    };
    image.src = objectUrl;
  });
}

async function loadMealPhotos() {
  let stored;
  try {
    const db = await openPhotoDb();
    stored = await new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const store = tx.objectStore(PHOTO_STORE);
      const keysRequest = store.getAllKeys();
      const valuesRequest = store.getAll();
      tx.oncomplete = () => resolve(keysRequest.result.map((key, index) => [key, valuesRequest.result[index]]));
      tx.onerror = () => reject(tx.error || new Error('transaction-failed'));
      tx.onabort = () => reject(tx.error || new Error('transaction-aborted'));
    });
  } catch {
    return;
  }
  const known = new Set(meals.map(meal => meal.id));
  stored.forEach(([key, value]) => {
    if (known.has(key) && typeof value === 'string' && value) {
      photoCache.set(key, value);
    } else if (!known.has(key)) {
      deleteMealPhoto(key).catch(() => {});
    }
  });
  let changed = false;
  meals.forEach(meal => {
    const hasPhoto = photoCache.has(meal.id);
    if (meal.photo !== hasPhoto) {
      meal.photo = hasPhoto;
      changed = true;
    }
  });
  if (changed) persist();
  renderMeals();
}

/* ---------- 数据读取辅助 ---------- */
const sortedReadings = () => [...readings].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
const lastWeek = () => filterLastWeek(readings, isoDay());

/* ---------- 图表 ---------- */
function renderChart(entries, options = {}) {
  const days = Array.from({ length: 7 }, (_, i) => isoDay(6 - i));
  const dailyValues = dailyAverages(entries, days);
  const presentValues = dailyValues.filter(value => value !== null && Number.isFinite(value));
  const domain = chartDomain(presentValues);
  const w = 660;
  const h = 168;
  const p = 12;
  const xFor = index => p + index * (w - 2 * p) / 6;
  const yFor = value => p + (domain.max - value) * (h - 2 * p) / (domain.max - domain.min);
  const points = dailyValues.map((value, index) => (
    value === null || !Number.isFinite(value) ? null : { x: xFor(index), y: yFor(value), value }
  ));
  const present = points.filter(Boolean);
  const grid = [0, 1, 2, 3].map(i => {
    const y = p + i * (h - 2 * p) / 3;
    return `<line class="chart-grid-line" x1="0" y1="${y}" x2="${w}" y2="${y}"/>`;
  }).join('');
  const ticks = [0, 1, 2, 3].map(i => domain.max - (domain.max - domain.min) * i / 3);
  const labels = days.map(day => {
    const date = localDate(day);
    return `周${'日一二三四五六'[date.getDay()]}`;
  });
  const path = present.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ');
  const area = present.length
    ? `${path} L ${present.at(-1).x} ${h - p} L ${present[0].x} ${h - p} Z`
    : '';
  $$('.chart-y-labels').forEach(container => {
    container.innerHTML = ticks.map(tick => `<span>${formatTick(tick)}</span>`).join('');
  });
  $$('.chart-x-labels').forEach(container => {
    container.innerHTML = labels.map((label, i) => (
      `<span style="left:${(xFor(i) / w * 100).toFixed(3)}%">${label}</span>`
    )).join('');
  });
  const ariaDetail = labels.map((label, i) => (
    dailyValues[i] === null ? `${label}无记录` : `${label} ${dailyValues[i].toFixed(1)} mmol/L`
  )).join('，');
  const selectors = options.includeFamily === false ? ['#glucose-chart'] : ['#glucose-chart', '#family-glucose-chart'];
  selectors.forEach(selector => {
    const svg = $(selector);
    if (!svg) return;
    const bounds = svg.getBoundingClientRect();
    const circleScale = bounds.width && bounds.height ? bounds.height * w / (bounds.width * h) : 1;
    const gradientId = `chartFill-${svg.id}`;
    const chartMarkup = `
      <defs>
        <linearGradient id="${gradientId}" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#b7d86b" stop-opacity=".27"/>
          <stop offset="100%" stop-color="#b7d86b" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid}
      ${area ? `<path class="chart-area" fill="url(#${gradientId})" d="${area}"/>` : ''}
      ${present.length ? `<path class="chart-line" d="${path}"/>` : ''}
      ${present.map(point => (
        `<circle class="chart-point" cx="${point.x}" cy="${point.y}" r="4" transform="translate(${point.x} ${point.y}) scale(${circleScale} 1) translate(${-point.x} ${-point.y})"><title>${point.value.toFixed(1)} mmol/L</title></circle>`
      )).join('')}
    `;
    svg.innerHTML = chartMarkup;
    const baseLabel = svg.id === 'family-glucose-chart'
      ? '我的近七天血糖记录趋势图（同一天多条记录取平均）'
      : '近七天血糖记录趋势图（同一天多条记录取平均）';
    svg.setAttribute('aria-label', `${baseLabel}：${ariaDetail}`);
  });
}

/* ---------- 页面渲染 ---------- */
function statsScopeText(entries, options = {}) {
  const metricLabel = options.metricLabel || '均值与范围';
  const list = (Array.isArray(entries) ? entries : []).filter(item => item && Number.isFinite(Number(item.value)));
  if (!list.length) return '近 7 天内暂无血糖记录。';
  const range = lastWeekRange(isoDay());
  const contexts = listContexts(list);
  const parts = [`近 7 天（${formatShortDate(range.from)}–${formatShortDate(range.to)}）`];
  if (options.includeUnit) parts.push('单位 mmol/L');
  parts.push(`${metricLabel}包含测量时点：${contexts.join('、')}`);
  return `${parts.join(' · ')}。`;
}
function renderMetrics() {
  if (!canViewRecordsNow()) {
    ['reading-count', 'average-value', 'range-value', 'prep-count', 'meal-count', 'records-count-metric', 'records-average-metric', 'records-range-metric'].forEach(id => {
      const el = $(`#${id}`);
      if (el) el.textContent = '—';
    });
    ['overview-stat-scope', 'records-stat-scope'].forEach(id => {
      const el = $(`#${id}`);
      if (el) el.textContent = '当前家属视角未获授权查看统计口径。';
    });
    ['#glucose-chart', '#family-glucose-chart'].forEach(selector => {
      const svg = $(selector);
      if (svg) svg.innerHTML = '';
    });
    return;
  }
  const entries = filterLastWeek(scopedReadings(), isoDay());
  const validEntries = entries.filter(item => item && Number.isFinite(item.value));
  const values = validEntries.map(item => item.value);
  const average = values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : '—';
  const range = values.length ? `${Math.min(...values).toFixed(1)}–${Math.max(...values).toFixed(1)}` : '—';
  $('#reading-count').textContent = values.length;
  $('#average-value').textContent = average;
  $('#range-value').textContent = range;
  $('#prep-count').textContent = `${values.length} 条`;
  $('#records-count-metric').innerHTML = `${values.length} <small>条</small>`;
  $('#records-average-metric').innerHTML = values.length ? `${average} <small>mmol/L</small>` : '—';
  $('#records-range-metric').innerHTML = values.length ? `${range} <small>mmol/L</small>` : '—';
  const scope = `统计口径：${statsScopeText(validEntries, { includeUnit: true })}`;
  const overviewScope = $('#overview-stat-scope');
  if (overviewScope) overviewScope.textContent = scope;
  const recordsScope = $('#records-stat-scope');
  if (recordsScope) recordsScope.textContent = scope;
  $('#meal-count').textContent = scopedMeals().length;
  renderChart(entries, { includeFamily: !viewAsMemberId });
}
function renderReadingFilterOptions() {
  const select = $('#reading-filter-context');
  if (!select) return;
  const previous = select.value || 'all';
  const extra = listContexts(scopedReadings()).filter(context => !CONTEXT_ORDER.includes(context));
  const options = [...CONTEXT_ORDER, ...extra];
  const signature = options.join('|');
  if (select.dataset.options !== signature) {
    select.innerHTML = ['<option value="all">全部时点</option>', ...options.map(context => `<option value="${esc(context)}">${esc(context)}</option>`)].join('');
    select.dataset.options = signature;
  }
  select.value = previous === 'all' || options.includes(previous) ? previous : 'all';
  const rangeSelect = $('#reading-filter-range');
  const allOption = rangeSelect ? rangeSelect.querySelector('option[value="all"]') : null;
  if (allOption) allOption.textContent = viewAsMemberId ? '近 30 天内全部' : '全部时间';
}
function renderReadings() {
  const tbody = $('#reading-table-body');
  if (!canViewRecordsNow()) {
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="empty-row">当前家属视角未获授权查看记录</td></tr>';
    const count = $('#reading-table-count');
    if (count) count.textContent = '未授权查看';
    const reset = $('#reading-filter-reset');
    if (reset) reset.hidden = true;
    return;
  }
  const query = $('#reading-search')?.value || '';
  const context = $('#reading-filter-context')?.value || 'all';
  const range = $('#reading-filter-range')?.value || 'all';
  const all = [...scopedReadings()].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const items = filterReadings(all, { query, context, range, today: isoDay() });
  const patient = !viewAsMemberId;
  $('#reading-table-body').innerHTML = items.length ? items.map(item => {
    const sourceTag = item.source === 'proxy'
      ? `<small class="record-source">由 ${esc(item.recordedByName || '家属')} 代录</small>`
      : '';
    const actions = patient
      ? `<button class="followup-toggle" type="button" data-followup="${esc(item.id)}" aria-pressed="${Boolean(item.followUp)}">${item.followUp ? '已标记讨论' : '标记讨论'}</button>
        <button class="row-more" type="button" data-delete-reading="${esc(item.id)}" aria-label="删除 ${esc(dateLabel(item))} ${item.value.toFixed(1)} mmol/L 的记录">×</button>`
      : '<span class="row-readonly">只读</span>';
    return `
    <tr>
      <td>${esc(dateLabel(item))}</td>
      <td><span class="value-cell">${item.value.toFixed(1)}</span></td>
      <td><span class="context-tag">${esc(item.context)}</span></td>
      <td>${esc(item.note || '—')}${sourceTag}</td>
      <td>${actions}</td>
    </tr>
  `;
  }).join('') : `<tr><td colspan="5" class="empty-row">${all.length ? '没有找到匹配的记录' : '还没有血糖记录'}</td></tr>`;
  const active = Boolean(query.trim()) || context !== 'all' || range !== 'all';
  const scopeNote = viewAsMemberId ? '（仅显示近 30 天内）' : '';
  $('#reading-table-count').textContent = active
    ? `筛选显示 ${items.length} 条 / 共 ${all.length} 条${scopeNote}`
    : `共 ${all.length} 条记录${scopeNote}`;
  const reset = $('#reading-filter-reset');
  if (reset) reset.hidden = !active;
}
function renderRecent() {
  if (!canViewRecordsNow()) {
    $('#latest-reading-time').textContent = '未授权';
    $('#latest-reading-value').textContent = '—';
    $('#latest-reading-note').textContent = '当前家属视角未获授权查看血糖记录。';
    $('#latest-meal-name').textContent = '未授权';
    $('#latest-meal-meta').textContent = '当前家属视角未获授权查看餐食记录。';
    return;
  }
  const latest = [...scopedReadings()].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];
  $('#latest-reading-time').textContent = latest ? `${dateLabel(latest, false)} · ${latest.time}` : '暂无记录';
  $('#latest-reading-value').innerHTML = latest ? `${latest.value.toFixed(1)} <small>mmol/L</small>` : '—';
  const sourceNote = latest && latest.source === 'proxy' ? ` · 由 ${latest.recordedByName || '家属'} 代录` : '';
  $('#latest-reading-note').textContent = latest
    ? `${latest.context}${latest.note ? ` · ${latest.note}` : ''}${sourceNote}`
    : '添加血糖记录后，这里会显示最近一次记录。';
  const meal = [...scopedMeals()].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];
  $('#latest-meal-name').textContent = meal ? meal.name : '暂无餐食记录';
  $('#latest-meal-meta').textContent = meal
    ? `${meal.type} · ${meal.glucose !== null ? `餐后记录 ${meal.glucose.toFixed(1)} mmol/L` : '餐后记录待补充'}`
    : '添加餐食记录后，这里会显示最近一次观察。';
  $('.meal-feature .inline-action').innerHTML = meal ? '补充餐后记录 <span>→</span>' : '记录一餐 <span>→</span>';
}
function mealItemsMarkup(item) {
  const items = Array.isArray(item.items) ? item.items : [];
  if (items.length) {
    return `<ul class="meal-foods">${items.map(food => (
      `<li><span>${esc(food.name)}</span><em class="portion">${esc(food.portion)}</em></li>`
    )).join('')}</ul>`;
  }
  return `<p class="meal-foods-text">${esc(item.foods || '未填写餐食内容')}</p>`;
}
function renderMeals() {
  const list = $('#meal-list');
  if (!canViewRecordsNow()) {
    if (list) list.innerHTML = '';
    return;
  }
  const patient = !viewAsMemberId;
  const ordered = [...scopedMeals()].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const items = mealFilter === 'all' ? ordered : ordered.filter(item => item.type === mealFilter);
  list.innerHTML = items.length ? items.map(item => {
    const photo = item.photo ? photoCache.get(item.id) : '';
    return `
    <article class="meal-card">
      <div class="meal-card-header">
        <span class="meal-type-mark">${esc(item.type.slice(0, 1))}</span>
        <div><strong>${esc(item.name)}</strong><small>${esc(dateLabel(item))} · ${esc(item.type)}</small></div>
        ${patient ? `<button class="row-more" type="button" data-delete-meal="${esc(item.id)}" aria-label="删除 ${esc(dateLabel(item))} 的${esc(item.type)}记录">×</button>` : '<span class="row-readonly">只读</span>'}
      </div>
      ${photo ? `<button class="meal-photo-button" type="button" data-view-photo="${esc(item.id)}" aria-label="查看 ${esc(dateLabel(item))} ${esc(item.name)} 的餐食照片"><img src="${esc(photo)}" alt="" loading="lazy"></button>` : ''}
      <div class="meal-card-body">
        ${mealItemsMarkup(item)}
        <p class="meal-note">${esc(item.note || '暂无备注')}</p>
      </div>
      <div class="meal-glucose">
        <span>餐后测量记录</span>
        ${item.glucose !== null ? `<strong>${item.glucose.toFixed(1)} mmol/L</strong>` : '<strong class="meal-pending">尚未补充</strong>'}
      </div>
    </article>
  `;
  }).join('') : '<article class="panel empty-row">这个分类还没有记录</article>';
}
function formatMemberTime(value) {
  const time = Date.parse(value || '');
  if (!Number.isFinite(time)) return '';
  const date = new Date(time);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
function memberCardMarkup(member) {
  if (member.id === 'self') {
    return `
    <div class="family-member is-self">
      <div class="member-head">
        <span class="family-member-avatar">${esc(member.name.slice(0, 1))}</span>
        <div class="family-member-copy"><strong>${esc(member.name)}</strong><small>${esc(member.relation)} · 可管理全部记录与授权</small></div>
        <span class="member-badge badge-self">本人</span>
      </div>
    </div>`;
  }
  const status = effectiveMemberStatus(member);
  const info = scopeInfoOf(member.scope);
  const label = MEMBER_STATUS_LABELS[status] || '协作中';
  let statusNote = '';
  if (status === 'invited') statusNote = `邀请有效至 ${formatMemberTime(member.inviteExpiresAt)}（72 小时内有效）`;
  else if (status === 'active') statusNote = member.respondedAt ? `已接受邀请 · ${formatMemberTime(member.respondedAt)}` : '正在协作，可随时调整或撤回授权';
  else if (status === 'expired') statusNote = '邀请已过期，需重新邀请';
  else if (status === 'rejected') statusNote = '对方已拒绝邀请';
  else if (status === 'revoked') statusNote = `授权已撤回${member.revokedAt ? ` · ${formatMemberTime(member.revokedAt)}` : ''}，立即生效`;
  let actions = '';
  if (status === 'active') {
    actions = `
      <button class="member-action primary" type="button" data-preview-member="${esc(member.id)}">以家属视角查看</button>
      <button class="member-action" type="button" data-edit-member="${esc(member.id)}">调整授权</button>
      <button class="member-action danger" type="button" data-revoke-member="${esc(member.id)}">撤回授权</button>`;
  } else if (status === 'invited') {
    actions = `
      <button class="member-action primary" type="button" data-accept-member="${esc(member.id)}">模拟接受</button>
      <button class="member-action" type="button" data-reject-member="${esc(member.id)}">模拟拒绝</button>
      <button class="member-action danger" type="button" data-revoke-invite="${esc(member.id)}">撤回邀请</button>`;
  } else {
    actions = `
      <button class="member-action" type="button" data-reinvite-member="${esc(member.id)}">重新邀请</button>
      <button class="member-action danger" type="button" data-delete-member="${esc(member.id)}" aria-label="删除成员记录：${esc(member.name)}">删除记录</button>`;
  }
  return `
    <div class="family-member status-${status}">
      <div class="member-head">
        <span class="family-member-avatar">${esc(member.name.slice(0, 1))}</span>
        <div class="family-member-copy"><strong>${esc(member.name)}</strong><small>${esc(member.relation)}</small></div>
        <span class="member-badge status-${status}">${esc(label)}</span>
      </div>
      <p class="member-scope"><span>授权范围</span>${esc(info.label)}</p>
      <p class="member-scope-detail">${esc(info.summary)}</p>
      <p class="member-status-note">${esc(statusNote)}</p>
      <div class="member-actions">${actions}</div>
    </div>`;
}
function renderFamilyPreview(member) {
  const host = $('#family-preview-view');
  if (!host) return;
  if (!member) {
    host.innerHTML = '<article class="panel locked-preview-panel"><p class="lock-preview-copy">当前家属视角已失效，请退出预览。</p></article>';
    return;
  }
  const info = scopeInfoOf(member.scope);
  const own = remindersForMember(familyReminders, member.id);
  const pending = own.filter(item => !item.done).length;
  const canRecords = hasPermission(member, 'viewRecords');
  const canProxy = hasPermission(member, 'proxyRecord');
  const permRow = (label, allowed, text) => `<li><span>${esc(label)}</span><span class="permission-state ${allowed ? 'allowed' : 'denied'}">${esc(text)}</span></li>`;
  host.innerHTML = `
    <div class="family-grid">
      <div class="family-column">
        <article class="panel family-preview-card">
          <p class="eyebrow">家属视角 · 本机模拟</p>
          <h2>${esc(member.name)} 的协作范围</h2>
          <p class="preview-family-name">你正在以 <strong>${esc(member.name)}</strong>（${esc(member.relation)}）的视角查看。该视角仅用于演示授权边界，不是真实登录。</p>
          <span class="preview-scope-badge">当前授权：${esc(info.label)}</span>
          <ul class="permission-list">
            ${permRow('查看并完成分配给我的提醒', true, '已授权')}
            ${permRow('查看近 30 天血糖与餐食记录', canRecords, canRecords ? '只读' : '未授权')}
            ${permRow('代录血糖', canProxy, canProxy ? '已授权' : '未授权')}
            ${permRow('修改 / 删除已存记录', false, '不允许')}
            ${permRow('管理成员与授权', false, '仅患者本人')}
          </ul>
          <p class="family-footnote">患者可随时撤回授权；撤回后该成员立即无法查看任何数据。</p>
        </article>
        <article class="panel reminders-panel">
          <div class="family-panel-heading"><div><p class="eyebrow">分配给我的</p><h2>我的提醒</h2></div><span class="flag-count" title="待完成提醒">${pending}</span></div>
          <div class="family-reminder-list" id="family-own-reminders">${own.length ? own.map(item => {
            const inputId = `own-reminder-${item.id}`;
            return `
              <div class="family-reminder ${item.done ? 'reminder-done' : ''}">
                <input class="reminder-check" id="${esc(inputId)}" type="checkbox" data-toggle-reminder="${esc(item.id)}" ${item.done ? 'checked' : ''}>
                <label class="reminder-copy" for="${esc(inputId)}"><strong>${esc(item.title)}</strong><small>${item.done ? '已完成' : '待完成'}</small></label>
                <time class="reminder-due">${esc(dateLabel(item.date, false))}</time>
              </div>`;
          }).join('') : '<p class="flagged-empty">目前没有分配给你的提醒。</p>'}</div>
          <p class="family-footnote">只显示分配给你的提醒；你可以勾选完成，但不能新建、删除或查看患者的其他提醒。</p>
        </article>
      </div>
      <div class="family-column">
        <article class="panel locked-preview-panel">
          <div class="family-panel-heading"><div><p class="eyebrow">血糖与复诊</p><h2>患者记录与趋势</h2></div><span class="lock-pill">${canRecords ? '只读授权' : '未授权'}</span></div>
          <p class="lock-preview-copy">${canRecords
            ? '患者已授权你在「今日总览」「血糖与复诊」「餐食观察」中只读查看近 30 天记录。复诊问题清单、手动标记、复诊摘要与授权管理不向家属开放。'
            : '患者未授权你查看血糖、餐食、趋势与复诊标记。你可以尝试打开相关页面，会看到明确的未授权提示；本原型不会发送真实申请。'}</p>
          <div class="lock-preview-actions">
            <button class="button button-outline" type="button" data-navigate="overview">打开今日总览</button>
            <button class="button button-outline" type="button" data-navigate="records">打开血糖与复诊</button>
            <button class="button button-outline" type="button" data-navigate="meals">打开餐食观察</button>
          </div>
        </article>
        <article class="panel locked-preview-panel">
          <div class="family-panel-heading"><div><p class="eyebrow">协作边界</p><h2>家属不能做什么</h2></div></div>
          <ul class="preview-boundary-list">
            <li>不能邀请新成员、调整或恢复授权。</li>
            <li>不能修改或删除患者已保存的记录。</li>
            <li>不能查看未获授权的页面与数据。</li>
            <li>授权被撤回后，当前视角立即失效。</li>
          </ul>
        </article>
      </div>
    </div>`;
}
function renderFamily() {
  const navCount = $('#family-nav-count');
  if (viewAsMemberId) {
    const member = activePreviewMember();
    renderFamilyPreview(member);
    ['family-members', 'family-reminder-list', 'flagged-reading-list'].forEach(id => {
      const el = $(`#${id}`);
      if (el) el.innerHTML = '';
    });
    const famChart = $('#family-glucose-chart');
    if (famChart) famChart.innerHTML = '';
    ['family-reading-count', 'family-reading-average'].forEach(id => {
      const el = $(`#${id}`);
      if (el) el.textContent = '—';
    });
    const familyScope = $('#family-stat-scope');
    if (familyScope) familyScope.textContent = '';
    const pending = member ? remindersForMember(familyReminders, member.id).filter(item => !item.done).length : 0;
    if (navCount) navCount.textContent = pending;
    const flagCount = $('#flagged-count');
    if (flagCount) flagCount.textContent = '—';
    return;
  }
  const previewHost = $('#family-preview-view');
  if (previewHost) previewHost.innerHTML = '';
  $('#family-members').innerHTML = familyMembers.map(memberCardMarkup).join('');
  const pending = familyReminders.filter(item => !item.done).length;
  if (navCount) navCount.textContent = pending;
  $('#family-reminder-list').innerHTML = familyReminders.length ? familyReminders.map(item => {
    const member = familyMembers.find(person => person.id === item.assignee);
    const inputId = `reminder-${item.id}`;
    return `
      <div class="family-reminder ${item.done ? 'reminder-done' : ''}">
        <input class="reminder-check" id="${esc(inputId)}" type="checkbox" data-toggle-reminder="${esc(item.id)}" ${item.done ? 'checked' : ''}>
        <label class="reminder-copy" for="${esc(inputId)}">
          <strong>${esc(item.title)}</strong>
          <small>${esc(member?.name || '我')} · ${item.done ? '已完成' : '待完成'}</small>
        </label>
        <time class="reminder-due">${esc(dateLabel(item.date, false))}</time>
        <button class="row-more" type="button" data-delete-reminder="${esc(item.id)}" aria-label="删除提醒：${esc(item.title)}">×</button>
      </div>
    `;
  }).join('') : '<p class="flagged-empty">还没有提醒，可以添加一条家庭协作事项。</p>';
  const flags = sortedReadings().filter(item => item.followUp);
  $('#flagged-count').textContent = flags.length;
  $('#flagged-reading-list').innerHTML = flags.length ? flags.map(item => {
    const detail = item.followUpReason
      ? `<p>讨论原因：${esc(item.followUpReason)}</p>${item.note ? `<p>备注：${esc(item.note)}</p>` : ''}`
      : `<p>${esc(item.note || '你标记了这条记录，准备复诊时讨论。')}</p>`;
    return `
    <div class="flagged-reading">
      <span class="flagged-mark">!</span>
      <span class="flagged-copy">
        <strong>${item.value.toFixed(1)} mmol/L · ${esc(item.context)}</strong>
        <small>${esc(dateLabel(item))}</small>
        ${detail}
      </span>
      <button class="text-button" type="button" data-navigate="records">查看 ↗</button>
    </div>
  `;
  }).join('') : '<div class="flagged-empty">目前没有手动标记的记录。你可以在血糖记录中标记想带去讨论的读数。</div>';
  const recent = lastWeek();
  const values = recent.map(item => item.value).filter(Number.isFinite);
  const average = values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : '—';
  $('#family-reading-count').textContent = values.length;
  $('#family-reading-average').textContent = values.length ? average : '—';
  const familyScope = $('#family-stat-scope');
  if (familyScope) familyScope.textContent = `统计口径：${statsScopeText(recent, { metricLabel: '均值' })}`;
}
function renderQuestions() {
  const list = $('#question-list');
  if (!list) return;
  if (viewAsMemberId) {
    list.innerHTML = '';
    const count = $('#question-count');
    if (count) count.textContent = '—';
    return;
  }
  const count = $('#question-count');
  if (count) count.textContent = questions.length;
  list.innerHTML = questions.length ? questions.map((item, index) => `
    <li class="question-item" data-question-item="${esc(item.id)}">
      <span class="question-index">${index + 1}</span>
      <span class="question-text">${esc(item.text)}</span>
      <span class="question-actions">
        ${questions.length > 1 ? `<button class="icon-action" type="button" data-move-question="${esc(item.id)}" data-direction="up" aria-label="上移问题：${esc(item.text)}" ${index === 0 ? 'disabled' : ''}>↑</button><button class="icon-action" type="button" data-move-question="${esc(item.id)}" data-direction="down" aria-label="下移问题：${esc(item.text)}" ${index === questions.length - 1 ? 'disabled' : ''}>↓</button>` : ''}
        <button class="row-more" type="button" data-delete-question="${esc(item.id)}" aria-label="删除问题：${esc(item.text)}">×</button>
      </span>
    </li>
  `).join('') : '<li class="question-empty">还没有问题，先添加一条吧。</li>';
}
function renderPrepReview() {
  if (viewAsMemberId) {
    const flagCount = $('#overview-flag-count');
    if (flagCount) flagCount.textContent = '—';
    const questionCount = $('#overview-question-count');
    if (questionCount) questionCount.textContent = '—';
    const flagList = $('#overview-flagged-list');
    if (flagList) flagList.innerHTML = '';
    const questionList = $('#overview-question-list');
    if (questionList) questionList.innerHTML = '';
    return;
  }
  const flags = sortedReadings().filter(item => item.followUp);
  const flagCount = $('#overview-flag-count');
  if (flagCount) flagCount.textContent = flags.length;
  const flagList = $('#overview-flagged-list');
  if (flagList) {
    if (!flags.length) {
      flagList.innerHTML = '<p class="overview-empty">还没有手动标记的读数。可以在「血糖与复诊」页把想和医生讨论的记录标成“标记讨论”。</p>';
    } else {
      const shown = flags.slice(0, 2);
      const rest = flags.length - shown.length;
      flagList.innerHTML = `<ul class="overview-items">${shown.map(item => `
        <li>
          <div class="overview-item-head"><strong>${item.value.toFixed(1)} mmol/L · ${esc(item.context)}</strong><span>${esc(dateLabel(item))}</span></div>
          <p>${esc(item.followUpReason ? `讨论原因：${item.followUpReason}` : (item.note || '已手动标记，希望在复诊时讨论。'))}</p>
        </li>`).join('')}</ul>${rest > 0 ? `<p class="overview-more">还有 ${rest} 条，可在「血糖与复诊」页查看全部。</p>` : ''}`;
    }
  }
  const questionCount = $('#overview-question-count');
  if (questionCount) questionCount.textContent = questions.length;
  const questionList = $('#overview-question-list');
  if (questionList) {
    if (!questions.length) {
      questionList.innerHTML = '<p class="overview-empty">还没有写下想问医生的问题，可以在「血糖与复诊」页的问题清单里添加。</p>';
    } else {
      const shown = questions.slice(0, 3);
      const rest = questions.length - shown.length;
      questionList.innerHTML = `<ol class="overview-questions">${shown.map(item => `<li>${esc(item.text)}</li>`).join('')}</ol>${rest > 0 ? `<p class="overview-more">还有 ${rest} 个问题，可在「血糖与复诊」页查看全部。</p>` : ''}`;
    }
  }
}

/* ---------- 日期头部、问候语与复诊倒计时 ---------- */
const dayNumber = dateStr => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
};
function readAppointment() {
  let saved;
  try {
    saved = localStorage.getItem(KEYS.appointment);
  } catch {
    return null;
  }
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved);
    if (parsed && isIsoDate(parsed.date) && isTime(parsed.time)) {
      return { date: parsed.date, time: parsed.time };
    }
  } catch {
    return null;
  }
  return null;
}
function persistAppointment() {
  try {
    if (appointment) localStorage.setItem(KEYS.appointment, JSON.stringify(appointment));
    else localStorage.removeItem(KEYS.appointment);
    return true;
  } catch {
    toast('当前浏览器无法保存复诊时间');
    return false;
  }
}
function appointmentCountdown(entry) {
  if (!entry) {
    return { text: '填写后显示倒计时', state: 'unset', label: '尚未填写复诊时间' };
  }
  const dayDiff = dayNumber(entry.date) - dayNumber(isoDay());
  if (dayDiff > 1) return { text: `还有 ${dayDiff} 天`, state: 'future', label: `还有 ${dayDiff} 天` };
  if (dayDiff === 1) return { text: '还有 1 天 · 明天', state: 'future', label: '还有 1 天' };
  if (dayDiff === 0) {
    const target = localDate(entry.date, entry.time);
    const remaining = target ? target.getTime() - Date.now() : 0;
    if (remaining > 0) {
      const hours = Math.ceil(remaining / 3600000);
      return {
        text: hours >= 1 ? `就是今天 · 约 ${hours} 小时后` : '就是今天 · 不到 1 小时',
        state: 'today',
        label: '就是今天'
      };
    }
    return { text: '就是今天 · 预约时间已过', state: 'today', label: '就是今天，预约时间已过' };
  }
  const passed = Math.abs(dayDiff);
  return { text: `已过去 ${passed} 天 · 可修改复诊时间`, state: 'past', label: `复诊时间已过去 ${passed} 天` };
}
function renderAppointment() {
  if (viewAsMemberId) {
    ['appointment-day', 'appointment-month', 'appointment-weekday', 'appointment-countdown', 'appointment-metric', 'appointment-metric-countdown'].forEach(id => {
      const el = $(`#${id}`);
      if (el) el.textContent = '—';
    });
    return;
  }
  const info = appointmentCountdown(appointment);
  const panel = $('.next-panel');
  const countdownEl = $('#appointment-countdown');
  if (panel) panel.classList.toggle('appointment-unset', !appointment);
  if (appointment) {
    const date = localDate(appointment.date, appointment.time);
    $('#appointment-day').textContent = pad2(date.getDate());
    $('#appointment-month').textContent = `${date.getMonth() + 1}月`;
    $('#appointment-weekday').textContent = `周${'日一二三四五六'[date.getDay()]} · ${appointment.time}`;
    $('#appointment-metric').textContent = `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  } else {
    $('#appointment-day').textContent = '--';
    $('#appointment-month').textContent = '待定';
    $('#appointment-weekday').textContent = '尚未填写复诊时间';
    $('#appointment-metric').textContent = '未设置';
  }
  if (countdownEl) {
    countdownEl.textContent = info.text;
    countdownEl.dataset.state = info.state;
  }
  const metricCountdown = $('#appointment-metric-countdown');
  if (metricCountdown) metricCountdown.textContent = info.text;
  const editOverview = $('#appointment-edit-overview');
  if (editOverview) editOverview.textContent = appointment ? '修改' : '填写复诊时间';
  const editMetric = $('#appointment-edit-metric');
  if (editMetric) editMetric.textContent = appointment ? '修改复诊时间' : '填写复诊时间';
}
function renderDateHeader() {
  const current = new Date();
  $('#today-label').textContent = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  }).format(current);
  $('#welcome-date').textContent = `${new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(current)} · 个人健康空间`;
  const hour = current.getHours();
  const greeting = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  $('#greeting').textContent = greeting;
  renderAppointment();
}
function checkDateChange() {
  if (renderedDate === isoDay()) return;
  renderedDate = isoDay();
  renderDateHeader();
  refresh();
}

/* ---------- 复诊摘要、打印与导出 ---------- */
function currentTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '本地时区';
  } catch {
    return '本地时区';
  }
}
function currentSummary() {
  return buildSummary({
    readings,
    questions: questions.map(item => item.text),
    today: isoDay(),
    generatedAt: formatLocalDateTime(new Date()),
    timezone: currentTimeZone()
  });
}
function renderSummaryHtml(model) {
  const hasData = model.stats.average !== null;
  const statsHtml = `
    <div class="summary-stat"><span>记录数</span><strong>${model.count} 条</strong></div>
    <div class="summary-stat"><span>记录均值</span><strong>${hasData ? `${esc(model.stats.average)} mmol/L` : '暂无记录'}</strong></div>
    <div class="summary-stat"><span>记录范围</span><strong>${hasData ? `${esc(model.stats.range)} mmol/L` : '暂无记录'}</strong></div>`;
  const contextCopy = model.contexts.length
    ? `均值与范围包含以下测量时点：${model.contexts.map(esc).join('、')}。`
    : '暂无已录入的测量时点。';
  const groupsHtml = model.groups.length ? model.groups.map(group => `
    <div class="summary-group">
      <h4>${esc(group.context)} <small>${group.items.length} 条</small></h4>
      <ul class="summary-records">
        ${group.items.map(item => `
          <li>
            <span class="summary-when">${esc(dateLabel(item))}</span>
            <strong>${item.value.toFixed(1)}</strong>
            <span class="summary-unit">mmol/L</span>
            <span class="summary-note">${esc(item.note || '—')}</span>
          </li>`).join('')}
      </ul>
    </div>`).join('') : '<p class="summary-empty">近 7 天暂无血糖记录。</p>';
  const flaggedHtml = model.flagged.length ? `<ul class="summary-flagged">${model.flagged.map(item => `
    <li>
      <div class="summary-flag-head">
        <strong>${item.value.toFixed(1)} mmol/L</strong>
        <span>${esc(item.context)}</span>
        <time>${esc(dateLabel(item))}</time>
      </div>
      ${item.followUpReason ? `<p>讨论原因：${esc(item.followUpReason)}</p>` : ''}
      ${item.note ? `<p>备注：${esc(item.note)}</p>` : ''}
      ${!item.followUpReason && !item.note ? '<p>由我手动标记，希望在复诊时讨论。</p>' : ''}
    </li>`).join('')}</ul>` : '<p class="summary-empty">暂无手动标记的记录。</p>';
  const questionsHtml = model.questions.length
    ? `<ol class="summary-questions">${model.questions.map(item => `<li>${esc(item)}</li>`).join('')}</ol>`
    : '<p class="summary-empty">尚未填写问题，可在「血糖与复诊」页的问题清单中添加。</p>';
  return `
    <div class="summary-doc">
      <header class="summary-header">
        <p class="summary-kicker">复诊沟通摘要</p>
        <h3>近 7 天个人记录整理</h3>
        <dl class="summary-meta">
          <div><dt>统计区间</dt><dd>${esc(formatShortDate(model.range.from))} 至 ${esc(formatShortDate(model.range.to))}</dd></div>
          <div><dt>时区</dt><dd>${esc(model.timezone)}</dd></div>
          <div><dt>生成时间</dt><dd>${esc(model.generatedAt)}</dd></div>
        </dl>
      </header>
      <section class="summary-section">
        <h4>一、统计口径</h4>
        <div class="summary-stats">${statsHtml}</div>
        <p class="summary-copy">仅汇总统计区间内已手动录入的血糖记录。${esc(contextCopy)}以下数据仅用于回顾与复诊沟通，不作为治疗目标或诊断判断。</p>
      </section>
      <section class="summary-section">
        <h4>二、按测量时点分组的记录</h4>
        ${groupsHtml}
      </section>
      <section class="summary-section">
        <h4>三、希望复诊时讨论的记录（由我手动标记）</h4>
        ${flaggedHtml}
      </section>
      <section class="summary-section">
        <h4>四、我想在复诊时问的问题</h4>
        ${questionsHtml}
      </section>
      <p class="summary-disclaimer">说明：本摘要仅整理本人记录，不构成诊断、治疗建议或用药调整依据；请与医护人员共同解读。</p>
    </div>`;
}
function printSummary() {
  const host = $('#print-summary');
  if (!host) {
    toast('当前浏览器无法打印摘要');
    return;
  }
  host.innerHTML = renderSummaryHtml(currentSummary());
  document.body.classList.add('printing-summary');
  window.print();
}
function exportSummaryCsv() {
  const csv = toCsv(currentSummary().readings);
  download(`复诊记录-${isoDay()}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8', '血糖记录 CSV 已导出');
}
function download(filename, text, mime = 'text/plain;charset=utf-8', doneMessage = '摘要已下载') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(doneMessage);
}
window.addEventListener('afterprint', () => document.body.classList.remove('printing-summary'));

/* ---------- 弹窗表单 ---------- */
const itemRowMarkup = () => `
  <div class="item-row">
    <input class="item-name" type="text" maxlength="40" placeholder="例如：杂粮饭" aria-label="食物名称" autocomplete="off">
    <select class="item-portion" aria-label="份量">${PORTIONS.map(portion => `<option${portion === '适中' ? ' selected' : ''}>${portion}</option>`).join('')}</select>
    <button class="item-remove" type="button" data-action="remove-item-row" aria-label="移除这项食物">×</button>
  </div>`;
function addItemRow(focus = true) {
  const rows = $('#item-rows');
  if (!rows) return;
  if (rows.children.length >= MAX_MEAL_ITEMS) {
    toast(`一餐最多记录 ${MAX_MEAL_ITEMS} 项食物`);
    return;
  }
  rows.insertAdjacentHTML('beforeend', itemRowMarkup());
  if (focus) {
    const inputs = $$('.item-name', rows);
    inputs[inputs.length - 1].focus();
  }
}
function collectMealItems(form) {
  return $$('.item-row', form).slice(0, MAX_MEAL_ITEMS).map(row => {
    const nameInput = row.querySelector('.item-name');
    const portionInput = row.querySelector('.item-portion');
    return {
      name: cleanLine(nameInput ? nameInput.value : '', 40),
      portion: portionInput && PORTIONS.includes(portionInput.value) ? portionInput.value : '适中'
    };
  }).filter(item => item.name);
}
function scopeFieldMarkup(selected) {
  const current = SCOPES.some(item => item.key === selected) ? selected : 'reminder';
  return `<fieldset class="scope-fieldset">
    <legend>授权范围（默认最小授权）</legend>
    ${SCOPES.map(item => `
      <label class="scope-option">
        <input type="radio" name="scope" value="${item.key}" ${item.key === current ? 'checked' : ''}>
        <span><strong>${esc(item.label)}</strong><small>${esc(item.summary)}</small></span>
      </label>`).join('')}
  </fieldset>`;
}
function openDialog(mode, payload = {}) {
  const dialog = $('#app-dialog');
  const fields = $('#dialog-fields');
  const submit = $('#dialog-submit');
  const form = $('#dialog-form');
  const patientOnlyModes = ['meal', 'flag', 'summary', 'member', 'member-edit', 'reminder', 'appointment'];
  if (mode === 'reading') {
    if (!ensureProxy()) return;
  } else if (patientOnlyModes.includes(mode) && !ensurePatient()) {
    return;
  }
  form.dataset.mode = mode;
  form.dataset.memberId = '';
  submit.dataset.download = 'false';
  pendingMealPhoto = null;
  pendingFlagId = null;
  photoReadToken += 1;
  dialog.classList.toggle('summary-mode', mode === 'summary');
  if (mode === 'reading') {
    const proxyMember = viewAsMemberId ? activePreviewMember() : null;
    $('#dialog-eyebrow').textContent = proxyMember ? '家属代录 / 血糖' : '个人健康空间 / 血糖';
    $('#dialog-title').textContent = proxyMember ? '代录血糖' : '记录血糖';
    submit.textContent = proxyMember ? '保存代录' : '保存记录';
    fields.innerHTML = `
      <div class="form-grid">
        <div class="form-field"><label for="f-value">血糖值 (mmol/L) *</label><input id="f-value" name="value" type="number" min="0" max="80" step="0.1" required placeholder="例如 7.2"></div>
        <div class="form-field"><label for="f-context">测量时点 *</label><select id="f-context" name="context" required><option value="">请选择</option><option>空腹</option><option>早餐前</option><option>早餐后</option><option>午餐前</option><option>午餐后</option><option>晚餐前</option><option>晚餐后</option><option>睡前</option><option>其他</option></select></div>
        <div class="form-field"><label for="f-date">日期 *</label><input id="f-date" name="date" type="date" value="${isoDay()}" max="${isoDay()}" required></div>
        <div class="form-field"><label for="f-time">时间 *</label><input id="f-time" name="time" type="time" value="${new Date().toTimeString().slice(0, 5)}" required></div>
      </div>
      <div class="form-field"><label for="f-note">备注</label><textarea id="f-note" name="note" maxlength="300" placeholder="例如餐食、活动、身体感受"></textarea></div>
      <p class="form-hint">${proxyMember
        ? `你正在以“${esc(proxyMember.name)}”的身份代录，保存后会标注“由 ${esc(proxyMember.name)} 代录”。请确认数值由患者本人测量并提供；代录后不能修改或删除。`
        : '记录用于个人回顾与复诊沟通，不会自动判断是否异常。'}</p>`;
  } else if (mode === 'meal') {
    $('#dialog-eyebrow').textContent = '个人健康空间 / 餐食观察';
    $('#dialog-title').textContent = '记录一餐';
    submit.textContent = '保存餐食';
    fields.innerHTML = `
      <div class="form-grid">
        <div class="form-field"><label for="f-type">餐次 *</label><select id="f-type" name="type"><option>早餐</option><option>午餐</option><option>晚餐</option><option>加餐</option></select></div>
        <div class="form-field"><label for="f-name">餐食名称（可留空）</label><input id="f-name" name="name" maxlength="60" placeholder="留空则用食物名生成"></div>
        <div class="form-field"><label for="f-date">日期 *</label><input id="f-date" name="date" type="date" value="${isoDay()}" max="${isoDay()}" required></div>
        <div class="form-field"><label for="f-time">时间 *</label><input id="f-time" name="time" type="time" value="${new Date().toTimeString().slice(0, 5)}" required></div>
      </div>
      <div class="form-field">
        <span class="field-label">餐食照片（可选）</span>
        <label class="photo-picker"><input class="photo-input" id="f-photo" type="file" accept="image/*"><span>拍照 / 选择图片</span></label>
        <div class="photo-preview" id="photo-preview" hidden>
          <img id="photo-preview-img" alt="待保存的餐食照片预览">
          <button class="photo-remove" type="button" data-action="remove-pending-photo">移除照片</button>
        </div>
        <p class="form-hint">照片只保存在当前浏览器的本机数据库中，不会上传，也不会自动识别。</p>
      </div>
      <fieldset class="item-fieldset">
        <legend>食物与份量（可选）</legend>
        <div class="item-rows" id="item-rows"></div>
        <button class="item-add" type="button" data-action="add-item-row">＋ 添加食物</button>
        <p class="form-hint">份量按自己的感觉选“少 / 适中 / 多”即可，不需要精确克数。</p>
      </fieldset>
      <div class="form-grid">
        <div class="form-field"><label for="f-glucose">餐后测量值 (mmol/L)</label><input id="f-glucose" name="glucose" type="number" min="0" max="80" step="0.1" placeholder="可稍后补充"></div>
        <div class="form-field"><label for="f-meal-note">备注</label><input id="f-meal-note" name="note" maxlength="100" placeholder="活动、感受等"></div>
      </div>
      <p class="form-hint">餐食记录帮助回忆生活背景，不用于推断因果或生成饮食处方。</p>`;
    addItemRow(false);
  } else if (mode === 'flag') {
    const item = readings.find(entry => entry.id === payload.id);
    if (!item) {
      toast('这条记录已不存在');
      return;
    }
    pendingFlagId = item.id;
    $('#dialog-eyebrow').textContent = '个人健康空间 / 复诊准备';
    $('#dialog-title').textContent = item.followUp ? '修改复诊讨论标记' : '标记为复诊讨论';
    submit.textContent = '保存标记';
    fields.innerHTML = `
      <div class="flag-summary"><strong>${item.value.toFixed(1)} mmol/L</strong><span>${esc(item.context)} · ${esc(dateLabel(item))}</span></div>
      <div class="form-field"><label for="f-followup-reason">想和医生讨论什么？（可选）</label><textarea id="f-followup-reason" name="reason" maxlength="160" placeholder="例如：这周的午餐后读数想请医生帮我看看">${esc(item.followUpReason || '')}</textarea></div>
      <p class="form-hint">只有你手动标记的记录和填写的问题会进入复诊摘要，系统不会自动判断异常。</p>
      ${item.followUp ? '<button class="text-button appointment-clear" type="button" data-action="clear-followup">取消标记</button>' : ''}`;
  } else if (mode === 'summary') {
    $('#dialog-eyebrow').textContent = '个人健康空间 / 复诊准备';
    $('#dialog-title').textContent = '复诊摘要';
    submit.textContent = '下载文本摘要';
    submit.dataset.download = 'true';
    fields.innerHTML = `
      <p class="form-hint">以下内容由已录入数据整理，供你与医护人员沟通；不是诊断或治疗建议。</p>
      <div class="summary-output" id="summary-output">${renderSummaryHtml(currentSummary())}</div>
      <div class="summary-tools">
        <button class="button button-outline" type="button" data-action="print-summary">打印 / 存为 PDF</button>
        <button class="button button-outline" type="button" data-action="export-csv">导出 CSV</button>
      </div>`;
  } else if (mode === 'member') {
    const isReinvite = Boolean(payload.name);
    const preferredRelation = payload.relation || '家人';
    const relationOptions = MEMBER_RELATIONS.includes(payload.relation) || !payload.relation
      ? MEMBER_RELATIONS
      : [payload.relation, ...MEMBER_RELATIONS];
    $('#dialog-eyebrow').textContent = '家庭协作 / 授权';
    $('#dialog-title').textContent = isReinvite ? '重新邀请协作成员' : '添加协作成员';
    submit.textContent = isReinvite ? '创建新邀请' : '创建邀请';
    fields.innerHTML = `
      <div class="form-field"><label for="f-member-name">家人称呼 *</label><input id="f-member-name" name="name" required maxlength="24" placeholder="例如：女儿" value="${esc(payload.name || '')}"></div>
      <div class="form-field"><label for="f-member-relation">关系</label><select id="f-member-relation" name="relation">${relationOptions.map(option => `<option${option === preferredRelation ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select></div>
      ${scopeFieldMarkup('reminder')}
      <p class="form-hint">保存后生成一条“待接受”邀请，有效 72 小时；邀请、接受与撤回只在当前浏览器模拟，不会发送真实链接或共享数据。${isReinvite ? '重新邀请会新建一条记录，原记录保留为已撤回。' : ''}</p>`;
  } else if (mode === 'member-edit') {
    const member = familyMembers.find(item => item.id === payload.id && item.id !== 'self');
    if (!member) {
      toast('该成员记录不存在');
      return;
    }
    form.dataset.memberId = member.id;
    $('#dialog-eyebrow').textContent = '家庭协作 / 授权';
    $('#dialog-title').textContent = '调整授权范围';
    submit.textContent = '保存授权';
    fields.innerHTML = `
      <div class="member-edit-summary"><span class="family-member-avatar">${esc(member.name.slice(0, 1))}</span><div><strong>${esc(member.name)}</strong><small>${esc(member.relation)} · 当前授权：${esc(scopeLabelOf(member.scope))}</small></div></div>
      ${scopeFieldMarkup(member.scope)}
      <p class="form-hint">保存后立即按新的范围生效；如需完全终止协作，请回到成员列表选择“撤回授权”。家属不能管理授权或修改已存记录。</p>`;
  } else if (mode === 'reminder') {
    $('#dialog-eyebrow').textContent = '家庭协作 / 提醒';
    $('#dialog-title').textContent = '新建家庭提醒';
    submit.textContent = '保存提醒';
    const selfMember = familyMembers.find(member => member.id === 'self');
    const assigneeOptions = [
      `<option value="self">${esc(selfMember ? selfMember.name : '我（本人）')}</option>`,
      ...familyMembers
        .filter(member => member.id !== 'self' && effectiveMemberStatus(member) === 'active')
        .map(member => `<option value="${esc(member.id)}">${esc(member.name)}</option>`)
    ].join('');
    fields.innerHTML = `<div class="form-field"><label for="f-reminder-title">提醒内容 *</label><input id="f-reminder-title" name="title" required maxlength="60" placeholder="例如：整理复诊时想讨论的问题"></div><div class="form-grid"><div class="form-field"><label for="f-reminder-date">日期 *</label><input id="f-reminder-date" name="date" type="date" value="${isoDay()}" required></div><div class="form-field"><label for="f-reminder-assignee">协作成员</label><select id="f-reminder-assignee" name="assignee">${assigneeOptions}</select></div></div><p class="form-hint">仅可分配给本人或“协作中”的成员；可用于安排测量记录、复诊准备等日常事项，不包含用药剂量建议。</p>`;
  } else if (mode === 'appointment') {
    $('#dialog-eyebrow').textContent = '个人健康空间 / 复诊准备';
    $('#dialog-title').textContent = appointment ? '修改复诊时间' : '填写复诊时间';
    submit.textContent = '保存复诊时间';
    const minDate = appointment && appointment.date < isoDay() ? appointment.date : isoDay();
    fields.innerHTML = `
      <div class="form-grid">
        <div class="form-field"><label for="f-appointment-date">下次复诊日期 *</label><input id="f-appointment-date" name="date" type="date" value="${appointment ? appointment.date : ''}" min="${minDate}" required></div>
        <div class="form-field"><label for="f-appointment-time">复诊时间 *</label><input id="f-appointment-time" name="time" type="time" value="${appointment ? appointment.time : '09:30'}" required></div>
      </div>
      <p class="form-hint">复诊日期和时间只保存在当前浏览器，用于在总览和血糖与复诊页显示倒计时；不会发送系统通知，也不会同步给家庭成员。</p>
      ${appointment ? '<button class="text-button appointment-clear" type="button" data-action="clear-appointment">清除复诊时间</button>' : ''}`;
  }
  dialog.showModal();
  const firstField = fields.querySelector('input:not([type="hidden"]), select, textarea');
  (firstField || submit).focus();
}
function closeDialog() {
  pendingMealPhoto = null;
  pendingFlagId = null;
  photoReadToken += 1;
  $('#app-dialog').close();
  $('#dialog-submit').dataset.download = 'false';
}

/* ---------- 视图与刷新 ---------- */
function lockViewMarkup(view, member) {
  const viewLabel = { overview: '今日总览', records: '血糖与复诊', meals: '餐食观察' }[view] || '这个页面';
  const info = member ? scopeInfoOf(member.scope) : SCOPES[0];
  const who = member
    ? `${esc(member.name)}（${esc(info.label)}）`
    : '当前家属';
  return `
    <div class="view-lock-card panel">
      <span class="view-lock-icon" aria-hidden="true">⌑</span>
      <p class="eyebrow">未获授权</p>
      <h2>「${esc(viewLabel)}」未向当前家属开放</h2>
      <p>${who} 未获授权查看血糖、餐食记录与趋势，因此这里不显示患者本人的任何数据。</p>
      <p>如确实需要查看，请由患者本人在「家庭协作与提醒」中调整授权范围；本原型不会发送真实申请，家属也不能自行提升权限。</p>
      <div class="view-lock-actions">
        <button class="button button-dark" type="button" data-navigate="family">返回家庭协作</button>
        <button class="button button-outline" type="button" data-action="exit-preview">退出家属预览</button>
      </div>
      <p class="lock-note">本页为本地模拟的权限反馈，不是真实登录或服务端鉴权。</p>
    </div>`;
}
function applyViewMode() {
  const shell = $('#app-shell');
  if (!shell) return;
  const preview = Boolean(viewAsMemberId);
  const member = activePreviewMember();
  const proxy = Boolean(member && hasPermission(member, 'proxyRecord'));
  shell.classList.toggle('preview-mode', preview);
  shell.classList.toggle('preview-proxy', proxy);

  const banner = $('#preview-banner');
  if (banner) {
    banner.hidden = !preview;
    const text = $('#preview-banner-text');
    if (text) {
      text.textContent = preview
        ? (member
          ? `正在以 ${member.name}（${scopeInfoOf(member.scope).label}）的身份预览，仅用于演示授权边界，不是真实登录。`
          : '当前家属视角已失效。')
        : '';
    }
  }

  ['overview', 'records', 'meals'].forEach(view => {
    const panel = $(`#view-${view}`);
    if (!panel) return;
    const allowed = !preview || Boolean(member && canAccessView(member, view));
    panel.classList.toggle('view-locked', !allowed);
    const lock = $(`#lock-${view}`);
    if (lock) {
      lock.hidden = allowed;
      lock.innerHTML = allowed ? '' : lockViewMarkup(view, member);
    }
  });

  const patientFamily = $('#family-patient-view');
  const previewFamily = $('#family-preview-view');
  if (patientFamily) patientFamily.hidden = preview;
  if (previewFamily) previewFamily.hidden = !preview;

  const label = $('.clinic-view-label');
  if (label) {
    label.innerHTML = preview
      ? `<i></i>家属视角 · ${esc(member ? member.name : '已失效')}（模拟）`
      : '<i></i>患者视图 · 本机保存';
  }
  const profileRole = $('.profile-button small');
  if (profileRole) profileRole.textContent = preview ? '家属视角预览' : '患者视图';

  $$('[data-action="add-reading"]').forEach(button => {
    const patientLabel = button.dataset.labelPatient || button.textContent.replace('＋', '').trim();
    button.dataset.labelPatient = patientLabel;
    button.innerHTML = `<span class="plus">＋</span>${proxy ? '代录血糖' : esc(patientLabel)}`;
  });
}
function renderCharts() {
  if (!canViewRecordsNow()) {
    ['#glucose-chart', '#family-glucose-chart'].forEach(selector => {
      const svg = $(selector);
      if (svg) svg.innerHTML = '';
    });
    return;
  }
  const entries = filterLastWeek(scopedReadings(), isoDay());
  renderChart(entries, { includeFamily: !viewAsMemberId });
}
function switchView(view) {
  ensurePreviewValidity();
  applyViewMode();
  $$('.view-panel').forEach(panel => panel.classList.toggle('active', panel.id === `view-${view}`));
  $$('.nav-item').forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const button = $(`.nav-item[data-view="${view}"]`);
  $('#topbar-title').textContent = view === 'family' ? '家庭协作与提醒' : button ? button.textContent.trim() : '今日总览';
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  renderCharts();
}
function syncMealFilter() {
  $$('.segment').forEach(button => {
    const active = button.dataset.mealFilter === mealFilter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}
function setMealFilter(filter) {
  mealFilter = filter;
  syncMealFilter();
  renderMeals();
}
const safeRender = (label, render) => {
  try {
    render();
  } catch (error) {
    console.error(`[澄糖] ${label}渲染失败`, error);
  }
};
function refresh() {
  ensurePreviewValidity();
  persist();
  applyViewMode();
  safeRender('指标', renderMetrics);
  safeRender('记录筛选选项', renderReadingFilterOptions);
  safeRender('记录表', renderReadings);
  safeRender('最近动态', renderRecent);
  safeRender('餐食', renderMeals);
  safeRender('家庭协作', renderFamily);
  safeRender('问题清单', renderQuestions);
  safeRender('复诊清单', renderPrepReview);
  safeRender('复诊倒计时', renderAppointment);
}

/* ---------- 初始化与事件 ---------- */
renderDateHeader();
$$('.nav-item').forEach(button => button.addEventListener('click', () => switchView(button.dataset.view)));
document.addEventListener('click', event => {
  const navigate = event.target.closest('[data-navigate]');
  if (navigate) {
    switchView(navigate.dataset.navigate);
    return;
  }
  if (event.target.closest('[data-action="exit-preview"]')) exitPreview();
});
$$('[data-action="add-reading"]').forEach(button => button.addEventListener('click', () => openDialog('reading')));
$$('[data-action="add-meal"]').forEach(button => button.addEventListener('click', () => openDialog('meal')));
$$('[data-action="make-summary"]').forEach(button => button.addEventListener('click', () => openDialog('summary')));
$$('[data-action="add-member"]').forEach(button => button.addEventListener('click', () => openDialog('member')));
$$('[data-action="add-reminder"]').forEach(button => button.addEventListener('click', () => openDialog('reminder')));
$$('[data-action="edit-appointment"]').forEach(button => button.addEventListener('click', () => openDialog('appointment')));
$$('[data-action="close-dialog"]').forEach(button => button.addEventListener('click', closeDialog));

$('#dialog-fields').addEventListener('input', event => {
  if (event.target && typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
});

$('#dialog-fields').addEventListener('change', async event => {
  if (!event.target || event.target.id !== 'f-photo') return;
  const input = event.target;
  const file = input.files && input.files[0];
  if (!file) return;
  const token = ++photoReadToken;
  try {
    const dataUrl = await readPhotoFile(file);
    if (token !== photoReadToken) return;
    if ($('#dialog-form').dataset.mode !== 'meal' || !$('#photo-preview')) return;
    pendingMealPhoto = dataUrl;
    const preview = $('#photo-preview');
    const previewImage = $('#photo-preview-img');
    if (previewImage) previewImage.src = dataUrl;
    if (preview) preview.hidden = false;
    toast('照片已选好，保存后存入本机');
  } catch (error) {
    if (token !== photoReadToken) return;
    input.value = '';
    if (!pendingMealPhoto) {
      const preview = $('#photo-preview');
      const previewImage = $('#photo-preview-img');
      if (previewImage) previewImage.removeAttribute('src');
      if (preview) preview.hidden = true;
    }
    toast(error && error.message === 'size' ? '图片超过 15 MB，请换一张小一些的' : '无法读取这张图片，请换一张 JPG 或 PNG 图片');
  }
});

$('#dialog-fields').addEventListener('click', event => {
  if (event.target.closest('[data-action="clear-appointment"]')) {
    appointment = null;
    const cleared = persistAppointment();
    closeDialog();
    renderAppointment();
    toast(cleared ? '已清除复诊时间' : '已清除复诊时间，但当前浏览器无法保存设置');
    return;
  }
  if (event.target.closest('[data-action="print-summary"]')) {
    printSummary();
    return;
  }
  if (event.target.closest('[data-action="export-csv"]')) {
    exportSummaryCsv();
    return;
  }
  if (event.target.closest('[data-action="clear-followup"]')) {
    const id = pendingFlagId;
    const item = readings.find(entry => entry.id === id);
    if (item) {
      item.followUp = false;
      item.followUpReason = '';
    }
    closeDialog();
    refresh();
    restoreFollowupFocus(id);
    toast('已取消复诊讨论标记');
    return;
  }
  if (event.target.closest('[data-action="add-item-row"]')) {
    addItemRow(true);
    return;
  }
  const removeRow = event.target.closest('[data-action="remove-item-row"]');
  if (removeRow) {
    const row = removeRow.closest('.item-row');
    const rows = $('#item-rows');
    if (!row || !rows) return;
    if (rows.children.length <= 1) {
      const nameInput = row.querySelector('.item-name');
      const portionInput = row.querySelector('.item-portion');
      if (nameInput) {
        nameInput.value = '';
        nameInput.focus();
      }
      if (portionInput) portionInput.value = '适中';
    } else {
      const neighbor = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      const target = (neighbor && neighbor.querySelector('.item-name')) || $('.item-add', $('#dialog-fields'));
      if (target) target.focus();
    }
    return;
  }
  if (event.target.closest('[data-action="remove-pending-photo"]')) {
    pendingMealPhoto = null;
    photoReadToken += 1;
    const input = $('#f-photo');
    const preview = $('#photo-preview');
    const previewImage = $('#photo-preview-img');
    if (input) input.value = '';
    if (previewImage) previewImage.removeAttribute('src');
    if (preview) preview.hidden = true;
    if (input) input.focus();
  }
});

$('#dialog-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = $('#dialog-submit');
  const mode = form.dataset.mode;
  if (submit.dataset.download === 'true') {
    if (!ensurePatient()) return;
    download(`复诊沟通摘要-${isoDay()}.txt`, formatSummaryText(currentSummary()));
    closeDialog();
    return;
  }
  const data = Object.fromEntries(new FormData(form).entries());
  const requireText = (field, message) => {
    const input = form.elements[field];
    const value = cleanLine(data[field], 80);
    if (!value) {
      if (input) {
        input.setCustomValidity(message);
        input.reportValidity();
        input.focus();
      } else {
        toast(message);
      }
      return null;
    }
    if (input) input.setCustomValidity('');
    return value;
  };
  if (mode === 'flag') {
    if (!ensurePatient()) {
      closeDialog();
      return;
    }
    const item = readings.find(entry => entry.id === pendingFlagId);
    if (!item) {
      closeDialog();
      toast('这条记录已不存在');
      return;
    }
    const id = item.id;
    item.followUp = true;
    item.followUpReason = cleanLine(data.reason, 160);
    closeDialog();
    refresh();
    restoreFollowupFocus(id);
    toast('已标记为复诊讨论');
    return;
  }
  if (mode === 'reading') {
    if (!ensureProxy()) {
      closeDialog();
      return;
    }
    const value = toNumber(data.value);
    if (!Number.isFinite(value) || value < 0 || value > 80 || !isIsoDate(data.date) || !isTime(data.time) || !data.context) {
      toast('请检查血糖值、日期和时间');
      return;
    }
    const proxyMember = viewAsMemberId ? activePreviewMember() : null;
    readings.push({
      id: createId('r'),
      date: data.date,
      time: data.time,
      value,
      context: cleanLine(data.context, 20),
      note: cleanNote(data.note, 300),
      followUp: false,
      followUpReason: '',
      source: proxyMember ? 'proxy' : 'manual',
      recordedBy: proxyMember ? proxyMember.id : '',
      recordedByName: proxyMember ? proxyMember.name : ''
    });
    resetReadingFilters();
    closeDialog();
    refresh();
    toast(proxyMember ? `已代录血糖记录（标注由 ${proxyMember.name} 代录）` : '血糖记录已保存');
    return;
  }
  if (mode === 'meal') {
    if (!ensurePatient()) {
      closeDialog();
      return;
    }
    if (!isIsoDate(data.date) || !isTime(data.time) || !MEAL_TYPES.includes(data.type)) {
      toast('请检查餐食信息');
      return;
    }
    const items = collectMealItems(form);
    let name = cleanLine(data.name, 60);
    if (!name && items.length) name = items.slice(0, 2).map(item => item.name).join(' · ').slice(0, 60);
    if (!name) {
      const input = form.elements.name;
      const message = '请填写餐食名称，或至少添加一项食物';
      if (input) {
        input.setCustomValidity(message);
        input.reportValidity();
        input.focus();
      } else {
        toast(message);
      }
      return;
    }
    if (form.elements.name) form.elements.name.setCustomValidity('');
    const glucoseText = String(data.glucose ?? '').trim();
    const glucose = glucoseText === '' ? null : toNumber(glucoseText);
    if (glucose !== null && (!Number.isFinite(glucose) || glucose < 0 || glucose > 80)) {
      const input = form.elements.glucose;
      if (input) {
        input.setCustomValidity('请输入 0–80 之间的数值');
        input.reportValidity();
        input.focus();
      }
      return;
    }
    const photo = pendingMealPhoto;
    const meal = {
      id: createId('m'),
      date: data.date,
      time: data.time,
      type: data.type,
      name,
      foods: items.map(item => `${item.name}（${item.portion}）`).join('、').slice(0, 400),
      items,
      glucose,
      note: cleanNote(data.note, 200),
      photo: false
    };
    meals.push(meal);
    mealFilter = 'all';
    syncMealFilter();
    closeDialog();
    refresh();
    if (!photo) {
      toast('餐食记录已保存');
      return;
    }
    try {
      await saveMealPhoto(meal.id, photo);
      photoCache.set(meal.id, photo);
      meal.photo = true;
      persist();
      renderMeals();
      toast('餐食记录与照片已保存到本机');
    } catch {
      toast('餐食记录已保存，但照片未能存入本机');
    }
    return;
  }
  if (mode === 'member') {
    if (!ensurePatient()) {
      closeDialog();
      return;
    }
    const name = requireText('name', '请填写家人称呼');
    if (!name) return;
    const scope = SCOPES.some(item => item.key === data.scope) ? data.scope : 'reminder';
    const invitation = createMemberInvitation({
      id: createId('member'),
      name,
      relation: cleanLine(data.relation, 20) || '家人',
      scope
    });
    if (!invitation) {
      toast('请检查成员信息');
      return;
    }
    familyMembers.push(invitation);
    closeDialog();
    refresh();
    toast('已创建本机模拟邀请（72 小时内有效），等待对方确认');
    return;
  }
  if (mode === 'member-edit') {
    if (!ensurePatient()) {
      closeDialog();
      return;
    }
    const member = familyMembers.find(item => item.id === form.dataset.memberId && item.id !== 'self');
    if (!member) {
      closeDialog();
      toast('该成员记录不存在');
      return;
    }
    if (!SCOPES.some(item => item.key === data.scope)) {
      toast('请选择有效的授权范围');
      return;
    }
    member.scope = data.scope;
    closeDialog();
    refresh();
    toast(`已更新“${member.name}”的授权范围：${scopeLabelOf(member.scope)}`);
    return;
  }
  if (mode === 'reminder') {
    if (!ensurePatient()) {
      closeDialog();
      return;
    }
    const title = requireText('title', '请填写提醒内容');
    if (!title) return;
    if (!isIsoDate(data.date)) {
      toast('请选择有效的提醒日期');
      return;
    }
    const assigneeMember = familyMembers.find(member => member.id === data.assignee && member.id !== 'self');
    const assignee = assigneeMember && effectiveMemberStatus(assigneeMember) === 'active' ? assigneeMember.id : 'self';
    familyReminders.push({
      id: createId('reminder'),
      title,
      date: data.date,
      assignee,
      done: false
    });
    closeDialog();
    refresh();
    toast('家庭提醒已保存');
    return;
  }
  if (mode === 'appointment') {
    if (!ensurePatient()) {
      closeDialog();
      return;
    }
    if (!isIsoDate(data.date) || !isTime(data.time)) {
      toast('请选择有效的复诊日期和时间');
      return;
    }
    appointment = { date: data.date, time: data.time };
    const saved = persistAppointment();
    closeDialog();
    renderAppointment();
    toast(saved ? '复诊时间已保存' : '复诊时间已更新，但当前浏览器无法长期保存');
  }
});

$('#question-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!ensurePatient()) return;
  const input = $('#question-input');
  const text = cleanLine(input.value, 160);
  if (!text) {
    input.setCustomValidity('请先写下想问的问题');
    input.reportValidity();
    input.focus();
    return;
  }
  input.setCustomValidity('');
  if (questions.length >= MAX_QUESTIONS) {
    toast(`问题最多保存 ${MAX_QUESTIONS} 条`);
    return;
  }
  questions.push({ id: createId('q'), text });
  input.value = '';
  refresh();
  input.focus();
  toast('问题已添加');
});
$('#question-input').addEventListener('input', event => event.target.setCustomValidity(''));
function focusQuestionButton(id, preferredDirection) {
  const row = [...document.querySelectorAll('[data-question-item]')].find(el => el.dataset.questionItem === id);
  if (!row) return;
  const direction = preferredDirection === 'up' ? 'up' : 'down';
  const preferred = row.querySelector(`[data-direction="${direction}"]`);
  if (preferred && !preferred.disabled) {
    preferred.focus();
    return;
  }
  const other = row.querySelector(`[data-direction="${direction === 'up' ? 'down' : 'up'}"]`);
  if (other && !other.disabled) {
    other.focus();
    return;
  }
  const remove = row.querySelector('[data-delete-question]');
  if (remove) remove.focus();
}
$('#question-list').addEventListener('click', event => {
  if (!ensurePatient()) return;
  const moveButton = event.target.closest('[data-move-question]');
  if (moveButton) {
    const id = moveButton.dataset.moveQuestion;
    const direction = moveButton.dataset.direction;
    const next = moveItem(questions, id, direction);
    if (next === questions) return;
    questions = next;
    refresh();
    focusQuestionButton(id, direction);
    toast(direction === 'up' ? '问题已上移' : '问题已下移');
    return;
  }
  const button = event.target.closest('[data-delete-question]');
  if (!button) return;
  const item = questions.find(entry => entry.id === button.dataset.deleteQuestion);
  if (!item) return;
  if (!window.confirm(`确定删除问题“${item.text}”吗？`)) return;
  questions = questions.filter(entry => entry.id !== item.id);
  refresh();
  const input = $('#question-input');
  if (input) input.focus();
  toast('问题已删除');
});

$('#reading-search').addEventListener('input', renderReadings);
$('#reading-filter-context')?.addEventListener('change', renderReadings);
$('#reading-filter-range')?.addEventListener('change', renderReadings);
$('#reading-filter-reset')?.addEventListener('click', () => {
  const search = $('#reading-search');
  const contextSelect = $('#reading-filter-context');
  const rangeSelect = $('#reading-filter-range');
  if (search) search.value = '';
  if (contextSelect) contextSelect.value = 'all';
  if (rangeSelect) rangeSelect.value = 'all';
  renderReadings();
  if (search) search.focus();
});

function restoreFollowupFocus(id) {
  if (!id) return;
  const target = [...document.querySelectorAll('[data-followup]')].find(button => button.dataset.followup === id);
  if (target) target.focus();
}

$('#reading-table-body').addEventListener('click', event => {
  if (!ensurePatient()) return;
  const flag = event.target.closest('[data-followup]');
  if (flag) {
    openDialog('flag', { id: flag.dataset.followup });
    return;
  }
  const button = event.target.closest('[data-delete-reading]');
  if (!button) return;
  const item = readings.find(entry => entry.id === button.dataset.deleteReading);
  if (!item) return;
  if (!window.confirm(`确定删除 ${dateLabel(item)} 的 ${item.value.toFixed(1)} mmol/L 记录吗？删除后无法恢复。`)) return;
  readings = readings.filter(entry => entry.id !== item.id);
  refresh();
  toast('记录已删除');
});

let photoDialogTrigger = null;
function openPhotoDialog(src, alt, trigger) {
  const dialog = $('#photo-dialog');
  const image = $('#photo-dialog-img');
  if (!dialog || !image) return;
  photoDialogTrigger = trigger || null;
  image.src = src;
  image.alt = alt;
  if (!dialog.open) dialog.showModal();
  const close = $('.photo-dialog-close', dialog);
  if (close) close.focus();
}
function closePhotoDialog() {
  const dialog = $('#photo-dialog');
  if (dialog && dialog.open) dialog.close();
}

$('#meal-list').addEventListener('click', event => {
  const photoButton = event.target.closest('[data-view-photo]');
  if (photoButton) {
    const src = photoCache.get(photoButton.dataset.viewPhoto);
    if (!src) return;
    const meal = meals.find(item => item.id === photoButton.dataset.viewPhoto);
    openPhotoDialog(src, meal ? `${meal.name} 的餐食照片` : '餐食照片', photoButton);
    return;
  }
  const button = event.target.closest('[data-delete-meal]');
  if (!button) return;
  if (!ensurePatient()) return;
  const meal = meals.find(item => item.id === button.dataset.deleteMeal);
  if (!meal) return;
  const photoNote = meal.photo ? '照片也会一并删除，' : '';
  if (!window.confirm(`确定删除 ${dateLabel(meal)} 的${meal.type}记录“${meal.name}”吗？${photoNote}删除后无法恢复。`)) return;
  meals = meals.filter(item => item.id !== meal.id);
  photoCache.delete(meal.id);
  refresh();
  if (meal.photo) deleteMealPhoto(meal.id).catch(() => {});
  toast('餐食记录已删除');
});

$$('[data-meal-filter]').forEach(button => button.addEventListener('click', () => setMealFilter(button.dataset.mealFilter)));

$('#family-reminder-list').addEventListener('change', event => {
  const input = event.target.closest('[data-toggle-reminder]');
  if (!input) return;
  if (!ensurePatient()) {
    refresh();
    return;
  }
  const reminder = familyReminders.find(item => item.id === input.dataset.toggleReminder);
  if (!reminder) return;
  reminder.done = input.checked;
  refresh();
  const restored = [...document.querySelectorAll('[data-toggle-reminder]')].find(el => el.dataset.toggleReminder === reminder.id);
  if (restored) restored.focus();
});
$('#family-reminder-list').addEventListener('click', event => {
  const button = event.target.closest('[data-delete-reminder]');
  if (!button) return;
  if (!ensurePatient()) return;
  const reminder = familyReminders.find(item => item.id === button.dataset.deleteReminder);
  if (!reminder) return;
  if (!window.confirm(`确定删除提醒“${reminder.title}”吗？`)) return;
  familyReminders = familyReminders.filter(item => item.id !== reminder.id);
  refresh();
  toast('提醒已删除');
});
$('#family-preview-view').addEventListener('change', event => {
  const input = event.target.closest('[data-toggle-reminder]');
  if (!input) return;
  const member = activePreviewMember();
  const reminder = familyReminders.find(item => item.id === input.dataset.toggleReminder);
  if (!member || !reminder || reminder.assignee !== member.id) {
    refresh();
    return;
  }
  reminder.done = input.checked;
  refresh();
  const restored = [...document.querySelectorAll('#family-own-reminders [data-toggle-reminder]')].find(el => el.dataset.toggleReminder === reminder.id);
  if (restored) restored.focus();
  toast(input.checked ? '提醒已标记完成' : '提醒已恢复为待完成');
});
$('#family-members').addEventListener('click', event => {
  if (!ensurePatient()) return;
  const previewButton = event.target.closest('[data-preview-member]');
  if (previewButton) {
    enterPreview(previewButton.dataset.previewMember);
    return;
  }
  const editButton = event.target.closest('[data-edit-member]');
  if (editButton) {
    openDialog('member-edit', { id: editButton.dataset.editMember });
    return;
  }
  const acceptButton = event.target.closest('[data-accept-member]');
  if (acceptButton) {
    const member = familyMembers.find(item => item.id === acceptButton.dataset.acceptMember && item.id !== 'self');
    if (!member) return;
    if (effectiveMemberStatus(member) !== 'invited') {
      refresh();
      toast('该邀请已失效，请重新邀请');
      return;
    }
    member.status = 'active';
    member.respondedAt = new Date().toISOString();
    refresh();
    toast(`已模拟接受邀请：${member.name}（${scopeLabelOf(member.scope)}）`);
    return;
  }
  const rejectButton = event.target.closest('[data-reject-member]');
  if (rejectButton) {
    const member = familyMembers.find(item => item.id === rejectButton.dataset.rejectMember && item.id !== 'self');
    if (!member) return;
    if (effectiveMemberStatus(member) !== 'invited') {
      refresh();
      return;
    }
    member.status = 'rejected';
    member.respondedAt = new Date().toISOString();
    refresh();
    toast(`已模拟拒绝邀请：${member.name}`);
    return;
  }
  const revokeInviteButton = event.target.closest('[data-revoke-invite]');
  if (revokeInviteButton) {
    const member = familyMembers.find(item => item.id === revokeInviteButton.dataset.revokeInvite && item.id !== 'self');
    if (!member) return;
    if (!window.confirm(`确定撤回发给“${member.name}”的邀请吗？撤回后该邀请立即失效。`)) return;
    member.status = 'revoked';
    member.revokedAt = new Date().toISOString();
    refresh();
    toast(`已撤回对“${member.name}”的邀请`);
    return;
  }
  const revokeButton = event.target.closest('[data-revoke-member]');
  if (revokeButton) {
    const member = familyMembers.find(item => item.id === revokeButton.dataset.revokeMember && item.id !== 'self');
    if (!member) return;
    if (!window.confirm(`确定撤回对“${member.name}”的全部授权吗？撤回立即生效，该成员将无法查看提醒、记录或代录；已分配给该成员的提醒会转交给你。`)) return;
    member.status = 'revoked';
    member.revokedAt = new Date().toISOString();
    familyReminders = familyReminders.map(item => (
      item.assignee === member.id ? { ...item, assignee: 'self' } : item
    ));
    refresh();
    toast(`已撤回对“${member.name}”的授权，立即生效`);
    return;
  }
  const reinviteButton = event.target.closest('[data-reinvite-member]');
  if (reinviteButton) {
    const member = familyMembers.find(item => item.id === reinviteButton.dataset.reinviteMember && item.id !== 'self');
    if (!member) return;
    openDialog('member', { name: member.name, relation: member.relation });
    return;
  }
  const deleteButton = event.target.closest('[data-delete-member]');
  if (deleteButton) {
    const member = familyMembers.find(item => item.id === deleteButton.dataset.deleteMember && item.id !== 'self');
    if (!member) return;
    const status = effectiveMemberStatus(member);
    if (status === 'active' || status === 'invited') {
      toast('请先撤回授权或撤回邀请，再删除这条成员记录');
      return;
    }
    if (!window.confirm(`确定删除“${member.name}”这条已失效的成员记录吗？`)) return;
    familyMembers = familyMembers.filter(item => item.id !== member.id);
    refresh();
    toast('成员记录已删除');
  }
});
$('#app-dialog').addEventListener('click', event => {
  if (event.target === $('#app-dialog')) closeDialog();
});
$('#app-dialog').addEventListener('close', () => {
  pendingMealPhoto = null;
  pendingFlagId = null;
  $('#dialog-submit').dataset.download = 'false';
});
$('#photo-dialog').addEventListener('click', event => {
  const dialog = $('#photo-dialog');
  if (event.target === dialog || event.target.closest('[data-action="close-photo"]')) closePhotoDialog();
});
$('#photo-dialog').addEventListener('close', () => {
  const image = $('#photo-dialog-img');
  if (image) image.removeAttribute('src');
  if (photoDialogTrigger && document.contains(photoDialogTrigger)) photoDialogTrigger.focus();
  photoDialogTrigger = null;
});

const initialView = location.hash.slice(1);
if (VALID_VIEWS.includes(initialView)) switchView(initialView);
window.addEventListener('hashchange', () => {
  const view = location.hash.slice(1);
  if (VALID_VIEWS.includes(view)) switchView(view);
});
window.addEventListener('resize', () => renderCharts());

let hasDemoSession = false;
try {
  hasDemoSession = sessionStorage.getItem(KEYS.session) === 'patient';
} catch {
  toast('当前浏览器无法读取演示登录状态');
}
$('#login-screen').hidden = hasDemoSession;
$('#app-shell').hidden = !hasDemoSession;
$('#demo-login-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    sessionStorage.setItem(KEYS.session, 'patient');
  } catch {
    toast('当前浏览器无法保存演示登录状态');
    return;
  }
  $('#login-screen').hidden = true;
  $('#app-shell').hidden = false;
  viewAsMemberId = null;
  resetReadingFilters();
  refresh();
  switchView('overview');
});
$('#logout-button').addEventListener('click', () => {
  viewAsMemberId = null;
  resetReadingFilters();
  try {
    sessionStorage.removeItem(KEYS.session);
  } catch {
    toast('当前浏览器无法清除演示登录状态');
  }
  $('#app-shell').hidden = true;
  $('#login-screen').hidden = false;
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    renderAppointment();
    checkDateChange();
  }
});
setInterval(() => {
  renderAppointment();
  checkDateChange();
}, 60 * 1000);

syncMealFilter();
refresh();
loadMealPhotos();
