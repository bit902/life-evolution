(() => {
'use strict';
const KEY='life-evolution-v1';
const $=id=>document.getElementById(id);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const month=()=>today().slice(0,7);
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
const safe=(v,max=3000)=>typeof v==='string'?v.slice(0,max):'';
const arr=v=>Array.isArray(v)?v:[];
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const blank=()=>({version:1,zhuSchema:1,profile:{name:'',goal:''},focus:{date:'',text:'',done:false},tasks:[],habits:[],workouts:[],body:[],transactions:[],journal:[],learning:[],life:[],legacyArchive:null});
function normalize(raw){
 const s=blank();
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return s;
 if(raw.zhuSchema!==1){s.legacyArchive=raw;return s;}
 s.profile={name:safe(raw.profile?.name,30),goal:safe(raw.profile?.goal,300)};
 s.focus={date:safe(raw.focus?.date,10),text:safe(raw.focus?.text,100),done:!!raw.focus?.done};
 s.tasks=arr(raw.tasks).filter(x=>x&&typeof x.id==='string'&&typeof x.title==='string').slice(-2000).map(x=>({id:x.id,title:safe(x.title,100),date:safe(x.date,10)||today(),priority:['high','normal','low'].includes(x.priority)?x.priority:'normal',done:!!x.done,createdAt:safe(x.createdAt,40)}));
 s.habits=arr(raw.habits).filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string').slice(-200).map(x=>({id:x.id,name:safe(x.name,40),checks:arr(x.checks).filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-365)}));
 s.workouts=arr(raw.workouts).filter(x=>x&&typeof x.id==='string').slice(-2000).map(x=>({id:x.id,date:safe(x.date,10),minutes:Number(x.minutes)||0,type:safe(x.type,60),note:safe(x.note,300)}));
 s.body=arr(raw.body).filter(x=>x&&typeof x.id==='string').slice(-2000).map(x=>({id:x.id,date:safe(x.date,10),weight:Number(x.weight)||0,note:safe(x.note,120)}));
 s.transactions=arr(raw.transactions).filter(x=>x&&typeof x.id==='string').slice(-5000).map(x=>({id:x.id,type:x.type==='income'?'income':'expense',amount:Number(x.amount)||0,category:safe(x.category,30),date:safe(x.date,10),note:safe(x.note,100)}));
 s.journal=arr(raw.journal).filter(x=>x&&typeof x.id==='string').slice(-3000).map(x=>({id:x.id,date:safe(x.date,10),title:safe(x.title,80),text:safe(x.text,3000),updatedAt:safe(x.updatedAt,40)}));
 s.learning=arr(raw.learning).filter(x=>x&&typeof x.id==='string').slice(-3000).map(x=>({id:x.id,date:safe(x.date,10),topic:safe(x.topic,100),minutes:Number(x.minutes)||0,note:safe(x.note,500)}));
 s.life=arr(raw.life).filter(x=>x&&typeof x.id==='string').slice(-2000).map(x=>({id:x.id,title:safe(x.title,100),done:!!x.done,createdAt:safe(x.createdAt,40)}));
 s.legacyArchive=raw.legacyArchive??null;
 return s;
}
let state;
try{const raw=localStorage.getItem(KEY);state=normalize(raw?JSON.parse(raw):null);}catch(e){state=blank();console.error('本地数据读取失败',e);}
let page='home',taskFilter='all';
const quotes=['把今天走稳，明天自然会更远。','不必急着抵达，持续向前就很好。','生活不是等待被安排，而是亲手一点点搭建。','把注意力放回眼前，行动会带来答案。','小事认真做，日子就会慢慢变好。','今天完成一点点，也是在靠近想要的生活。'];
let quoteIndex=Math.floor(Math.random()*quotes.length);
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(state));if(window.LifeSync?.schedule)window.LifeSync.schedule(state);const el=$('saveState');if(el)el.textContent=navigator.onLine?'● 已保存，等待同步':'● 本地已保存';}
 catch(e){alert('保存失败：设备存储空间可能不足。请先导出数据，再清理不需要的记录。');console.error(e);}
}
function dateText(d){if(!d)return '';const p=d.split('-');return p.length===3?p[1]+'月'+p[2]+'日':d;}
function money(n){return '¥'+(Number(n)||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});}
function empty(msg){return '<div class="empty-state">'+escapeHtml(msg)+'</div>';}
function row(title,sub,done,id,kind){return '<div class="list-row '+(done?'completed':'')+'"><button class="check-button '+(done?'checked':'')+'" data-toggle="'+kind+'" data-id="'+escapeHtml(id)+'" aria-label="'+(done?'取消完成':'标记完成')+'">'+(done?'✓':'')+'</button><div class="row-main"><strong>'+escapeHtml(title)+'</strong><small>'+escapeHtml(sub||'')+'</small></div><button class="row-delete" data-delete="'+kind+'" data-id="'+escapeHtml(id)+'" aria-label="删除">×</button></div>';}
function nav(next){
 page=next;
 document.querySelectorAll('.page').forEach(el=>el.classList.toggle('active',el.dataset.page===next));
 document.querySelectorAll('[data-nav]').forEach(el=>el.classList.toggle('active',el.dataset.nav===next));
 window.scrollTo({top:0,behavior:'smooth'});
 render();
}
function openDrawer(){ $('profileDrawer').classList.add('open');$('profileDrawer').setAttribute('aria-hidden','false');$('scrim').hidden=false; }
function closeDrawer(){ $('profileDrawer').classList.remove('open');$('profileDrawer').setAttribute('aria-hidden','true');$('scrim').hidden=true; }
function renderHome(){
 $('todayLabel').textContent=new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
 $('focusInput').value=state.focus.date===today()?state.focus.text:'';
 $('focusDisplay').textContent=state.focus.date===today()&&state.focus.text?state.focus.text:'今天还没有设定重点';
 $('focusDisplay').classList.toggle('is-done',state.focus.date===today()&&state.focus.done);
 $('focusDoneBtn').hidden=!(state.focus.date===today()&&state.focus.text);
 $('focusDoneBtn').textContent=state.focus.done?'✓ 已完成（点击撤销）':'✓ 标记为已完成';
 const todayTasks=state.tasks.filter(t=>t.date===today()),open=todayTasks.filter(t=>!t.done);
 $('homeTaskCount').textContent=String(open.length);$('homeTaskHint').textContent=todayTasks.length?('今天共 '+todayTasks.length+' 项'):'从一件小事开始';
 const doneHabits=state.habits.filter(h=>h.checks.includes(today())).length;
 $('homeHabitCount').textContent=doneHabits+'/'+state.habits.length;
 $('homeWorkoutCount').textContent=String(state.workouts.filter(w=>w.date>=weekStart()).length);
 const tx=state.transactions.filter(t=>t.date.startsWith(month()));
 const bal=tx.reduce((a,t)=>a+(t.type==='income'?t.amount:-t.amount),0);
 $('homeBalance').textContent=(bal<0?'-':'')+'¥'+Math.abs(bal).toFixed(0);
 $('homeTaskList').innerHTML=open.length?open.slice(0,4).map(t=>row(t.title,dateText(t.date),false,t.id,'task')).join(''):empty('今天暂时没有待办，给自己留一点空间。');
 $('dailyQuoteText').textContent=quotes[quoteIndex];
}
function weekStart(){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.toISOString().slice(0,10);}
function renderPlan(){
 const items=state.tasks.filter(t=>taskFilter==='all'||(taskFilter==='open'?!t.done:t.done)).sort((a,b)=>a.date.localeCompare(b.date)||a.done-b.done);
 $('taskList').innerHTML=items.length?items.map(t=>row(t.title,dateText(t.date)+' · '+({high:'重要',normal:'普通',low:'有空再做'}[t.priority]),t.done,t.id,'task')).join(''):empty('这里还没有任务。添加一项就开始。');
 const todayItems=state.tasks.filter(t=>t.date===today());$('taskProgress').textContent=todayItems.filter(t=>t.done).length+'/'+todayItems.length+' 已完成';
 $('habitList').innerHTML=state.habits.length?state.habits.map(h=>row(h.name,h.checks.includes(today())?'今天已打卡':'今天尚未打卡',h.checks.includes(today()),h.id,'habit')).join(''):empty('添加一个想坚持的小习惯。');
}
function renderHealth(){
 const workouts=state.workouts.slice().sort((a,b)=>b.date.localeCompare(a.date));
 $('healthWorkoutCount').textContent=String(workouts.filter(w=>w.date>=weekStart()).length);
 const latest=state.body.slice().sort((a,b)=>b.date.localeCompare(a.date))[0];$('latestWeight').textContent=latest?latest.weight.toFixed(1):'—';
 $('workoutList').innerHTML=workouts.length?workouts.slice(0,12).map(w=>'<div class="list-row"><div class="row-main"><strong>'+escapeHtml(w.type)+' · '+w.minutes+' 分钟</strong><small>'+dateText(w.date)+' '+escapeHtml(w.note)+'</small></div><button class="row-delete" data-delete="workout" data-id="'+escapeHtml(w.id)+'">×</button></div>').join(''):empty('还没有训练记录。');
 $('bodyList').innerHTML=state.body.length?state.body.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12).map(b=>'<div class="list-row"><div class="row-main"><strong>'+b.weight.toFixed(1)+' kg</strong><small>'+dateText(b.date)+' '+escapeHtml(b.note)+'</small></div><button class="row-delete" data-delete="body" data-id="'+escapeHtml(b.id)+'">×</button></div>').join(''):empty('记录一次身体数据，观察长期变化。');
}
function renderFinance(){
 const tx=state.transactions.filter(t=>t.date.startsWith(month()));
 const income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),expense=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
 $('monthIncome').textContent=money(income);$('monthExpense').textContent=money(expense);$('monthNet').textContent=money(income-expense);
 $('financeList').innerHTML=state.transactions.length?state.transactions.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30).map(t=>'<div class="list-row"><div class="row-main"><strong>'+escapeHtml(t.category)+' · '+escapeHtml(t.note||'无备注')+'</strong><small>'+dateText(t.date)+'</small></div><strong style="color:'+(t.type==='income'?'#238b68':'#d65c64')+'">'+(t.type==='income'?'+':'−')+money(t.amount)+'</strong><button class="row-delete" data-delete="transaction" data-id="'+escapeHtml(t.id)+'">×</button></div>').join(''):empty('还没有账单。记录第一笔收支。');
}
function renderJournal(){
 const items=state.journal.slice().sort((a,b)=>b.date.localeCompare(a.date));
 $('journalList').innerHTML=items.length?items.map(j=>'<details class="journal-card"><summary><strong>'+escapeHtml(j.title||'日常记录')+'</strong><small>'+dateText(j.date)+'　⌄</small></summary><div class="journal-body">'+escapeHtml(j.text)+'</div><div><button class="text-button" data-edit-journal="'+escapeHtml(j.id)+'">编辑</button><button class="text-button danger-text" data-delete="journal" data-id="'+escapeHtml(j.id)+'">删除</button></div></details>').join(''):empty('还没有日记。给今天留下一点文字。');
}
function renderLearning(){
 $('learningList').innerHTML=state.learning.length?state.learning.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>'<div class="list-row"><div class="row-main"><strong>'+escapeHtml(x.topic)+' · '+x.minutes+' 分钟</strong><small>'+dateText(x.date)+' '+escapeHtml(x.note)+'</small></div><button class="row-delete" data-delete="learning" data-id="'+escapeHtml(x.id)+'">×</button></div>').join(''):empty('学习记录会在这里积累。');
}
function renderLife(){$('lifeList').innerHTML=state.life.length?state.life.map(x=>row(x.title,x.done?'已完成':'待处理',x.done,x.id,'life')).join(''):empty('还没有生活事务。');}
function renderGrowth(){
 $('growthHealth').textContent=state.workouts.length;$('growthMind').textContent=state.learning.length;$('growthDiscipline').textContent=state.tasks.filter(t=>t.done).length;$('growthWealth').textContent=state.transactions.length;$('growthLife').textContent=state.life.filter(x=>x.done).length;
}
function render(){if(page==='home')renderHome();if(page==='plan')renderPlan();if(page==='health')renderHealth();if(page==='finance')renderFinance();if(page==='journal')renderJournal();if(page==='learning')renderLearning();if(page==='life')renderLife();if(page==='growth')renderGrowth();if(page==='more'){}}
function setDefaultDates(){['taskDate','workoutDate','bodyDate','financeDate','journalDate','learningDate'].forEach(id=>{if($(id)&&!$(id).value)$(id).value=today();});}
function addTask(title,date,priority){state.tasks.push({id:uid(),title:safe(title,100).trim(),date:date||today(),priority:priority||'normal',done:false,createdAt:new Date().toISOString()});save();render();}
function removeItem(kind,id){
 const map={task:'tasks',habit:'habits',workout:'workouts',body:'body',transaction:'transactions',journal:'journal',learning:'learning',life:'life'};
 const key=map[kind];if(!key)return;
 if(!confirm('确定删除这条记录吗？'))return;
 state[key]=state[key].filter(x=>x.id!==id);save();render();
}
function toggleItem(kind,id){
 if(kind==='task'){const t=state.tasks.find(x=>x.id===id);if(t)t.done=!t.done;}
 if(kind==='habit'){const h=state.habits.find(x=>x.id===id);if(h){h.checks=h.checks.includes(today())?h.checks.filter(d=>d!==today()):[...h.checks,today()];}}
 if(kind==='life'){const x=state.life.find(x=>x.id===id);if(x)x.done=!x.done;}
 save();render();
}
document.addEventListener('click',e=>{
 const navBtn=e.target.closest('[data-nav]');if(navBtn){e.preventDefault();nav(navBtn.dataset.nav);return;}
 const del=e.target.closest('[data-delete]');if(del){removeItem(del.dataset.delete,del.dataset.id);return;}
 const toggle=e.target.closest('[data-toggle]');if(toggle){toggleItem(toggle.dataset.toggle,toggle.dataset.id);return;}
 const filter=e.target.closest('[data-task-filter]');if(filter){taskFilter=filter.dataset.taskFilter;document.querySelectorAll('[data-task-filter]').forEach(b=>b.classList.toggle('active',b===filter));renderPlan();return;}
 const quick=e.target.closest('[data-quick]');if(quick){const map={task:['plan','taskTitle'],journal:['journal','journalText'],expense:['finance','financeAmount'],workout:['health','workoutType']};const target=map[quick.dataset.quick];nav(target[0]);setTimeout(()=>$ (target[1])?.focus(),80);return;}
 const edit=e.target.closest('[data-edit-journal]');if(edit){const item=state.journal.find(x=>x.id===edit.dataset.editJournal);if(!item)return;const title=prompt('修改标题',item.title);if(title===null)return;const text=prompt('修改内容',item.text);if(text===null)return;item.title=safe(title,80);item.text=safe(text,3000);item.updatedAt=new Date().toISOString();save();renderJournal();}
});
$('myBtn').addEventListener('click',openDrawer);$('scrim').addEventListener('click',closeDrawer);document.querySelectorAll('[data-close-drawer]').forEach(b=>b.addEventListener('click',closeDrawer));
$('focusForm').addEventListener('submit',e=>{e.preventDefault();const text=$('focusInput').value.trim();if(!text)return;state.focus={date:today(),text,done:false};save();renderHome();});
$('focusDoneBtn').addEventListener('click',()=>{if(state.focus.date!==today())return;state.focus.done=!state.focus.done;save();renderHome();});
$('taskForm').addEventListener('submit',e=>{e.preventDefault();addTask($('taskTitle').value,$('taskDate').value,$('taskPriority').value);$('taskTitle').value='';});
$('habitForm').addEventListener('submit',e=>{e.preventDefault();const name=$('habitName').value.trim();if(!name)return;state.habits.push({id:uid(),name:safe(name,40),checks:[]});$('habitName').value='';save();renderPlan();});
$('workoutForm').addEventListener('submit',e=>{e.preventDefault();state.workouts.unshift({id:uid(),date:$('workoutDate').value,minutes:Number($('workoutMinutes').value),type:safe($('workoutType').value,60),note:safe($('workoutNote').value,300)});e.target.reset();setDefaultDates();save();renderHealth();});
$('bodyForm').addEventListener('submit',e=>{e.preventDefault();state.body.unshift({id:uid(),date:$('bodyDate').value,weight:Number($('bodyWeight').value),note:safe($('bodyNote').value,120)});e.target.reset();setDefaultDates();save();renderHealth();});
$('financeForm').addEventListener('submit',e=>{e.preventDefault();const amount=Number($('financeAmount').value);if(!(amount>0))return;state.transactions.unshift({id:uid(),type:$('financeType').value,amount,category:safe($('financeCategory').value,30),date:$('financeDate').value,note:safe($('financeNote').value,100)});e.target.reset();setDefaultDates();save();renderFinance();});
$('journalForm').addEventListener('submit',e=>{e.preventDefault();const text=$('journalText').value.trim();if(!text){alert('先写一点内容再保存吧。');return;}const date=$('journalDate').value;const old=state.journal.find(j=>j.date===date);if(old){old.title=safe($('journalTitle').value,80);old.text=text;old.updatedAt=new Date().toISOString();}else state.journal.unshift({id:uid(),date,title:safe($('journalTitle').value,80),text,updatedAt:new Date().toISOString()});e.target.reset();setDefaultDates();save();renderJournal();});
$('learningForm').addEventListener('submit',e=>{e.preventDefault();state.learning.unshift({id:uid(),date:$('learningDate').value,topic:safe($('learningTopic').value,100),minutes:Number($('learningMinutes').value),note:safe($('learningNote').value,500)});e.target.reset();setDefaultDates();save();renderLearning();});
$('lifeForm').addEventListener('submit',e=>{e.preventDefault();const title=$('lifeTitle').value.trim();if(!title)return;state.life.unshift({id:uid(),title:safe(title,100),done:false,createdAt:new Date().toISOString()});$('lifeTitle').value='';save();renderLife();});
$('quoteRefresh').addEventListener('click',()=>{quoteIndex=(quoteIndex+1)%quotes.length;$('dailyQuoteText').textContent=quotes[quoteIndex];});
$('profileName').value=state.profile.name;$('profileGoal').value=state.profile.goal;
$('profileSave').addEventListener('click',()=>{state.profile.name=safe($('profileName').value,30);state.profile.goal=safe($('profileGoal').value,300);save();alert('个人资料已保存。');});
$('exportData').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='zhu-data-'+today()+'.json';a.click();URL.revokeObjectURL(url);});
$('importData').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const parsed=JSON.parse(await file.text());if(!confirm('导入会替换当前筑数据。建议先导出当前数据，确定继续吗？'))return;state=normalize(parsed);save();location.reload();}catch(err){alert('文件无法识别，请选择筑导出的 JSON 数据。');}finally{e.target.value='';}});
$('dailyQuoteText').textContent=quotes[quoteIndex];
setDefaultDates();
if(state.legacyArchive){console.info('旧版数据已保留在筑数据导出文件的 legacyArchive 字段中。');}
render();
if(state.legacyArchive) save();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
})();