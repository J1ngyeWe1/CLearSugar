'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const core = require('../core.js');
const corePath = path.join(__dirname, '..', 'core.js');

const reading = (date, time, value, context, extra = {}) => ({
  id: extra.id || `${date}-${time}`,
  date, time, value, context,
  note: '', followUp: false, followUpReason: '', ...extra
});

test('isoDay 使用本地年月日，不受 UTC 偏移影响', () => {
  const earlyMorning = new Date(2026, 11, 29, 0, 30);
  assert.equal(core.isoDay(0, earlyMorning), '2026-12-29');
  const morning = new Date(2026, 11, 29, 7, 59);
  assert.equal(core.isoDay(0, morning), '2026-12-29');
  const afterEight = new Date(2026, 11, 29, 8, 1);
  assert.equal(core.isoDay(0, afterEight), '2026-12-29');
});

test('isoDay 跨月、跨年与 offset 计算', () => {
  const newYear = new Date(2027, 0, 3, 0, 10);
  assert.equal(core.isoDay(0, newYear), '2027-01-03');
  assert.equal(core.isoDay(6, newYear), '2026-12-28');
  const leap = new Date(2028, 2, 1, 23, 50);
  assert.equal(core.isoDay(1, leap), '2028-02-29');
  assert.equal(core.isoDay(0, leap), '2028-03-01');
});

test('Asia/Shanghai 下 00:30、07:59、08:01 的本地日期一致', () => {
  const script = `
    const core = require(${JSON.stringify(corePath)});
    const cases = {
      '00:30': core.isoDay(0, new Date('2026-12-28T16:30:00Z')),
      '07:59': core.isoDay(0, new Date('2026-12-28T23:59:00Z')),
      '08:01': core.isoDay(0, new Date('2026-12-29T00:01:00Z')),
      'next 00:30': core.isoDay(0, new Date('2026-12-29T16:30:00Z')),
      'range': core.lastWeekRange(core.isoDay(0, new Date('2026-12-28T16:30:00Z')))
    };
    console.log(JSON.stringify(cases));
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    env: { ...process.env, TZ: 'Asia/Shanghai' },
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output['00:30'], '2026-12-29');
  assert.equal(output['07:59'], '2026-12-29');
  assert.equal(output['08:01'], '2026-12-29');
  assert.equal(output['next 00:30'], '2026-12-30');
  assert.deepEqual(output.range, { from: '2026-12-23', to: '2026-12-29' });
});

test('isIsoDate / isTime / localDate 校验非法输入', () => {
  assert.equal(core.isIsoDate('2026-12-29'), true);
  assert.equal(core.isIsoDate('2028-02-29'), true);
  assert.equal(core.isIsoDate('2026-02-30'), false);
  assert.equal(core.isIsoDate('2026-2-3'), false);
  assert.equal(core.isIsoDate(''), false);
  assert.equal(core.isIsoDate(null), false);
  assert.equal(core.isTime('00:00'), true);
  assert.equal(core.isTime('23:59'), true);
  assert.equal(core.isTime('24:00'), false);
  assert.equal(core.isTime('7:30'), false);
  assert.equal(core.localDate('2026-02-30'), null);
  assert.equal(core.dateLabel('2026-02-30'), '日期未知');
  assert.equal(core.dateLabel({ date: '2026-12-29', time: '08:12' }), '12月29日 08:12');
  assert.equal(core.formatShortDate('2026-12-29'), '12月29日');
});

test('filterLastWeek 只包含近 7 天且排除未来日期', () => {
  const today = '2026-12-29';
  const list = [
    reading('2026-12-22', '08:00', 6.0, '空腹'), // 第 8 天，排除
    reading('2026-12-23', '08:00', 6.1, '空腹'), // 边界，保留
    reading('2026-12-29', '08:00', 6.2, '空腹'), // 今天，保留
    reading('2026-12-30', '08:00', 6.3, '空腹'), // 未来，排除
    { id: 'bad', date: 'not-a-date', time: '08:00', value: 6.0, context: '空腹' },
    null
  ];
  const dates = core.filterLastWeek(list, today).map(item => item.date);
  assert.deepEqual(dates, ['2026-12-23', '2026-12-29']);
  assert.deepEqual(core.filterLastWeek([], today), []);
  assert.deepEqual(core.filterLastWeek(null, today), []);
});

test('listContexts 按固定时点顺序去重，并保留旧数据自定义时点', () => {
  assert.deepEqual(core.listContexts([]), []);
  assert.deepEqual(core.listContexts(null), []);
  assert.deepEqual(core.listContexts([
    reading('2026-12-29', '21:00', 8.0, '晚餐后'),
    reading('2026-12-29', '08:00', 7.0, '早餐后'),
    reading('2026-12-28', '08:00', 6.5, '空腹'),
    reading('2026-12-27', '03:00', 5.9, '凌晨'),
    reading('2026-12-26', '08:00', 6.6, '空腹'),
    { context: 123 },
    null
  ]), ['空腹', '早餐后', '晚餐后', '凌晨']);
});

test('filterReadings 按搜索词、测量时点与时间范围筛选', () => {
  const today = '2026-12-29';
  const list = [
    reading('2026-11-29', '08:00', 5.9, '空腹'),            // 30 天窗口外
    reading('2026-11-30', '08:00', 6.0, '空腹', { note: 'boundary 30' }), // 30 天边界
    reading('2026-12-22', '08:00', 6.1, '空腹'),            // 7 天窗口外
    reading('2026-12-23', '08:00', 6.2, '空腹'),            // 7 天边界
    reading('2026-12-27', '12:15', 9.1, '午餐后', { note: 'Lunch walk' }),
    reading('2026-12-29', '08:00', 8.1, '早餐后'),
    reading('2026-12-30', '08:00', 7.7, '空腹'),            // 未来日期
    { id: 'bad', context: '空腹' },
    null
  ];
  const ids = (options) => core.filterReadings(list, { today, ...options }).map(item => item.id);

  assert.deepEqual(ids({}), ['2026-11-29-08:00', '2026-11-30-08:00', '2026-12-22-08:00', '2026-12-23-08:00', '2026-12-27-12:15', '2026-12-29-08:00', '2026-12-30-08:00']);
  assert.deepEqual(ids({ range: '7' }), ['2026-12-23-08:00', '2026-12-27-12:15', '2026-12-29-08:00']);
  assert.deepEqual(ids({ range: '30' }), ['2026-11-30-08:00', '2026-12-22-08:00', '2026-12-23-08:00', '2026-12-27-12:15', '2026-12-29-08:00']);
  assert.deepEqual(ids({ range: 'unknown' }), ids({}));
  assert.deepEqual(ids({ context: '空腹', range: '7' }), ['2026-12-23-08:00']);
  assert.deepEqual(ids({ context: '不存在的时点' }), []);
  assert.deepEqual(ids({ query: 'lunch' }), ['2026-12-27-12:15']);
  assert.deepEqual(ids({ query: ' 午餐 ' }), ['2026-12-27-12:15']);
  assert.deepEqual(ids({ query: '12:15' }), ['2026-12-27-12:15']);
  assert.deepEqual(ids({ query: '2026-12-29' }), ['2026-12-29-08:00']);
  assert.deepEqual(ids({ query: '没有匹配' }), []);
  assert.deepEqual(core.filterReadings(null, { today }), []);
});

test('moveItem 调整顺序且越界或无效输入不改动原数组', () => {
  const list = [{ id: 'q1', text: 'a' }, { id: 'q2', text: 'b' }, { id: 'q3', text: 'c' }];
  const movedUp = core.moveItem(list, 'q2', 'up');
  assert.deepEqual(movedUp.map(item => item.id), ['q2', 'q1', 'q3']);
  assert.deepEqual(list.map(item => item.id), ['q1', 'q2', 'q3']);
  assert.deepEqual(core.moveItem(list, 'q2', 'down').map(item => item.id), ['q1', 'q3', 'q2']);
  assert.equal(core.moveItem(list, 'q1', 'up'), list);
  assert.equal(core.moveItem(list, 'q3', 'down'), list);
  assert.equal(core.moveItem(list, 'missing', 'up'), list);
  assert.equal(core.moveItem(list, 'q1', 'left'), list);
  assert.deepEqual(core.moveItem(null, 'q1', 'up'), []);
});

test('summarizeReadings 空数组与正常统计', () => {
  assert.deepEqual(core.summarizeReadings([]), { count: 0, average: null, min: null, max: null, range: '—' });
  const result = core.summarizeReadings([
    reading('2026-12-29', '08:00', 8.1, '早餐后'),
    reading('2026-12-28', '20:36', 7.4, '晚餐后'),
    reading('2026-12-27', '07:48', 6.8, '空腹'),
    { value: 'bad' }
  ]);
  assert.equal(result.count, 3);
  assert.equal(result.average, '7.4');
  assert.equal(result.range, '6.8–8.1');
});

test('dailyAverages 同一天多条取平均，缺测日为 null', () => {
  const days = ['2026-12-27', '2026-12-28', '2026-12-29'];
  const entries = [
    reading('2026-12-29', '08:00', 7.0, '早餐后'),
    reading('2026-12-29', '12:00', 9.0, '午餐后'),
    reading('2026-12-27', '07:50', 6.2, '空腹')
  ];
  const result = core.dailyAverages(entries, days);
  assert.equal(result[0], 6.2);
  assert.equal(result[1], null);
  assert.equal(result[2], 8.0);
});

test('chartDomain 动态范围且不截断高值', () => {
  assert.deepEqual(core.chartDomain([]), { min: 3, max: 12 });
  const single = core.chartDomain([15]);
  assert.ok(single.min >= 0 && single.min < 15 && single.max > 15, JSON.stringify(single));
  const flat = core.chartDomain([7, 7, 7]);
  assert.ok(flat.max - flat.min >= 1.2 - 1e-9, JSON.stringify(flat));
  const low = core.chartDomain([0.2]);
  assert.ok(low.min >= 0, JSON.stringify(low));
});

test('groupByContext 按时点固定顺序分组并保留其他时点', () => {
  const grouped = core.groupByContext([
    reading('2026-12-29', '08:00', 7.0, '晚餐后'),
    reading('2026-12-28', '08:00', 6.5, '空腹'),
    reading('2026-12-27', '08:00', 7.1, '凌晨'),
    reading('2026-12-26', '08:00', 7.2, '空腹')
  ]);
  assert.deepEqual(grouped.map(group => group.context), ['空腹', '晚餐后', '凌晨']);
  assert.equal(grouped[0].items.length, 2);
  assert.deepEqual(core.groupByContext([]), []);
});

test('buildSummary 空数据不出现“暂无记录 mmol/L”', () => {
  const model = core.buildSummary({
    readings: [],
    questions: [],
    today: '2026-12-29',
    generatedAt: '2026-12-29 22:00',
    timezone: 'Asia/Shanghai'
  });
  assert.equal(model.count, 0);
  assert.equal(model.stats.average, null);
  assert.deepEqual(model.range, { from: '2026-12-23', to: '2026-12-29' });
  assert.equal(model.readings.length, 0);
  const text = core.formatSummaryText(model);
  assert.ok(!/暂无记录\s*mmol\/L/.test(text), text);
  assert.ok(text.includes('记录均值：暂无记录'));
  assert.ok(text.includes('记录范围：暂无记录'));
  assert.ok(text.includes('时区：Asia/Shanghai'));
  assert.ok(text.includes('生成时间：2026-12-29 22:00'));
  assert.ok(text.includes('近 7 天暂无血糖记录'));
  assert.ok(text.includes('暂无手动标记的记录'));
  assert.ok(text.includes('尚未填写问题'));
});

test('buildSummary 排除未来日期并整合标记、原因与问题', () => {
  const model = core.buildSummary({
    readings: [
      reading('2026-12-30', '08:00', 9.9, '空腹', { followUp: true, followUpReason: '未来的脏数据不应进入摘要' }),
      reading('2026-12-22', '08:00', 5.5, '空腹'), // 超出 7 天
      reading('2026-12-26', '12:15', 9.1, '午餐后', {
        note: '我想在复诊时讨论',
        followUp: true,
        followUpReason: '这周午餐后读数想请医生一起看看'
      }),
      reading('2026-12-29', '08:12', 8.1, '早餐后', { note: '精神状态正常' }),
      reading('2026-12-27', '07:48', 6.8, '空腹', { followUp: true, followUpReason: '   ' })
    ],
    questions: [
      { id: 'q1', text: '  这周的午餐后读数想请医生帮我看看  ' },
      { id: 'q2', text: '' },
      '下次复查前需要准备什么？'
    ],
    today: '2026-12-29',
    generatedAt: '2026-12-29 22:00',
    timezone: 'Asia/Shanghai'
  });

  assert.equal(model.count, 3);
  assert.deepEqual(model.contexts, ['空腹', '早餐后', '午餐后']);
  assert.deepEqual(model.groups.map(group => [group.context, group.items.length]), [['空腹', 1], ['早餐后', 1], ['午餐后', 1]]);
  assert.deepEqual(model.flagged.map(item => item.date), ['2026-12-27', '2026-12-26']);
  assert.equal(model.flagged[0].followUpReason, '');
  assert.equal(model.flagged[1].followUpReason, '这周午餐后读数想请医生一起看看');
  assert.deepEqual(model.questions, ['这周的午餐后读数想请医生帮我看看', '下次复查前需要准备什么？']);

  const text = core.formatSummaryText(model);
  assert.ok(text.includes('复诊沟通摘要（近 7 天）'));
  assert.ok(text.includes('统计区间：12月23日 至 12月29日'));
  assert.ok(text.includes('【空腹】1 条'));
  assert.ok(text.includes('【午餐后】1 条'));
  assert.ok(text.includes('讨论原因：这周午餐后读数想请医生一起看看'));
  assert.ok(text.includes('1. 这周的午餐后读数想请医生帮我看看'));
  assert.ok(text.includes('2. 下次复查前需要准备什么？'));
  assert.ok(!text.includes('9.9'));
  assert.ok(!text.includes('5.5'));
  // 医疗口径：摘要模板不出现诊断式判断词
  assert.ok(!/异常|危险|达标/.test(text), text);
});

test('buildSummary 对非数字读数与损坏参数容错', () => {
  const model = core.buildSummary({
    readings: [{ date: '2026-12-29', time: '08:00', value: 'abc', context: '空腹' }, null, { date: '2026-12-29', time: '09:00', value: '7.2', context: '早餐后' }],
    questions: null,
    today: 'bad-date'
  });
  assert.equal(model.count, 1);
  assert.equal(model.readings[0].value, 7.2);
  assert.deepEqual(core.buildSummary().readings, []);
  assert.ok(core.formatSummaryText(core.buildSummary()).includes('近 7 天暂无血糖记录'));
});

test('toCsv 输出表头、转义引号逗号换行并防护公式注入', () => {
  const csv = core.toCsv([
    reading('2026-12-29', '08:12', 8.1, '早餐后', { note: '他说"还行", 继续' }),
    reading('2026-12-28', '12:00', 9.1, '午餐后', { note: '=SUM(A1:A2)', followUp: true, followUpReason: '-想问问\n第二行' }),
    reading('2026-12-27', '07:48', 6.8, '空腹', { followUp: true })
  ]);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], '日期,时间,血糖值 (mmol/L),测量时点,备注,标记为复诊讨论,讨论原因');
  assert.equal(lines[1], '2026-12-29,08:12,8.1,早餐后,"他说""还行"", 继续",否,');
  assert.equal(lines[2], '2026-12-28,12:00,9.1,午餐后,\'=SUM(A1:A2),是,"\'-想问问\n第二行"');
  assert.equal(lines[3], '2026-12-27,07:48,6.8,空腹,,是,');
  assert.equal(lines.length, 4);
  assert.ok(lines[2].includes('"\'-想问问\n第二行"'), lines[2]);
  assert.equal(core.toCsv([]), '日期,时间,血糖值 (mmol/L),测量时点,备注,标记为复诊讨论,讨论原因');
  assert.equal(core.toCsv(null), '日期,时间,血糖值 (mmol/L),测量时点,备注,标记为复诊讨论,讨论原因');
});

test('授权档位与权限判断：患者本人、各授权范围和非协作状态', () => {
  assert.deepEqual(core.scopePermissions('reminder'), ['reminders']);
  assert.deepEqual(core.scopePermissions('viewer'), ['reminders', 'viewRecords']);
  assert.deepEqual(core.scopePermissions('proxy'), ['reminders', 'viewRecords', 'proxyRecord']);
  assert.deepEqual(core.scopePermissions('admin'), []);
  assert.equal(core.normalizeScope('admin'), 'reminder');
  assert.equal(core.normalizeScope('proxy'), 'proxy');
  assert.equal(core.scopeInfo('viewer').label, '提醒 + 查看记录');
  assert.equal(core.scopeInfo('admin'), null);

  const now = Date.parse('2026-12-30T12:00:00+08:00');
  const reminder = { id: 'm1', name: '女儿', scope: 'reminder', status: 'active' };
  const viewer = { id: 'm2', name: '伴侣', scope: 'viewer', status: 'active' };
  const proxy = { id: 'm3', name: '儿子', scope: 'proxy', status: 'active' };

  assert.equal(core.hasPermission(null, 'reminders', now), true);
  assert.equal(core.hasPermission(null, 'proxyRecord', now), true);

  assert.equal(core.hasPermission(reminder, 'reminders', now), true);
  assert.equal(core.hasPermission(reminder, 'viewRecords', now), false);
  assert.equal(core.hasPermission(reminder, 'proxyRecord', now), false);

  assert.equal(core.hasPermission(viewer, 'reminders', now), true);
  assert.equal(core.hasPermission(viewer, 'viewRecords', now), true);
  assert.equal(core.hasPermission(viewer, 'proxyRecord', now), false);

  assert.equal(core.hasPermission(proxy, 'proxyRecord', now), true);
  assert.equal(core.hasPermission(proxy, 'viewRecords', now), true);

  // 旧成员数据没有 scope 字段时按最小授权（仅提醒）处理
  const legacy = { id: 'family-demo', name: '家人', status: 'active' };
  assert.equal(core.hasPermission(legacy, 'reminders', now), true);
  assert.equal(core.hasPermission(legacy, 'viewRecords', now), false);

  // 未接受、已过期、已撤回或已拒绝的成员一律没有权限
  for (const status of ['revoked', 'rejected', 'expired']) {
    assert.equal(core.hasPermission({ ...proxy, status }, 'reminders', now), false);
    assert.equal(core.hasPermission({ ...proxy, status }, 'proxyRecord', now), false);
  }
  assert.equal(core.hasPermission({ ...proxy, status: 'invited', inviteExpiresAt: new Date(now + 3600000).toISOString() }, 'reminders', now), false);
});

test('邀请状态机：72 小时有效期、过期判定与新建邀请记录', () => {
  const now = Date.parse('2026-12-30T12:00:00+08:00');
  assert.equal(core.effectiveMemberStatus({ id: 'legacy' }, now), 'active');
  assert.equal(core.effectiveMemberStatus({ status: 'revoked' }, now), 'revoked');
  assert.equal(core.effectiveMemberStatus({ status: 'rejected' }, now), 'rejected');
  assert.equal(core.effectiveMemberStatus({ status: 'expired' }, now), 'expired');
  assert.equal(core.effectiveMemberStatus(null, now), 'revoked');

  const invitation = core.createMemberInvitation({ id: 'member-1', name: '  女儿  ', relation: '子女', scope: 'viewer' }, now);
  assert.equal(invitation.name, '女儿');
  assert.equal(invitation.relation, '子女');
  assert.equal(invitation.scope, 'viewer');
  assert.equal(invitation.status, 'invited');
  assert.equal(Date.parse(invitation.inviteExpiresAt) - now, 72 * 3600000);
  assert.equal(core.effectiveMemberStatus(invitation, now + 3600000), 'invited');
  assert.equal(core.effectiveMemberStatus(invitation, now + 72 * 3600000), 'invited');
  assert.equal(core.effectiveMemberStatus(invitation, now + 72 * 3600000 + 1), 'expired');
  assert.equal(core.hasPermission(invitation, 'reminders', now), false);
  assert.equal(core.hasPermission(invitation, 'reminders', now + 72 * 3600000 + 1), false);

  const fallback = core.createMemberInvitation({ id: 'm2', name: '爸爸', scope: 'admin' }, now);
  assert.equal(fallback.scope, 'reminder');
  assert.equal(fallback.relation, '家人');
  assert.equal(core.createMemberInvitation({ id: 'm3', name: '' }, now), null);
  assert.equal(core.createMemberInvitation({ id: '', name: 'x' }, now), null);
});

test('家属视角访问控制与近 30 天可见范围', () => {
  const today = '2026-12-30';
  const now = Date.parse('2026-12-30T12:00:00+08:00');
  const reminder = { id: 'm1', name: '女儿', scope: 'reminder', status: 'active' };
  const viewer = { id: 'm2', name: '伴侣', scope: 'viewer', status: 'active' };
  const proxy = { id: 'm3', name: '儿子', scope: 'proxy', status: 'active' };
  const revoked = { id: 'm4', name: '家人', scope: 'proxy', status: 'revoked' };

  assert.equal(core.canAccessView(null, 'overview'), true);
  assert.equal(core.canAccessView(null, 'unknown'), true);
  assert.equal(core.canAccessView(reminder, 'family'), true);
  assert.equal(core.canAccessView(reminder, 'overview'), false);
  assert.equal(core.canAccessView(reminder, 'records'), false);
  assert.equal(core.canAccessView(reminder, 'meals'), false);
  assert.equal(core.canAccessView(reminder, 'unknown'), false);
  assert.equal(core.canAccessView(viewer, 'overview'), true);
  assert.equal(core.canAccessView(viewer, 'records'), true);
  assert.equal(core.canAccessView(viewer, 'meals'), true);
  assert.equal(core.canAccessView(viewer, 'family'), true);
  assert.equal(core.canAccessView(proxy, 'records'), true);
  assert.equal(core.canAccessView(revoked, 'family'), false);
  assert.equal(core.canAccessView(revoked, 'records'), false);
  assert.equal(core.canAccessView({ ...viewer, status: 'invited' }, 'records'), false);

  const readings = [
    reading('2026-12-30', '08:00', 7.2, '空腹'),
    reading('2026-12-01', '08:00', 6.8, '空腹'),
    reading('2026-11-30', '08:00', 6.0, '空腹'),
    reading('2026-12-31', '08:00', 8.0, '空腹')
  ];
  assert.equal(core.visibleReadings(readings, null, today, now).length, 4);
  assert.equal(core.visibleReadings(readings, reminder, today, now).length, 0);
  assert.deepEqual(core.visibleReadings(readings, viewer, today, now).map(item => item.date), ['2026-12-30', '2026-12-01']);
  assert.equal(core.visibleReadings(readings, proxy, today, now).length, 2);
  assert.equal(core.visibleReadings(readings, revoked, today, now).length, 0);
  assert.deepEqual(core.visibleReadings(null, viewer, today, now), []);

  const meals = [{ date: '2026-12-30' }, { date: '2026-11-30' }, { date: '2026-12-01' }];
  assert.equal(core.visibleMeals(meals, proxy, today, now).length, 2);
  assert.equal(core.visibleMeals(meals, reminder, today, now).length, 0);
  assert.equal(core.visibleMeals(meals, null, today, now).length, 3);
  assert.deepEqual(core.visibleMeals(null, viewer, today, now), []);

  const reminders = [
    { id: 'a', assignee: 'm1' },
    { id: 'b', assignee: 'self' },
    { id: 'c', assignee: 'm1' }
  ];
  assert.deepEqual(core.remindersForMember(reminders, 'm1').map(item => item.id), ['a', 'c']);
  assert.deepEqual(core.remindersForMember(reminders, ''), []);
  assert.deepEqual(core.remindersForMember(null, 'm1'), []);
});
