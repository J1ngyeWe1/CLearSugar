const now = new Date();
const isoDay = (offset = 0) => {
  const date = new Date(now);
  date.setDate(date.getDate() - offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const dateLabel = (entry, withTime = true) => {
  const date = new Date(`${entry.date || entry}T${entry.time || '12:00'}:00`);
  const day = `${date.getMonth() + 1}月${date.getDate()}日`;
  return withTime && entry.time ? `${day} ${entry.time}` : day;
};
const initialReadings = [
  {id:'r1',date:isoDay(0),time:'08:12',value:8.1,context:'早餐后',note:'精神状态正常'},
  {id:'r2',date:isoDay(1),time:'20:36',value:7.4,context:'晚餐后',note:'饭后散步 20 分钟'},
  {id:'r3',date:isoDay(2),time:'07:48',value:6.8,context:'空腹',note:''},
  {id:'r4',date:isoDay(3),time:'12:15',value:9.1,context:'午餐后',note:'我想在复诊时讨论',followUp:true},
  {id:'r5',date:isoDay(4),time:'08:04',value:7.6,context:'早餐后',note:''},
  {id:'r6',date:isoDay(5),time:'21:02',value:8.4,context:'晚餐后',note:'睡前测量'},
  {id:'r7',date:isoDay(6),time:'07:55',value:6.2,context:'空腹',note:'睡眠一般'}
];
const initialMeals = [
  {id:'m1',date:isoDay(0),time:'07:30',type:'早餐',name:'燕麦牛奶 · 水煮蛋',foods:'即食燕麦、牛奶、水煮蛋、半根香蕉',glucose:'',note:'早餐后 2 小时测量待补充'},
  {id:'m2',date:isoDay(1),time:'12:20',type:'午餐',name:'杂粮饭 · 清蒸鱼',foods:'杂粮饭、清蒸鱼、西兰花',glucose:'7.4',note:'餐后散步 20 分钟'},
  {id:'m3',date:isoDay(2),time:'18:45',type:'晚餐',name:'番茄鸡蛋面',foods:'面条、番茄、鸡蛋、青菜',glucose:'8.0',note:'与家人一起用餐'},
  {id:'m4',date:isoDay(3),time:'15:10',type:'加餐',name:'原味酸奶 · 杏仁',foods:'无糖酸奶、少量杏仁',glucose:'',note:'餐后记录未填写'}
];
const load = (key, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};
let readings = load('chengTangReadings', initialReadings);
let meals = load('chengTangMeals', initialMeals);
let familyMembers = load('chengTangFamilyMembers', [{id:'self',name:'我（林女士）',relation:'本人'},{id:'family-demo',name:'家人',relation:'协作成员'}]);
let familyReminders = load('chengTangFamilyReminders', [{id:'reminder-1',title:'补录今天的血糖记录',date:isoDay(),assignee:'self',done:false},{id:'reminder-2',title:'整理复诊时想讨论的问题',date:isoDay(-2),assignee:'family-demo',done:false},{id:'reminder-3',title:'回顾本周的记录',date:isoDay(),assignee:'self',done:true}]);
let mealFilter = 'all';
let toastTimer;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const persist = () => { try { localStorage.setItem('chengTangReadings',JSON.stringify(readings)); localStorage.setItem('chengTangMeals',JSON.stringify(meals)); localStorage.setItem('chengTangFamilyMembers',JSON.stringify(familyMembers)); localStorage.setItem('chengTangFamilyReminders',JSON.stringify(familyReminders)); } catch { toast('当前浏览器无法保存本地数据'); } };
const toast = message => { const el=$('#toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2500); };
const sortedReadings = () => [...readings].sort((a,b)=>`${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
const lastWeek = () => readings.filter(item=>item.date>=isoDay(6)&&item.date<=isoDay());
function renderChart(entries){
  const days=Array.from({length:7},(_,i)=>isoDay(6-i));
  const vals=days.map(day=>{const group=entries.filter(item=>item.date===day);return group.length?group.reduce((sum,item)=>sum+Number(item.value),0)/group.length:null;});
  const w=660,h=168,p=12,points=vals.map((value,i)=>value===null?null:{x:p+i*(w-2*p)/6,y:p+(12-Math.min(12,Math.max(3,value)))*(h-2*p)/9,value});
  const present=points.filter(Boolean),grid=[0,1,2,3].map(i=>`<line class="chart-grid-line" x1="0" y1="${p+i*(h-2*p)/3}" x2="${w}" y2="${p+i*(h-2*p)/3}"/>`).join('');
  const path=present.map((point,i)=>`${i?'L':'M'} ${point.x} ${point.y}`).join(' '),area=present.length?`${path} L ${present.at(-1).x} ${h-p} L ${present[0].x} ${h-p} Z`:'';
  const labels=days.map(day=>`周${'日一二三四五六'[new Date(`${day}T12:00:00`).getDay()]}`);
  $$('.chart-x-labels').forEach(container=>{
    container.innerHTML=labels.map((label,i)=>`<span style="left:${((p+i*(w-2*p)/6)/w)*100}%">${label}</span>`).join('');
  });
  ['#glucose-chart','#family-glucose-chart'].forEach(selector=>{
    const svg=$(selector);
    if(!svg)return;
    const bounds=svg.getBoundingClientRect();
    const circleScale=bounds.width&&bounds.height?bounds.height*w/(bounds.width*h):1;
    const chartMarkup=`<defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#b7d86b" stop-opacity=".27"/><stop offset="100%" stop-color="#b7d86b" stop-opacity="0"/></linearGradient></defs>${grid}${area?`<path class="chart-area" d="${area}"/>`:''}${present.length?`<path class="chart-line" d="${path}"/>`:''}${present.map(point=>`<circle class="chart-point" cx="${point.x}" cy="${point.y}" r="4" transform="translate(${point.x} ${point.y}) scale(${circleScale} 1) translate(${-point.x} ${-point.y})"><title>${point.value.toFixed(1)} mmol/L</title></circle>`).join('')}`;
    svg.innerHTML=chartMarkup;
  });
}
function renderMetrics(){
  const entries=lastWeek(),vals=entries.map(item=>Number(item.value)).filter(Number.isFinite),avg=vals.length?(vals.reduce((sum,value)=>sum+value,0)/vals.length).toFixed(1):'—',range=vals.length?`${Math.min(...vals).toFixed(1)}–${Math.max(...vals).toFixed(1)}`:'—';
  $('#reading-count').textContent=vals.length;$('#average-value').textContent=avg;$('#range-value').textContent=range;$('#prep-count').textContent=`${vals.length} 条`;
  $('#records-count-metric').innerHTML=`${vals.length} <small>条</small>`;$('#records-average-metric').innerHTML=`${avg} <small>mmol/L</small>`;$('#records-range-metric').textContent=range;$('#meal-count').textContent=meals.length;renderChart(entries);
}
function renderReadings(){
  const query=$('#reading-search').value.trim().toLowerCase(),items=sortedReadings().filter(item=>`${item.context} ${item.note} ${item.date} ${item.time}`.toLowerCase().includes(query));
  $('#reading-table-body').innerHTML=items.length?items.map(item=>`<tr><td>${esc(dateLabel(item))}</td><td><span class="value-cell">${Number(item.value).toFixed(1)}</span></td><td><span class="context-tag">${esc(item.context)}</span></td><td>${esc(item.note||'—')}</td><td><button class="followup-toggle" type="button" data-followup="${esc(item.id)}" aria-pressed="${Boolean(item.followUp)}">${item.followUp?'已标记讨论':'标记讨论'}</button><button class="row-more" type="button" data-delete-reading="${esc(item.id)}" aria-label="删除记录">×</button></td></tr>`).join(''):'<tr><td colspan="5" class="empty-row">没有找到匹配的记录</td></tr>';
  $('#reading-table-count').textContent=`显示 ${items.length} 条记录`;
}
function renderRecent(){
  const latest=sortedReadings()[0];
  $('#latest-reading-time').textContent=latest?`${dateLabel(latest,false)} · ${latest.time}`:'暂无记录';
  $('#latest-reading-value').innerHTML=latest?`${Number(latest.value).toFixed(1)} <small>mmol/L</small>`:'—';
  $('#latest-reading-note').textContent=latest?`${latest.context}${latest.note?` · ${latest.note}`:''}`:'添加血糖记录后，这里会显示最近一次记录。';
  const meal=[...meals].sort((a,b)=>`${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];
  $('#latest-meal-name').textContent=meal?meal.name:'暂无餐食记录';
  $('#latest-meal-meta').textContent=meal?`${meal.type} · ${meal.glucose?`餐后记录 ${meal.glucose} mmol/L`:'餐后记录待补充'}`:'添加餐食记录后，这里会显示最近一次观察。';
  $('.meal-feature .inline-action').innerHTML=meal?'补充餐后记录 <span>→</span>':'记录一餐 <span>→</span>';
}
function renderMeals(){
  const ordered=[...meals].sort((a,b)=>`${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),items=mealFilter==='all'?ordered:ordered.filter(item=>item.type===mealFilter);
  $('#meal-list').innerHTML=items.length?items.map(item=>`<article class="meal-card"><div class="meal-card-header"><span class="meal-type-mark">${esc(item.type.slice(0,1))}</span><div><strong>${esc(item.name)}</strong><small>${esc(dateLabel(item))} · ${esc(item.type)}</small></div><span class="feature-arrow">↗</span></div><div class="meal-card-body"><p>${esc(item.foods||'未填写餐食内容')}</p><p class="meal-note">${esc(item.note||'暂无备注')}</p></div><div class="meal-glucose"><span>餐后测量记录</span>${item.glucose?`<strong>${esc(Number(item.glucose).toFixed(1))} mmol/L</strong>`:'<strong class="meal-pending">尚未补充</strong>'}</div></article>`).join(''):'<article class="panel empty-row">这个分类还没有记录</article>';
}
function renderFamily(){
  $('#family-members').innerHTML=familyMembers.map(member=>`<div class="family-member"><span class="family-member-avatar">${esc(member.name.slice(0,1))}</span><span class="family-member-copy"><strong>${esc(member.name)}</strong><small>${esc(member.relation)}</small></span></div>`).join('');
  const pending=familyReminders.filter(item=>!item.done).length;
  $('#family-nav-count').textContent=pending;
    $('#family-reminder-list').innerHTML=familyReminders.length ? familyReminders.map(item => {
      const member = familyMembers.find(person => person.id === item.assignee);
      return `<label class="family-reminder ${item.done ? 'reminder-done' : ''}">
        <input class="reminder-check" type="checkbox" data-toggle-reminder="${esc(item.id)}" ${item.done ? 'checked' : ''} aria-label="${item.done ? '恢复' : '完成'}提醒：${esc(item.title)}">
        <span class="reminder-copy"><strong>${esc(item.title)}</strong><small>${esc(member?.name || '我')} · ${item.done ? '已完成' : '待完成'}</small></span>
        <time class="reminder-due">${esc(dateLabel(item.date, false))}</time>
      </label>`;
    }).join('') : '<p class="flagged-empty">还没有提醒，可以添加一条家庭协作事项。</p>';
  const flags=sortedReadings().filter(item=>item.followUp);
  $('#flagged-count').textContent=flags.length;
  $('#flagged-reading-list').innerHTML=flags.length?flags.map(item=>`<div class="flagged-reading"><span class="flagged-mark">!</span><span class="flagged-copy"><strong>${Number(item.value).toFixed(1)} mmol/L · ${esc(item.context)}</strong><small>${esc(dateLabel(item))}</small><p>${esc(item.note||'你标记了这条记录，准备复诊时讨论。')}</p></span><button class="text-button" data-navigate="records">查看 ↗</button></div>`).join(''):'<div class="flagged-empty">目前没有手动标记的记录。你可以在血糖记录中标记想带去讨论的读数。</div>';
  const recent=lastWeek(),values=recent.map(item=>Number(item.value)).filter(Number.isFinite),average=values.length?(values.reduce((sum,value)=>sum+value,0)/values.length).toFixed(1):'—';
  $('#family-reading-count').textContent=values.length;$('#family-reading-average').textContent=average;
}
function switchView(view){
  $$('.view-panel').forEach(panel=>panel.classList.toggle('active',panel.id===`view-${view}`));$$('.nav-item').forEach(button=>button.classList.toggle('active',button.dataset.view===view));
  const button=$(`.nav-item[data-view="${view}"]`);$('#topbar-title').textContent=view==='family'?'家庭协作与提醒':button?button.textContent.trim():'今日总览';if(location.hash!==`#${view}`)history.replaceState(null,'',`#${view}`);renderChart(lastWeek());
}
function summaryText(){
  const recent=lastWeek().sort((a,b)=>`${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),avg=recent.length?(recent.reduce((sum,item)=>sum+Number(item.value),0)/recent.length).toFixed(1):'暂无记录';
  const details=recent.length?recent.map(item=>`- ${dateLabel(item)} | ${item.value} mmol/L | ${item.context}${item.note?` | ${item.note}`:''}`).join('\n'):'- 近 7 天暂无血糖记录';
  return `复诊沟通摘要（近 7 天）\n\n血糖记录：${recent.length} 条\n记录均值：${avg} mmol/L\n\n测量明细\n${details}\n\n想和医生讨论的问题：\n- 哪些测量时点适合我？\n- 近期生活或用药变化是否需要纳入解读？\n\n注意：记录均值不代表个人治疗目标。`;
}
function download(text){const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='复诊沟通摘要.txt';link.click();URL.revokeObjectURL(link.href);toast('摘要已下载');}
function openDialog(mode){
  const dialog=$('#app-dialog'),fields=$('#dialog-fields'),submit=$('#dialog-submit');$('#dialog-form').dataset.mode=mode;submit.dataset.download='false';
  if(mode==='reading'){
    $('#dialog-eyebrow').textContent='个人健康空间 / 血糖';$('#dialog-title').textContent='记录血糖';submit.textContent='保存记录';
    fields.innerHTML=`<div class="form-grid"><div class="form-field"><label for="f-value">血糖值 (mmol/L) *</label><input id="f-value" name="value" type="number" min="0" max="80" step="0.1" required placeholder="例如 7.2"></div><div class="form-field"><label for="f-context">测量时点 *</label><select id="f-context" name="context" required><option value="">请选择</option><option>空腹</option><option>早餐前</option><option>早餐后</option><option>午餐前</option><option>午餐后</option><option>晚餐前</option><option>晚餐后</option><option>睡前</option><option>其他</option></select></div><div class="form-field"><label for="f-date">日期 *</label><input id="f-date" name="date" type="date" value="${isoDay()}" max="${isoDay()}" required></div><div class="form-field"><label for="f-time">时间 *</label><input id="f-time" name="time" type="time" value="${new Date().toTimeString().slice(0,5)}" required></div></div><div class="form-field"><label for="f-note">备注</label><textarea id="f-note" name="note" placeholder="例如餐食、活动、身体感受"></textarea></div><p class="form-hint">记录用于个人回顾与复诊沟通，不会自动判断是否异常。</p>`;
  }else if(mode==='meal'){
    $('#dialog-eyebrow').textContent='个人健康空间 / 餐食观察';$('#dialog-title').textContent='记录一餐';submit.textContent='保存餐食';
    fields.innerHTML=`<div class="form-grid"><div class="form-field"><label for="f-type">餐次 *</label><select id="f-type" name="type"><option>早餐</option><option>午餐</option><option>晚餐</option><option>加餐</option></select></div><div class="form-field"><label for="f-name">餐食名称 *</label><input id="f-name" name="name" required maxlength="60" placeholder="例如：杂粮饭 · 清蒸鱼"></div><div class="form-field"><label for="f-date">日期 *</label><input id="f-date" name="date" type="date" value="${isoDay()}" max="${isoDay()}" required></div><div class="form-field"><label for="f-time">时间 *</label><input id="f-time" name="time" type="time" value="${new Date().toTimeString().slice(0,5)}" required></div></div><div class="form-field"><label for="f-foods">食物与份量</label><textarea id="f-foods" name="foods" placeholder="按自己的习惯简单记下即可"></textarea></div><div class="form-grid"><div class="form-field"><label for="f-glucose">餐后测量值 (mmol/L)</label><input id="f-glucose" name="glucose" type="number" min="0" max="80" step="0.1" placeholder="可稍后补充"></div><div class="form-field"><label for="f-meal-note">备注</label><input id="f-meal-note" name="note" maxlength="100" placeholder="活动、感受等"></div></div><p class="form-hint">餐食记录帮助回忆生活背景，不用于推断因果或生成饮食处方。</p>`;
  }else if(mode==='summary'){
    $('#dialog-eyebrow').textContent='个人健康空间 / 复诊准备';$('#dialog-title').textContent='复诊摘要';submit.textContent='下载摘要';submit.dataset.download='true';fields.innerHTML=`<p class="form-hint">以下内容由已录入数据整理，供你与医护人员沟通；不是诊断或治疗建议。</p><div class="summary-output" id="summary-output">${esc(summaryText())}</div>`;
  }else if(mode==='member'){
    $('#dialog-eyebrow').textContent='家庭协作 / 成员';$('#dialog-title').textContent='添加协作成员';submit.textContent='添加成员';
    fields.innerHTML='<div class="form-field"><label for="f-member-name">家人称呼 *</label><input id="f-member-name" name="name" required maxlength="24" placeholder="例如：女儿"></div><div class="form-field"><label for="f-member-relation">关系</label><select id="f-member-relation" name="relation"><option>家人</option><option>伴侣</option><option>子女</option><option>其他照护者</option></select></div><p class="form-hint">此操作只在当前浏览器添加协作显示，不会向对方发送邀请。</p>';
  }else if(mode==='reminder'){
    $('#dialog-eyebrow').textContent='家庭协作 / 提醒';$('#dialog-title').textContent='新建家庭提醒';submit.textContent='保存提醒';
    const options=familyMembers.map(member=>`<option value="${esc(member.id)}">${esc(member.name)}</option>`).join('');
    fields.innerHTML=`<div class="form-field"><label for="f-reminder-title">提醒内容 *</label><input id="f-reminder-title" name="title" required maxlength="60" placeholder="例如：整理复诊时想讨论的问题"></div><div class="form-grid"><div class="form-field"><label for="f-reminder-date">日期 *</label><input id="f-reminder-date" name="date" type="date" value="${isoDay()}" required></div><div class="form-field"><label for="f-reminder-assignee">协作成员</label><select id="f-reminder-assignee" name="assignee">${options}</select></div></div><p class="form-hint">可用于安排测量记录、复诊准备等日常事项；不包含用药剂量建议。</p>`;
  }
  dialog.showModal();
}
function closeDialog(){$('#app-dialog').close();$('#dialog-submit').dataset.download='false';}
function refresh(){persist();renderMetrics();renderReadings();renderRecent();renderMeals();renderFamily();}
$('#today-label').textContent=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(now);
$('#welcome-date').textContent=`${new Intl.DateTimeFormat('zh-CN',{weekday:'long'}).format(now)} · 个人健康空间`;
$$('.nav-item').forEach(button=>button.addEventListener('click',()=>switchView(button.dataset.view)));
$$('[data-navigate]').forEach(button=>button.addEventListener('click',()=>switchView(button.dataset.navigate)));
$$('[data-action="add-reading"]').forEach(button=>button.addEventListener('click',()=>openDialog('reading')));
$$('[data-action="add-meal"]').forEach(button=>button.addEventListener('click',()=>openDialog('meal')));
$$('[data-action="make-summary"]').forEach(button=>button.addEventListener('click',()=>openDialog('summary')));
$$('[data-action="add-member"]').forEach(button=>button.addEventListener('click',()=>openDialog('member')));
$$('[data-action="add-reminder"]').forEach(button=>button.addEventListener('click',()=>openDialog('reminder')));
$$('[data-action="close-dialog"]').forEach(button=>button.addEventListener('click',closeDialog));
$('#dialog-form').addEventListener('submit',event=>{
  event.preventDefault();const submit=$('#dialog-submit');if(submit.dataset.download==='true'){download($('#summary-output').textContent);closeDialog();return;}
  const data=Object.fromEntries(new FormData(event.currentTarget).entries());
  if(event.currentTarget.dataset.mode==='reading'){readings.push({id:`r${Date.now()}`,date:data.date,time:data.time,value:Number(data.value),context:data.context,note:data.note.trim()});closeDialog();refresh();toast('血糖记录已保存');}
  if(event.currentTarget.dataset.mode==='meal'){meals.push({id:`m${Date.now()}`,date:data.date,time:data.time,type:data.type,name:data.name.trim(),foods:data.foods.trim(),glucose:data.glucose,note:data.note.trim()});closeDialog();refresh();toast('餐食记录已保存');}
  if(event.currentTarget.dataset.mode==='member'){familyMembers.push({id:`member-${Date.now()}`,name:data.name.trim(),relation:data.relation});closeDialog();refresh();toast('协作成员已添加');}
  if(event.currentTarget.dataset.mode==='reminder'){familyReminders.push({id:`reminder-${Date.now()}`,title:data.title.trim(),date:data.date,assignee:data.assignee,done:false});closeDialog();refresh();toast('家庭提醒已保存');}
});
$('#reading-search').addEventListener('input',renderReadings);
$('#reading-table-body').addEventListener('click',event=>{const flag=event.target.closest('[data-followup]');if(flag){const item=readings.find(entry=>entry.id===flag.dataset.followup);if(item)item.followUp=!item.followUp;refresh();toast(item?.followUp?'已加入复诊讨论提醒':'已取消复诊讨论提醒');return;}const button=event.target.closest('[data-delete-reading]');if(!button)return;readings=readings.filter(item=>item.id!==button.dataset.deleteReading);refresh();toast('记录已删除');});
$$('[data-meal-filter]').forEach(button=>button.addEventListener('click',()=>{mealFilter=button.dataset.mealFilter;$$('.segment').forEach(item=>item.classList.toggle('active',item===button));renderMeals();}));
$('#family-reminder-list').addEventListener('change',event=>{const input=event.target.closest('[data-toggle-reminder]');if(!input)return;const reminder=familyReminders.find(item=>item.id===input.dataset.toggleReminder);if(reminder){reminder.done=input.checked;refresh();}});
$('#flagged-reading-list').addEventListener('click',event=>{if(event.target.closest('[data-navigate="records"]'))switchView('records');});
$('#app-dialog').addEventListener('click',event=>{if(event.target===$('#app-dialog'))closeDialog();});
window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(view==='clinic')switchView('family');else if(['overview','records','meals','family'].includes(view))switchView(view);});
const initialView=location.hash.slice(1);if(initialView==='clinic')switchView('family');else if(['overview','records','meals','family'].includes(initialView))switchView(initialView);
let hasDemoSession=false;
try{hasDemoSession=sessionStorage.getItem('chengTangDemoSession')==='patient';}catch{toast('当前浏览器无法读取演示登录状态');}
$('#login-screen').hidden=hasDemoSession;
$('#app-shell').hidden=!hasDemoSession;
$('#demo-login-form').addEventListener('submit',event=>{event.preventDefault();try{sessionStorage.setItem('chengTangDemoSession','patient');}catch{toast('当前浏览器无法保存演示登录状态');return;}$('#login-screen').hidden=true;$('#app-shell').hidden=false;switchView('overview');});
$('#logout-button').addEventListener('click',()=>{try{sessionStorage.removeItem('chengTangDemoSession');}catch{toast('当前浏览器无法清除演示登录状态');}$('#app-shell').hidden=true;$('#login-screen').hidden=false;});
window.addEventListener('resize',()=>renderChart(lastWeek()));
refresh();
