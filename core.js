/* 澄糖 · 纯函数模块：日期、统计、复诊摘要与 CSV。
   不依赖 DOM，可同时在浏览器（classic script）和 Node 测试中使用。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChengTangCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const CONTEXT_ORDER = ['空腹', '早餐前', '早餐后', '午餐前', '午餐后', '晚餐前', '晚餐后', '睡前', '其他'];
  const SUMMARY_TITLE = '复诊沟通摘要（近 7 天）';
  // 记录列表的时间范围筛选：key 用于 select，days 为含今天在内的自然日数，null 表示不限
  const READING_RANGES = [
    { key: '7', label: '近 7 天', days: 7 },
    { key: '30', label: '近 30 天', days: 30 },
    { key: 'all', label: '全部时间', days: null }
  ];

  /* ---------- 日期与文本 ---------- */
  const pad2 = value => String(value).padStart(2, '0');

  // 本地年月日，避免 toISOString 的 UTC 偏移；now 可注入以便测试
  function isoDay(offset = 0, now = new Date()) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() - offset);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function isIsoDate(value) {
    if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function isTime(value) {
    return typeof value === 'string' && TIME_RE.test(value);
  }

  function localDate(dateStr, timeStr = '12:00') {
    if (!isIsoDate(dateStr)) return null;
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hour, minute] = (isTime(timeStr) ? timeStr : '12:00').split(':').map(Number);
    const date = new Date(year, month - 1, day, hour, minute);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function dateLabel(entry, withTime = true) {
    const dateStr = typeof entry === 'string' ? entry : entry && entry.date;
    const timeStr = typeof entry === 'string' ? '' : entry && entry.time;
    const date = localDate(dateStr, timeStr || '12:00');
    if (!date) return '日期未知';
    const day = `${date.getMonth() + 1}月${date.getDate()}日`;
    return withTime && timeStr ? `${day} ${timeStr}` : day;
  }

  function formatShortDate(dateStr) {
    const date = localDate(dateStr);
    return date ? `${date.getMonth() + 1}月${date.getDate()}日` : String(dateStr || '');
  }

  function formatLocalDateTime(date = new Date()) {
    return `${isoDay(0, date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function cleanLine(value, max = 100) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  }

  /* ---------- 时间窗口与统计 ---------- */
  function lastWeekRange(today = isoDay()) {
    const base = localDate(today, '12:00');
    if (!base) return { from: today, to: today };
    return { from: isoDay(6, base), to: today };
  }

  // 近 7 天（含今天），未来日期与更早记录不计入
  function filterLastWeek(readings, today = isoDay()) {
    const { from, to } = lastWeekRange(today);
    return (Array.isArray(readings) ? readings : []).filter(item => (
      item && isIsoDate(item.date) && item.date >= from && item.date <= to
    ));
  }

  // 已录入读数包含的测量时点：按固定顺序排列，旧数据里的自定义时点追加在后
  function listContexts(readings) {
    const seen = new Set();
    (Array.isArray(readings) ? readings : []).forEach(item => {
      const context = item && typeof item.context === 'string' ? item.context.trim() : '';
      if (context) seen.add(context);
    });
    const ordered = CONTEXT_ORDER.filter(context => seen.has(context));
    seen.forEach(context => {
      if (!ordered.includes(context)) ordered.push(context);
    });
    return ordered;
  }

  // 记录列表筛选：仅按搜索词、测量时点和时间范围过滤，不改变统计或摘要
  function filterReadings(readings, options = {}) {
    const queryText = typeof options.query === 'string' ? options.query.trim().toLowerCase() : '';
    const context = typeof options.context === 'string' && options.context ? options.context : 'all';
    const rangeKey = options.range == null ? 'all' : String(options.range);
    const rangeSpec = READING_RANGES.find(item => item.key === rangeKey) || READING_RANGES[READING_RANGES.length - 1];
    const today = isIsoDate(options.today) ? options.today : isoDay();
    const base = rangeSpec.days ? localDate(today, '12:00') : null;
    const from = base ? isoDay(rangeSpec.days - 1, base) : null;
    return (Array.isArray(readings) ? readings : []).filter(item => {
      if (!item || !isIsoDate(item.date)) return false;
      if (context !== 'all' && item.context !== context) return false;
      if (from && (item.date < from || item.date > today)) return false;
      if (queryText) {
        const haystack = `${item.context || ''} ${item.note || ''} ${item.date || ''} ${item.time || ''}`.toLowerCase();
        if (!haystack.includes(queryText)) return false;
      }
      return true;
    });
  }

  // 调整列表顺序（如复诊问题上移/下移）：越界或 id 不存在时原样返回，不修改入参
  function moveItem(list, id, direction) {
    const items = Array.isArray(list) ? list : [];
    const step = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
    if (!step) return items;
    const index = items.findIndex(item => item && item.id === id);
    if (index < 0) return items;
    const target = index + step;
    if (target < 0 || target >= items.length) return items;
    const next = items.slice();
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  }

  /* ---------- 家庭协作：授权范围、邀请状态与可见数据 ---------- */
  const SCOPES = [
    {
      key: 'reminder',
      label: '仅提醒协作',
      summary: '查看并完成分配给自己的提醒；不能查看血糖、餐食记录或趋势。',
      permissions: ['reminders']
    },
    {
      key: 'viewer',
      label: '提醒 + 查看记录',
      summary: '额外可只读查看近 30 天血糖和餐食记录；不能代录、修改或删除。',
      permissions: ['reminders', 'viewRecords']
    },
    {
      key: 'proxy',
      label: '代录与协作',
      summary: '额外可代录血糖（记录会标注代录来源）；不能修改或删除已存记录。',
      permissions: ['reminders', 'viewRecords', 'proxyRecord']
    }
  ];
  const MEMBER_STATUSES = ['invited', 'active', 'revoked', 'rejected', 'expired'];
  const MEMBER_STATUS_LABELS = {
    invited: '待接受',
    active: '协作中',
    revoked: '已撤回',
    rejected: '已拒绝',
    expired: '已过期'
  };
  const INVITE_TTL_HOURS = 72;
  const MEMBER_VIEW_LIMIT_DAYS = 30;
  const scopeMap = new Map(SCOPES.map(scope => [scope.key, scope]));

  function normalizeScope(scope) {
    return scopeMap.has(scope) ? scope : 'reminder';
  }

  function scopeInfo(scope) {
    return scopeMap.get(scope) || null;
  }

  function scopePermissions(scope) {
    const info = scopeMap.get(scope);
    return info ? info.permissions.slice() : [];
  }

  // 旧成员记录没有 status 时按“协作中”兼容；待接受邀请超过 72 小时视为已过期
  function effectiveMemberStatus(member, now = Date.now()) {
    if (!member || typeof member !== 'object') return 'revoked';
    const status = MEMBER_STATUSES.includes(member.status) ? member.status : 'active';
    if (status !== 'invited') return status;
    const expiresAt = Date.parse(member.inviteExpiresAt || '');
    return Number.isFinite(expiresAt) && now > expiresAt ? 'expired' : 'invited';
  }

  // member 为 null 表示患者本人；其他情况必须处于协作中且范围包含该权限
  function hasPermission(member, permission, now = Date.now()) {
    if (!member) return true;
    if (effectiveMemberStatus(member, now) !== 'active') return false;
    return scopePermissions(member.scope || 'reminder').includes(permission);
  }

  function canAccessView(member, view, now = Date.now()) {
    if (!member) return true;
    if (!['overview', 'records', 'meals', 'family'].includes(view)) return false;
    if (view === 'family') return hasPermission(member, 'reminders', now);
    return hasPermission(member, 'viewRecords', now);
  }

  function withinLastDays(items, days, today) {
    const base = localDate(today, '12:00');
    if (!base) return [];
    const from = isoDay(days - 1, base);
    return (Array.isArray(items) ? items : []).filter(item => (
      item && isIsoDate(item.date) && item.date >= from && item.date <= today
    ));
  }

  // 家属可查看的血糖记录：仅 viewRecords 及以上的协作中成员，默认近 30 天（含今天）
  function visibleReadings(readings, member, today = isoDay(), now = Date.now()) {
    if (!member) return Array.isArray(readings) ? readings : [];
    if (!hasPermission(member, 'viewRecords', now)) return [];
    return withinLastDays(readings, MEMBER_VIEW_LIMIT_DAYS, today);
  }

  function visibleMeals(meals, member, today = isoDay(), now = Date.now()) {
    if (!member) return Array.isArray(meals) ? meals : [];
    if (!hasPermission(member, 'viewRecords', now)) return [];
    return withinLastDays(meals, MEMBER_VIEW_LIMIT_DAYS, today);
  }

  function remindersForMember(reminders, memberId) {
    if (!memberId) return [];
    return (Array.isArray(reminders) ? reminders : []).filter(item => item && item.assignee === memberId);
  }

  // 新建一条“待接受”邀请记录（本机模拟，不生成真实邀请链接）
  function createMemberInvitation(input = {}, now = Date.now()) {
    const id = cleanLine(input.id, 80);
    const name = cleanLine(input.name, 24);
    if (!id || !name) return null;
    const stamp = Number.isFinite(now) ? now : Date.now();
    return {
      id,
      name,
      relation: cleanLine(input.relation, 20) || '家人',
      scope: normalizeScope(input.scope),
      status: 'invited',
      invitedAt: new Date(stamp).toISOString(),
      inviteExpiresAt: new Date(stamp + INVITE_TTL_HOURS * 3600000).toISOString(),
      respondedAt: '',
      revokedAt: ''
    };
  }

  function summarizeReadings(readings) {
    const values = (Array.isArray(readings) ? readings : [])
      .map(item => Number(item && item.value))
      .filter(Number.isFinite);
    if (!values.length) {
      return { count: 0, average: null, min: null, max: null, range: '—' };
    }
    const average = (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1);
    const min = Math.min(...values).toFixed(1);
    const max = Math.max(...values).toFixed(1);
    return { count: values.length, average, min, max, range: `${min}–${max}` };
  }

  // 按日期聚合（同一天多条取平均），没有记录的日期为 null
  function dailyAverages(readings, days) {
    return (Array.isArray(days) ? days : []).map(day => {
      const group = (Array.isArray(readings) ? readings : []).filter(item => item && item.date === day);
      const values = group.map(item => Number(item.value)).filter(Number.isFinite);
      if (!values.length) return null;
      return values.reduce((sum, value) => sum + value, 0) / values.length;
    });
  }

  /* ---------- 图表刻度 ---------- */
  function formatTick(value) {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function chartDomain(values) {
    const list = (Array.isArray(values) ? values : []).filter(Number.isFinite);
    if (!list.length) return { min: 3, max: 12 };
    const min = Math.min(...list);
    const max = Math.max(...list);
    const padding = Math.max((max - min) * 0.15, 0.6);
    let low = Math.max(0, min - padding);
    let high = max + padding;
    low = Math.floor(low * 10) / 10;
    high = Math.ceil(high * 10) / 10;
    if (Math.round((high - low) * 10) / 10 < 1.2) high = Math.round((low + 1.2) * 10) / 10;
    return { min: low, max: high };
  }

  /* ---------- 复诊摘要模型 ---------- */
  function normalizeReading(item) {
    const followUp = item.followUp === true;
    return {
      id: item.id == null ? '' : String(item.id),
      date: item.date,
      time: item.time,
      value: Number(item.value),
      context: cleanLine(item.context, 20) || '其他',
      note: typeof item.note === 'string' ? item.note.trim().slice(0, 300) : '',
      followUp,
      followUpReason: followUp ? cleanLine(item.followUpReason, 160) : ''
    };
  }

  function groupByContext(readings) {
    const map = new Map();
    (Array.isArray(readings) ? readings : []).forEach(item => {
      const context = item.context || '其他';
      if (!map.has(context)) map.set(context, []);
      map.get(context).push(item);
    });
    const ordered = CONTEXT_ORDER.filter(context => map.has(context));
    map.forEach((_, context) => {
      if (!ordered.includes(context)) ordered.push(context);
    });
    return ordered.map(context => ({ context, items: map.get(context) }));
  }

  function buildSummary(input = {}) {
    const today = isIsoDate(input.today) ? input.today : isoDay();
    const raw = filterLastWeek(input.readings, today)
      .filter(item => item && Number.isFinite(Number(item.value)))
      .map(normalizeReading)
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    const groups = groupByContext(raw);
    const questions = (Array.isArray(input.questions) ? input.questions : [])
      .map(item => (typeof item === 'string' ? item : item && item.text))
      .map(item => cleanLine(item, 160))
      .filter(Boolean)
      .slice(0, 30);
    return {
      range: lastWeekRange(today),
      timezone: cleanLine(input.timezone, 60) || '本地时区',
      generatedAt: cleanLine(input.generatedAt, 40) || formatLocalDateTime(),
      readings: raw,
      count: raw.length,
      stats: summarizeReadings(raw),
      groups,
      contexts: groups.map(group => group.context),
      flagged: raw.filter(item => item.followUp),
      questions
    };
  }

  function formatSummaryText(model) {
    const summary = model && model.stats ? model : buildSummary(model || {});
    const lines = [
      SUMMARY_TITLE,
      `统计区间：${formatShortDate(summary.range.from)} 至 ${formatShortDate(summary.range.to)}`,
      `时区：${summary.timezone}`,
      `生成时间：${summary.generatedAt}`,
      '',
      '一、统计口径',
      '仅汇总统计区间内已手动录入的血糖记录，不作为治疗目标或诊断判断。',
      `记录数：${summary.count} 条`,
      summary.stats.average === null
        ? '记录均值：暂无记录'
        : `记录均值：${summary.stats.average} mmol/L`,
      summary.stats.average === null
        ? '记录范围：暂无记录'
        : `记录范围：${summary.stats.range} mmol/L`,
      summary.contexts.length
        ? `均值与范围包含以下测量时点：${summary.contexts.join('、')}。`
        : '暂无已录入的测量时点。',
      '',
      '二、按测量时点分组的记录'
    ];
    if (summary.groups.length) {
      summary.groups.forEach(group => {
        lines.push(`【${group.context}】${group.items.length} 条`);
        group.items.forEach(item => {
          lines.push(`- ${dateLabel(item)} | ${item.value.toFixed(1)} mmol/L${item.note ? ` | ${item.note}` : ''}`);
        });
      });
    } else {
      lines.push('- 近 7 天暂无血糖记录');
    }
    lines.push('', '三、希望复诊时讨论的记录（由我手动标记）');
    if (summary.flagged.length) {
      summary.flagged.forEach(item => {
        const parts = [`- ${dateLabel(item)}`, `${item.value.toFixed(1)} mmol/L`, item.context];
        if (item.followUpReason) parts.push(`讨论原因：${item.followUpReason}`);
        if (item.note) parts.push(`备注：${item.note}`);
        lines.push(parts.join(' | '));
      });
    } else {
      lines.push('- 暂无手动标记的记录');
    }
    lines.push('', '四、我想在复诊时问的问题');
    if (summary.questions.length) {
      summary.questions.forEach((question, index) => lines.push(`${index + 1}. ${question}`));
    } else {
      lines.push('- 尚未填写问题');
    }
    lines.push('', '说明：本摘要仅整理本人记录，不构成诊断、治疗建议或用药调整依据；请与医护人员共同解读。');
    return lines.join('\n');
  }

  /* ---------- CSV 导出 ---------- */
  function csvCell(value) {
    let text = value == null ? '' : String(value);
    // 避免表格软件把以 = + - @ 开头的文本当成公式执行
    if (/^[=+\-@]/.test(text.trim())) text = `'${text}`;
    if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  }

  function toCsv(readings) {
    const header = ['日期', '时间', '血糖值 (mmol/L)', '测量时点', '备注', '标记为复诊讨论', '讨论原因'];
    const rows = (Array.isArray(readings) ? readings : []).map(item => [
      item.date,
      item.time,
      Number.isFinite(Number(item.value)) ? Number(item.value).toFixed(1) : '',
      item.context,
      item.note || '',
      item.followUp ? '是' : '否',
      item.followUp ? (item.followUpReason || '') : ''
    ]);
    return [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  }

  return {
    DATE_RE,
    TIME_RE,
    CONTEXT_ORDER,
    SUMMARY_TITLE,
    READING_RANGES,
    pad2,
    isoDay,
    isIsoDate,
    isTime,
    localDate,
    dateLabel,
    formatShortDate,
    formatLocalDateTime,
    cleanLine,
    lastWeekRange,
    filterLastWeek,
    listContexts,
    filterReadings,
    moveItem,
    SCOPES,
    MEMBER_STATUSES,
    MEMBER_STATUS_LABELS,
    INVITE_TTL_HOURS,
    MEMBER_VIEW_LIMIT_DAYS,
    normalizeScope,
    scopeInfo,
    scopePermissions,
    effectiveMemberStatus,
    hasPermission,
    canAccessView,
    visibleReadings,
    visibleMeals,
    remindersForMember,
    createMemberInvitation,
    summarizeReadings,
    dailyAverages,
    formatTick,
    chartDomain,
    groupByContext,
    buildSummary,
    formatSummaryText,
    toCsv
  };
});
