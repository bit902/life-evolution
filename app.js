(() => {
'use strict';
const KEY='life-evolution-v1', $=id=>document.getElementById(id);
const today=()=>new Date().toLocaleDateString('sv-SE');
const monthNow=()=>today().slice(0,7);
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
let growthSuggestedTask=null;
const categories=['body','mind','discipline','social','wealth'];
const PROFILE_FIELDS=['preferredName','birthDate','city','occupation','education','bio','height','weight','healthNotes','skills','interests','strengths','weaknesses','incomeSources','financialGoals','values','principles','longTermGoals','socialNotes'];
const emptyProfile=()=>Object.fromEntries(PROFILE_FIELDS.map(k=>[k,'']));
const cleanProfile=value=>{const out=emptyProfile();if(validRecord(value))PROFILE_FIELDS.forEach(k=>{if(typeof value[k]==='string')out[k]=value[k].slice(0,k==='bio'||k==='longTermGoals'?1000:800)});return out};
const emptyState=()=>({version:1,profile:emptyProfile(),profileHistory:[],xp:0,tasks:[],habits:[{id:uid(),name:'喝足够的水',checks:[]},{id:uid(),name:'阅读或学习 20 分钟',checks:[]},{id:uid(),name:'完成一次运动',checks:[]}],journal:{},mood:{},quickNotes:[],stats:{body:1,mind:1,discipline:1,social:1,wealth:1},unlocked:[],fitness:{workouts:[]},finance:{transactions:[],budgets:{}},dailyFocus:{date:'',title:'',done:false},growth:{body:[],learning:[],social:[],wealth:[]},goals:[]});
function validRecord(v){return v&&typeof v==='object'&&!Array.isArray(v);}
function sanitize(raw){
 const base=emptyState();if(!validRecord(raw)||raw.version!==1||!Array.isArray(raw.tasks)||!Array.isArray(raw.habits)||!Number.isFinite(raw.xp)||raw.xp<0)throw new Error('数据格式无效');
 const tasks=raw.tasks.filter(t=>t&&typeof t.id==='string'&&typeof t.title==='string'&&typeof t.done==='boolean'&&categories.includes(t.category)&&typeof t.createdAt==='string').map(t=>({...t,goalId:typeof t.goalId==='string'?t.goalId:'',completedAt:t.done&&typeof t.completedAt==='string'?t.completedAt:''}));
 const habits=raw.habits.filter(h=>h&&typeof h.id==='string'&&typeof h.name==='string'&&h.name.trim().length>0&&h.name.length<=60&&Array.isArray(h.checks)&&h.checks.every(d=>typeof d==='string')).map(h=>({...h,checks:[...new Set(h.checks.filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(-3650)}));
 const stats={...base.stats};if(validRecord(raw.stats))categories.forEach(k=>{if(Number.isFinite(raw.stats[k]))stats[k]=Math.min(99,Math.max(1,Math.floor(raw.stats[k])))});
 const fitness=validRecord(raw.fitness)?raw.fitness:base.fitness;
 const workouts=Array.isArray(fitness.workouts)?fitness.workouts.filter(w=>w&&typeof w.id==='string'&&['A','B','自由训练'].includes(w.type)&&typeof w.date==='string'&&Number.isFinite(w.duration)&&w.duration>0&&w.duration<=300&&typeof w.notes==='string'&&typeof w.createdAt==='string').map(w=>({...w,exercises:Array.isArray(w.exercises)?w.exercises.filter(x=>x&&typeof x.name==='string'&&x.name.trim()&&Number.isInteger(x.sets)&&x.sets>=1&&x.sets<=20&&Number.isInteger(x.reps)&&x.reps>=1&&x.reps<=200).slice(0,20):[]})):base.fitness.workouts;
 const startDate=typeof fitness.startDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(fitness.startDate)?fitness.startDate:(workouts.length?[...workouts].sort((a,b)=>a.date.localeCompare(b.date))[0].date:'');
 const growth=validRecord(raw.growth)?raw.growth:base.growth;
 const cleanRows=(rows,valid)=>Array.isArray(rows)?rows.filter(valid).slice(0,1000):[];
 const body=cleanRows(growth.body,x=>x&&typeof x.id==='string'&&typeof x.date==='string'&&Number.isFinite(x.weight)&&x.weight>=20&&x.weight<=500&&Number.isFinite(x.waist)&&x.waist>=0&&x.waist<=300);
 const learning=cleanRows(growth.learning,x=>x&&typeof x.id==='string'&&typeof x.date==='string'&&Number.isInteger(x.minutes)&&x.minutes>=1&&x.minutes<=1440&&typeof x.topic==='string'&&x.topic.length<=100);
 const social=cleanRows(growth.social,x=>x&&typeof x.id==='string'&&typeof x.date==='string'&&typeof x.kind==='string'&&x.kind.length<=50&&typeof x.note==='string'&&x.note.length<=160);
 const wealth=cleanRows(growth.wealth,x=>x&&typeof x.id==='string'&&typeof x.date==='string'&&Number.isFinite(x.assets)&&x.assets>=0&&x.assets<=1e12&&Number.isFinite(x.liabilities)&&x.liabilities>=0&&x.liabilities<=1e12);
 const finance=validRecord(raw.finance)?raw.finance:base.finance;
 const transactions=Array.isArray(finance.transactions)?finance.transactions.filter(t=>t&&typeof t.id==='string'&&['income','expense'].includes(t.type)&&Number.isFinite(t.amount)&&t.amount>0&&t.amount<=999999999&&typeof t.category==='string'&&typeof t.date==='string'&&typeof t.note==='string'):base.finance.transactions;
 const budgets={};if(validRecord(finance.budgets))Object.entries(finance.budgets).forEach(([m,v])=>{if(/^\d{4}-\d{2}$/.test(m)&&Number.isFinite(v)&&v>=0&&v<=999999999)budgets[m]=v;});
 const goals=Array.isArray(raw.goals)?raw.goals.filter(g=>g&&typeof g.id==='string'&&typeof g.title==='string'&&g.title.trim().length>0&&g.title.length<=100&&['body','mind','discipline','social','wealth'].includes(g.dimension)&&['year','quarter','week'].includes(g.period)&&typeof g.targetDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(g.targetDate)&&Number.isInteger(g.progress)&&g.progress>=0&&g.progress<=100&&typeof g.createdAt==='string').map(g=>({...g,targetActions:Number.isInteger(g.targetActions)?Math.min(1000,Math.max(1,g.targetActions)):5,trackingMode:g.trackingMode===true})).slice(0,100):[];
 const profile=cleanProfile(raw.profile);
 const profileHistory=Array.isArray(raw.profileHistory)?raw.profileHistory.filter(x=>x&&typeof x.savedAt==='string'&&validRecord(x.profile)).map(x=>({savedAt:x.savedAt,profile:cleanProfile(x.profile)})).slice(-10):[];
 return {...base,...raw,profile,profileHistory,xp:Math.floor(raw.xp),tasks,habits,stats,unlocked:Array.isArray(raw.unlocked)?raw.unlocked.filter(x=>typeof x==='string'):[],journal:validRecord(raw.journal)?raw.journal:{},mood:validRecord(raw.mood)?raw.mood:{},quickNotes:Array.isArray(raw.quickNotes)?raw.quickNotes.filter(n=>n&&typeof n.id==='string'&&typeof n.date==='string'&&typeof n.text==='string'&&typeof n.createdAt==='string').slice(0,1000):[],fitness:{workouts,startDate},finance:{transactions,budgets},growth:{body,learning,social,wealth},goals,dailyFocus:validRecord(raw.dailyFocus)&&typeof raw.dailyFocus.title==='string'?{date:typeof raw.dailyFocus.date==='string'?raw.dailyFocus.date:'',title:raw.dailyFocus.title.slice(0,100),done:raw.dailyFocus.done===true}:{date:'',title:'',done:false}};
}
function load(){try{const raw=localStorage.getItem(KEY);if(!raw)return emptyState();const clean=sanitize(JSON.parse(raw)),normalized=JSON.stringify(clean);if(normalized!==raw)localStorage.setItem(KEY,normalized);return clean}catch(e){console.warn('读取数据失败',e);return emptyState()}}
let state=load(),activePage='home',phase=1,workoutDay='A',renderedExerciseType=null;
function persist(){try{localStorage.setItem(KEY,JSON.stringify(state));$('saveState').textContent='● 已保存';if(window.LifeSync)window.LifeSync.schedule(state)}catch(e){$('saveState').textContent='● 保存失败';toast('保存失败：设备存储空间可能不足');console.error(e)}}
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2200)}
function money(n){return '¥'+(Math.round((n+Number.EPSILON)*100)/100).toFixed(2)}
function levelInfo(xp){let level=1,left=Math.max(0,xp),need=100;while(left>=need&&level<999){left-=need;level++;need=100+(level-1)*25}return {level,inside:left,need}}
function awardXP(n,cat){const before=levelInfo(state.xp).level;state.xp=Math.max(0,state.xp+n);if(cat&&state.stats[cat]!==undefined)state.stats[cat]=Math.min(99,state.stats[cat]+1);if(levelInfo(state.xp).level>before)toast('升级成功！你现在是 LV.'+levelInfo(state.xp).level)}
function renderHero(){const x=levelInfo(state.xp);$('profileDisplayName').textContent=state.profile.preferredName||'进化者';$('levelValue').textContent=x.level;$('xpText').textContent=x.inside+' / '+x.need;$('xpFill').style.width=(x.inside/x.need*100)+'%';$('nextLevelText').textContent='再获得 '+(x.need-x.inside)+' XP 即可升级';const ranks=['见习者','探索者','行动者','进阶者','精英冒险者','传奇进化者'];$('rankLabel').textContent=ranks[Math.min(5,Math.floor((x.level-1)/5))]+' · LV.'+x.level;$('todayLabel').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short'});Object.entries(state.stats).forEach(([k,v])=>{const el=$('stat-'+k);if(el){el.textContent=v;el.parentElement.querySelector('i').style.width=Math.min(100,v*5)+'%'}})}
function renderTasks(){const list=$('taskList');list.innerHTML='';const rows=state.tasks.filter(t=>!t.done||t.completedAt===today());const done=rows.filter(t=>t.done&&t.completedAt===today()).length;$('taskCount').textContent=done+' / '+rows.length+' 完成';if(!rows.length){list.innerHTML='<div class="empty-state">今天还没有任务。添加一项行动，开始积累经验。</div>';return}rows.forEach(t=>{const item=document.createElement('div');item.className='task-item'+(t.done?' done':'');const check=document.createElement('button');check.className='task-check';check.type='button';check.textContent=t.done?'✓':'';check.setAttribute('aria-label',t.done?'标记未完成':'完成任务');check.addEventListener('click',()=>{t.done=!t.done;t.completedAt=t.done?today():'';if(t.goalId)updateGoalProgress(t.goalId);if(t.done){awardXP(20,t.category);toast('任务完成 +20 XP')}else{state.xp=Math.max(0,state.xp-20);state.stats[t.category]=Math.max(1,state.stats[t.category]-1);toast('已撤销任务，经验已扣回')}persist();renderAll()});const copy=document.createElement('div');copy.className='task-copy';const title=document.createElement('strong');title.textContent=t.title;const meta=document.createElement('div');meta.className='task-meta';meta.textContent=({body:'体能',mind:'智力',discipline:'纪律',social:'社交',wealth:'财富'})[t.category]+(t.createdAt===today()?' · 今日任务':' · 待处理任务')+(t.goalId?' · '+(state.goals.find(g=>g.id===t.goalId)?.title||'关联目标'):'' );copy.append(title,meta);const del=document.createElement('button');del.className='delete-button';del.type='button';del.textContent='×';del.setAttribute('aria-label','删除任务');del.addEventListener('click',()=>{if(t.done){state.xp=Math.max(0,state.xp-20);state.stats[t.category]=Math.max(1,state.stats[t.category]-1)}state.tasks=state.tasks.filter(x=>x.id!==t.id);if(t.goalId)updateGoalProgress(t.goalId);persist();renderAll()});item.append(check,copy,del);list.append(item)})}
function renderHabits(){const list=$('habitList');list.innerHTML='';if(!state.habits.length){list.innerHTML='<div class="empty-state">还没有习惯，添加一个小目标吧。</div>';return}state.habits.forEach(h=>{const done=h.checks.includes(today()),item=document.createElement('div');item.className='habit-item'+(done?' done':'');const check=document.createElement('button');check.className='habit-check';check.type='button';check.textContent=done?'✓':'';check.setAttribute('aria-label',done?'取消今日打卡':'完成今日打卡');check.addEventListener('click',()=>{if(done){h.checks=h.checks.filter(d=>d!==today());state.xp=Math.max(0,state.xp-10);state.stats.discipline=Math.max(1,state.stats.discipline-1);toast('已取消打卡')}else{h.checks.push(today());awardXP(10,'discipline');toast('习惯打卡 +10 XP')}persist();renderAll()});const copy=document.createElement('div');copy.className='habit-copy';const title=document.createElement('strong');title.textContent=h.name;const meta=document.createElement('div');meta.className='task-meta';meta.textContent='累计打卡 '+h.checks.length+' 天';copy.append(title,meta);const del=document.createElement('button');del.className='delete-button';del.type='button';del.textContent='×';del.setAttribute('aria-label','删除习惯');del.addEventListener('click',()=>{state.habits=state.habits.filter(x=>x.id!==h.id);persist();renderAll()});item.append(check,copy,del);list.append(item)})}
const achievements=[{id:'first-task',icon:'⚔️',name:'初次出征',desc:'完成第一个任务',ok:()=>state.tasks.some(t=>t.done)},{id:'five-tasks',icon:'🏅',name:'行动派',desc:'累计完成 5 个任务',ok:()=>state.tasks.filter(t=>t.done).length>=5},{id:'habit-three',icon:'🌱',name:'习惯萌芽',desc:'累计完成 3 次习惯打卡',ok:()=>state.habits.reduce((n,h)=>n+h.checks.length,0)>=3},{id:'level-five',icon:'👑',name:'实力进阶',desc:'角色达到 5 级',ok:()=>levelInfo(state.xp).level>=5},{id:'first-workout',icon:'💪',name:'初次训练',desc:'记录第一次训练',ok:()=>state.fitness.workouts.length>=1},{id:'first-ledger',icon:'💰',name:'财务起步',desc:'记录第一笔账单',ok:()=>state.finance.transactions.length>=1}];
function renderAchievements(){const grid=$('achievementGrid');grid.innerHTML='';let count=0;achievements.forEach(a=>{if(a.ok()&&!state.unlocked.includes(a.id)){state.unlocked.push(a.id);persist()}const yes=state.unlocked.includes(a.id);if(yes)count++;const card=document.createElement('div');card.className='achievement-card'+(yes?' unlocked':'');const icon=document.createElement('div');icon.className='achievement-icon';icon.textContent=yes?a.icon:'🔒';const box=document.createElement('div');const name=document.createElement('strong');name.textContent=a.name;const desc=document.createElement('small');desc.textContent=yes?'已解锁 · '+a.desc:a.desc;box.append(name,desc);card.append(icon,box);grid.append(card)});$('achievementCount').textContent=count+' / '+achievements.length+' 解锁'}
function renderJournal(){
 const current=state.journal[today()]||'';$('journalInput').value=current;$('journalDate').textContent=today();
 const mood=state.mood[today()]||'';document.querySelectorAll('#moodButtons button').forEach(b=>b.classList.toggle('selected',b.dataset.mood===mood));
 $('journalHint').textContent='已保存 · '+today()+' · '+current.length+' / 1200 字';
 const list=$('journalHistory');list.innerHTML='';
 const dates=Object.keys(state.journal).filter(d=>state.journal[d]||state.mood[d]).sort().reverse().slice(0,30);
 if(!dates.length){list.innerHTML='<div class="empty-state">还没有历史日记。</div>'}
 dates.forEach(d=>{
  const row=document.createElement('details');row.className='journal-record';
  const head=document.createElement('summary');head.className='journal-record-head';
  const date=document.createElement('strong');date.textContent=d;
  const meta=document.createElement('span');meta.className='journal-record-meta';meta.textContent=[state.mood[d]||'',state.journal[d]?'点击查看内容':'仅心情记录'].filter(Boolean).join(' · ');
  head.append(date,meta);
  const body=document.createElement('p');body.className='journal-record-body';body.textContent=state.journal[d]||'当天没有填写文字记录。';
  row.append(head,body);list.append(row)
 });
 const quick=$('quickList');quick.innerHTML='';
 const notes=[...state.quickNotes].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,30);
 if(!notes.length)quick.innerHTML='<div class="empty-state">还没有快速记录。</div>';
 notes.forEach(n=>{const row=document.createElement('article');row.className='record-item';const head=document.createElement('div');head.className='record-head';const date=document.createElement('strong');date.textContent=n.date;const del=document.createElement('button');del.className='record-delete';del.type='button';del.textContent='删除';del.addEventListener('click',()=>{state.quickNotes=state.quickNotes.filter(x=>x.id!==n.id);persist();renderJournal()});head.append(date,del);const body=document.createElement('p');body.textContent=n.text;row.append(head,body);quick.append(row)})
}
const movesByDay={
 A:[
  {name:'引体向上进阶',detail:'背部与握力；按能力选择悬垂、肩胛引体、负向或标准引体',reps:['悬垂 2×20–30秒；肩胛引体 3×5','悬垂 2×30–40秒；肩胛引体 3×8；负向 2×2','标准引体尝试 4×1–3；不足时做负向 3×2']},
  {name:'标准俯卧撑',detail:'胸、肩、肱三头肌',reps:['3×8–12','3×10–15','4×8–15']},
  {name:'徒手深蹲',detail:'股四头肌与臀部',reps:['3×12–15','3×15–20','4×12–20']},
  {name:'单腿臀桥',detail:'左右分别完成，强化臀部',reps:['2×每侧10','3×每侧12','3×每侧15']},
  {name:'派克俯卧撑',detail:'肩部推力，保持躯干稳定',reps:['2×6–8','3×8–10','3×10–12']},
  {name:'平板交替抬腿',detail:'核心抗旋转与稳定',reps:['2×每侧10','3×每侧12','3×每侧15']},
  {name:'提踵',detail:'小腿；顶端停顿 1 秒',reps:['2×15','3×20','3×20–25']}
 ],
 B:[
  {name:'引体向上技术组',detail:'与 A 日错开强度；练习肩胛控制或少量标准引体',reps:['肩胛引体 3×5；悬垂 2×20秒','负向引体 3×2；肩胛引体 2×8','标准引体 3×1–3；保留 1–2 次余力']},
  {name:'窄距俯卧撑',detail:'肱三头肌与胸部；必要时抬高手部降低难度',reps:['2×6–10','3×8–12','3×10–15']},
  {name:'反向弓步蹲',detail:'左右交替，膝盖朝脚尖方向',reps:['2×每侧8','3×每侧10','3×每侧12']},
  {name:'单腿髋铰链',detail:'徒手单腿硬拉动作模式，控制平衡',reps:['2×每侧8','3×每侧10','3×每侧12']},
  {name:'臀桥',detail:'顶端收紧臀部，不用腰部代偿',reps:['3×12','3×15','4×15']},
  {name:'死虫式',detail:'腰背保持稳定，左右交替',reps:['2×每侧8','3×每侧10','3×每侧12']},
  {name:'俯卧 Y-T 肩胛控制',detail:'俯卧抬臂，改善肩胛控制；动作轻缓',reps:['2×每种形态8','2×每种形态10','3×每种形态10']}
 ]
};
function renderProgram(){const week=state.fitness.startDate?Math.min(12,Math.max(1,Math.floor((new Date(today()+'T12:00:00')-new Date(state.fitness.startDate+'T12:00:00'))/604800000)+1)):1;const label=state.fitness.startDate?'第 '+week+' 周':'第 1 周 · 完成首次训练后开始计时';document.querySelectorAll('[data-phase]').forEach(b=>b.classList.toggle('active',Number(b.dataset.phase)===phase));document.querySelectorAll('[data-workout]').forEach(b=>b.classList.toggle('active',b.dataset.workout===workoutDay));const node=$('programList');node.innerHTML='';(movesByDay[workoutDay]||[]).forEach((m,i)=>{const row=document.createElement('article');row.className='program-item';const num=document.createElement('span');num.className='program-number';num.textContent=String(i+1).padStart(2,'0');const info=document.createElement('div');info.className='program-info';const name=document.createElement('strong');name.textContent=m.name;const desc=document.createElement('small');desc.textContent=m.detail;info.append(name,desc);const dose=document.createElement('b');dose.textContent=m.reps[phase-1];row.append(num,info,dose);node.append(row)});$('trainingWeek').textContent=label+' · '+(workoutDay==='A'?'A 日':'B 日')}
function recommendedDose(text){const match=String(text||'').match(/(\d+)\s*[×x]\s*(?:(?:每侧|每种形态)\s*)?(\d+)/);return match?{sets:Math.min(20,Math.max(1,Number(match[1]))),reps:Math.min(200,Math.max(1,Number(match[2])))}:{sets:2,reps:8}}
function renderExerciseInputs(force=false){const root=$('exerciseInputs');if(!root)return;if(!force&&renderedExerciseType===workoutDay)return;renderedExerciseType=workoutDay;root.innerHTML='';const templates=workoutDay==='自由训练'?[]:(movesByDay[workoutDay]||[]);templates.forEach(m=>{const dose=recommendedDose(m.reps[phase-1]);addExerciseRow(m.name,dose.sets,dose.reps)});$('workoutType').value=workoutDay}
function addExerciseRow(name='',sets=3,reps=8){const root=$('exerciseInputs');const row=document.createElement('div');row.className='exercise-input-row';const title=document.createElement('label');title.className='exercise-name-field';title.textContent='动作名称';const nameInput=document.createElement('input');nameInput.type='text';nameInput.maxLength=50;nameInput.required=true;nameInput.value=name;nameInput.placeholder='例如：标准俯卧撑';nameInput.className='exercise-name';title.append(nameInput);const setsLabel=document.createElement('label');setsLabel.textContent='组数';const setsInput=document.createElement('input');setsInput.type='number';setsInput.min='1';setsInput.max='20';setsInput.step='1';setsInput.inputMode='numeric';setsInput.required=true;setsInput.value=String(sets);setsInput.className='exercise-sets';setsLabel.append(setsInput);const repsLabel=document.createElement('label');repsLabel.textContent='每组次数';const repsInput=document.createElement('input');repsInput.type='number';repsInput.min='1';repsInput.max='200';repsInput.step='1';repsInput.inputMode='numeric';repsInput.required=true;repsInput.value=String(reps);repsInput.className='exercise-reps';repsLabel.append(repsInput);const remove=document.createElement('button');remove.type='button';remove.className='remove-exercise';remove.textContent='移除';remove.addEventListener('click',()=>row.remove());row.append(title,setsLabel,repsLabel,remove);root.append(row)}
function renderFitness(){const week=state.fitness.startDate?Math.min(12,Math.max(1,Math.floor((new Date(today()+'T12:00:00')-new Date(state.fitness.startDate+'T12:00:00'))/604800000)+1)):1;phase=Math.min(3,Math.ceil(week/4));$('workoutDate').value=$('workoutDate').value||today();$('workoutType').value=workoutDay;renderProgram();renderExerciseInputs();$('workoutTotal').textContent=state.fitness.workouts.length+' 次';const list=$('workoutHistory');list.innerHTML='';const rows=[...state.fitness.workouts].sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,50);if(!rows.length){list.innerHTML='<div class="empty-state">还没有训练记录，完成训练后记一笔。</div>';return}const groups=new Map();rows.forEach(w=>{if(!groups.has(w.date))groups.set(w.date,[]);groups.get(w.date).push(w)});groups.forEach((items,date)=>{const group=document.createElement('section');group.className='workout-date-group';const dateHead=document.createElement('div');dateHead.className='workout-date-heading';const dateTitle=document.createElement('strong');dateTitle.textContent=date;const dateCount=document.createElement('span');dateCount.textContent=items.length+' 次训练';dateHead.append(dateTitle,dateCount);group.append(dateHead);items.forEach(w=>{const row=document.createElement('details');row.className='workout-record';const summary=document.createElement('summary');summary.className='workout-record-summary';const label=document.createElement('strong');label.textContent=(w.type==='自由训练'?'自由训练':w.type+' 日');const meta=document.createElement('span');meta.textContent=w.duration+' 分钟 · '+(w.exercises?.length||0)+' 个动作';summary.append(label,meta);row.append(summary);const body=document.createElement('div');body.className='workout-record-details';const note=document.createElement('p');note.className='workout-record-note';note.textContent=w.notes||'无备注';body.append(note);if(w.exercises&&w.exercises.length){const exerciseList=document.createElement('ul');exerciseList.className='workout-exercise-list';w.exercises.forEach(x=>{const item=document.createElement('li');const name=document.createElement('strong');name.textContent=x.name;const dose=document.createElement('span');dose.textContent=x.sets+' 组 × '+x.reps+' 次';item.append(name,dose);exerciseList.append(item)});body.append(exerciseList)}else{const empty=document.createElement('p');empty.className='workout-record-note';empty.textContent='这条记录没有动作明细';body.append(empty)}const del=document.createElement('button');del.className='record-delete';del.type='button';del.textContent='删除这次训练';del.addEventListener('click',()=>{if(!confirm('删除这条训练记录？已获得的经验不会自动扣回。'))return;state.fitness.workouts=state.fitness.workouts.filter(x=>x.id!==w.id);persist();renderAll()});body.append(del);row.append(body);group.append(row)});list.append(group)})}
function totals(month){const rows=state.finance.transactions.filter(t=>t.date.startsWith(month));const income=rows.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);const expense=rows.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);return {income,expense,balance:income-expense}}
function renderFinance(){const m=monthNow(),sum=totals(m);$('monthIncome').textContent=money(sum.income);$('monthExpense').textContent=money(sum.expense);$('monthBalance').textContent=money(sum.balance);$('homeExpense').textContent=money(sum.expense);const budget=state.finance.budgets[m];$('budgetAmount').value=budget===undefined?'':String(budget);if(budget>0){const pct=sum.expense/budget*100;$('budgetFill').style.width=Math.min(100,pct)+'%';$('budgetText').textContent='已使用 '+pct.toFixed(1)+'% · '+money(sum.expense)+' / '+money(budget)+(pct>100?' · 已超预算':'')}else{$('budgetFill').style.width='0%';$('budgetText').textContent='尚未设置本月预算'}const months=new Set([m,...state.finance.transactions.map(t=>t.date.slice(0,7))]);const filter=$('txMonthFilter'),old=filter.value;filter.innerHTML='';[...months].sort().reverse().forEach(x=>{const o=document.createElement('option');o.value=x;o.textContent=x;filter.append(o)});filter.value=months.has(old)?old:m;const type=$('txTypeFilter').value;const rows=state.finance.transactions.filter(t=>t.date.startsWith(filter.value)&&(type==='all'||t.type===type)).sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));$('transactionTotal').textContent=rows.length+' 笔';const list=$('transactionList');list.innerHTML='';if(!rows.length)list.innerHTML='<div class="empty-state">这个月份还没有账单。</div>';rows.forEach(t=>{const row=document.createElement('article');row.className='record-item transaction-item';const head=document.createElement('div');head.className='record-head';const label=document.createElement('strong');label.textContent=t.category+' · '+t.date;const amount=document.createElement('b');amount.className=t.type==='income'?'income-text':'expense-text';amount.textContent=(t.type==='income'?'+':'−')+money(t.amount);head.append(label,amount);const note=document.createElement('p');note.textContent=t.note|| (t.type==='income'?'收入':'支出');const del=document.createElement('button');del.className='record-delete';del.type='button';del.textContent='删除账单';del.addEventListener('click',()=>{if(!confirm('确定删除这笔账单？'))return;state.finance.transactions=state.finance.transactions.filter(x=>x.id!==t.id);persist();renderAll()});row.append(head,note,del);list.append(row)})}
function renderDailyFocus(){const focus=state.dailyFocus&&state.dailyFocus.date===today()?state.dailyFocus:{date:today(),title:'',done:false};$('focusInput').value=focus.title;$('focusDoneBtn').hidden=!focus.title;$('focusDoneBtn').disabled=focus.done;$('focusDoneBtn').textContent=focus.done?'✓ 今日重点已完成':'标记重点完成';$('focusStatus').textContent=focus.title?(focus.done?'今天已完成这件重要的事':'今天最重要的一件事'):'写下今天最重要的一件事';$('focusDisplay').textContent=focus.title||'还没有设置今日重点';const tasks=state.tasks.filter(x=>!x.done||x.completedAt===today());const habits=state.habits;const total=tasks.length+habits.length;const done=tasks.filter(x=>x.done).length+habits.filter(h=>h.checks.includes(today())).length;$('todayProgressText').textContent=total?done+' / '+total+' 项完成':'尚未添加今日任务或习惯';$('todayProgressFill').style.width=(total?done/total*100:0)+'%'}
function renderOverview(){const w=state.fitness.workouts.filter(x=>x.date===today()).length;const tasks=state.tasks.filter(x=>!x.done||x.completedAt===today());$('homeWorkout').textContent=w+' 次';$('homeTasks').textContent=tasks.filter(x=>x.done).length+' / '+tasks.length;$('homeJournal').textContent=(state.journal[today()]||state.mood[today()])?'已记录':'未记录';renderDailyFocus()}
function renderStats(){ $('statWorkouts').textContent=state.fitness.workouts.length;$('statTransactions').textContent=state.finance.transactions.length;$('statTasks').textContent=state.tasks.filter(t=>t.done).length;$('statHabits').textContent=state.habits.reduce((n,h)=>n+h.checks.length,0)}
function renderWeeklyReview(){
 const now=new Date(today()+'T12:00:00'),day=86400000;
 const start=n=>new Date(now.getTime()-n*day);
 const inWindow=(rows,from,to)=>rows.filter(x=>{const d=new Date(x.date+'T12:00:00');return d>=from&&d<to});
 const currentStart=start(6),previousStart=start(13),tomorrow=start(-1);
 const taskRows=state.tasks.filter(t=>t.done&&t.completedAt).map(t=>({date:t.completedAt}));
 const habitRows=state.habits.flatMap(h=>h.checks.map(date=>({date})));
 const current={
  workouts:inWindow(state.fitness.workouts,currentStart,tomorrow).length,
  learning:inWindow(state.growth.learning,currentStart,tomorrow).reduce((n,x)=>n+x.minutes,0),
  tasks:inWindow(taskRows,currentStart,tomorrow).length,
  habits:inWindow(habitRows,currentStart,tomorrow).length,
  social:inWindow(state.growth.social,currentStart,tomorrow).length
 };
 const previous={
  workouts:inWindow(state.fitness.workouts,previousStart,currentStart).length,
  learning:inWindow(state.growth.learning,previousStart,currentStart).reduce((n,x)=>n+x.minutes,0),
  tasks:inWindow(taskRows,previousStart,currentStart).length,
  habits:inWindow(habitRows,previousStart,currentStart).length,
  social:inWindow(state.growth.social,previousStart,currentStart).length
 };
 const metrics=[['训练',current.workouts,previous.workouts,'次'],['学习',current.learning,previous.learning,'分钟'],['任务',current.tasks,previous.tasks,'项'],['习惯',current.habits,previous.habits,'次'],['社交',current.social,previous.social,'次']];
 const stats=$('weeklyReviewStats');stats.innerHTML='';
 metrics.forEach(([name,value,prior,unit])=>{const card=document.createElement('article');card.className='weekly-review-stat';const label=document.createElement('span');label.textContent=name;const amount=document.createElement('strong');amount.textContent=value+' '+unit;const delta=document.createElement('small');delta.textContent=prior===0?(value?'上周无记录':'上周也无记录'):(value-prior>0?'较上周 +'+(value-prior):value-prior<0?'较上周 '+(value-prior):'与上周持平');card.append(label,amount,delta);stats.append(card)});
 const activeGoals=state.goals.filter(g=>g.progress<100);
 $('weeklyReviewGoals').textContent=activeGoals.length?activeGoals.slice(0,4).map(g=>g.title+' · '+g.progress+'%').join('；'):'暂无进行中的目标。可以先设定一个本周重点。';
 const pending=state.tasks.filter(t=>!t.done);
 $('weeklyReviewTasks').textContent=pending.length?('还有 '+pending.length+' 项未完成：'+pending.slice(0,4).map(t=>t.title).join('、')+(pending.length>4?' 等':'')+'。先处理最重要的一项，过期或不再重要的任务可以删除。'):'没有未完成任务，保持节奏即可。';
 const weakest=[['身体',current.workouts,2,'安排一次训练'],['智力',current.learning,60,'安排一次20分钟学习'],['纪律',current.tasks+current.habits,3,'完成一项重要任务并打卡一个习惯'],['社交',current.social,1,'主动联系一位朋友'],['财富',state.finance.transactions.filter(x=>x.date>=currentStart.toLocaleDateString('sv-SE')&&x.date<=today()).length,2,'整理一次收支记录']].sort((x,y)=>x[1]/x[2]-y[1]/y[2])[0];
 $('weeklyReviewNext').textContent=weakest[0]+'行动较少：'+weakest[3]+'。这是基于本周已记录数据的提醒，不代表你没有做过未记录的事。';
 $('weeklyReviewPeriod').textContent='本周 '+currentStart.toLocaleDateString('sv-SE')+' 至 '+today()+' · 对比前7天';
}
function renderGrowth(){
 const g=state.growth||{body:[],learning:[],social:[],wealth:[]};
 const latest=(rows)=>[...rows].sort((x,y)=>y.date.localeCompare(x.date))[0];
 const b=latest(g.body),w=latest(g.wealth);
 $('growthWeight').textContent=b?b.weight+' kg':'尚未记录';
 $('growthWaist').textContent=b&&b.waist?b.waist+' cm':'—';
 $('growthLearning').textContent=g.learning.reduce((n,x)=>n+x.minutes,0)+' 分钟';
 $('growthSocial').textContent=g.social.length+' 次';
 $('growthNetWorth').textContent=w?money(w.assets-w.liabilities):'尚未记录';
 $('growthBodyDate').textContent=b?'最近记录 '+b.date:'记录体重和腰围，观察长期趋势';
 $('growthWealthDate').textContent=w?'最近记录 '+w.date:'记录资产和负债，计算净资产';
 const now=new Date(today()+'T12:00:00'),since=new Date(now-6*86400000);
 const recent=(rows)=>rows.filter(x=>new Date(x.date+'T12:00:00')>=since&&x.date<=today());
 const weekLearn=recent(g.learning).reduce((n,x)=>n+x.minutes,0);
 const weekSocial=recent(g.social).length;
 const weekWorkouts=recent(state.fitness.workouts).length;
 const weekTasks=recent(state.tasks.filter(x=>x.done&&x.completedAt).map(x=>({date:x.completedAt}))).length;
 const weekHabits=state.habits.reduce((n,h)=>n+recent(h.checks.map(date=>({date}))).length,0);
 $('growthWeekly').textContent='近 7 天：训练 '+weekWorkouts+' 次 · 完成任务 '+weekTasks+' 项 · 习惯打卡 '+weekHabits+' 次 · 学习 '+weekLearn+' 分钟 · 社交 '+weekSocial+' 次';
 const recentStart=new Date(new Date(today()+'T12:00:00').getTime()-29*86400000);
 const inRecent30=rows=>rows.filter(x=>{const d=new Date(x.date+'T12:00:00');return d>=recentStart&&d<=now});
 const dimensionRows=[
  ['身体','训练 '+recent(state.fitness.workouts).length+' 次 · 身体测量 '+recent(g.body).length+' 次'],
  ['智力','学习 '+weekLearn+' 分钟'],
  ['纪律','任务完成 '+weekTasks+' 项 · 习惯打卡 '+weekHabits+' 次'],
  ['社交','有效社交行动 '+weekSocial+' 次'],
  ['财富','近 30 天记账 '+inRecent30(state.finance.transactions).length+' 笔 · 资产快照 '+inRecent30(g.wealth).length+' 次']
 ];
 const dimensions=$('growthDimensions');dimensions.innerHTML='';
 dimensionRows.forEach(([name,detail])=>{const row=document.createElement('div');row.className='growth-dimension-row';const strong=document.createElement('strong');strong.textContent=name;const span=document.createElement('span');span.textContent=detail;row.append(strong,span);dimensions.append(row)});
 const dayMs=86400000,dayStart=new Date(today()+'T12:00:00');
 const daysAgo=n=>new Date(dayStart.getTime()-n*dayMs);
 const inRange=(rows,from,to)=>rows.filter(x=>{const d=new Date(x.date+'T12:00:00');return d>=from&&d<to});
 const tasksDone=state.tasks.filter(x=>x.done&&x.completedAt).map(x=>({date:x.completedAt}));
 const habitChecks=state.habits.flatMap(h=>h.checks.map(date=>({date})));
 const prevStart=daysAgo(60),currentStart=daysAgo(30),tomorrow=daysAgo(-1);
 const recent30=rows=>inRange(rows,currentStart,tomorrow),previous30=rows=>inRange(rows,prevStart,currentStart);
 const metrics=[
  {key:'body',name:'身体',current:recent30(state.fitness.workouts).length,previous:previous30(state.fitness.workouts).length,extra:recent30(g.body).length,previousExtra:previous30(g.body).length,unit:'次训练',target:8,extraTarget:2,threshold:2,extraUnit:'次身体测量',reason:'每周安排 2 次训练，并每两周记录一次体重或腰围'},
  {key:'mind',name:'智力',current:recent30(g.learning).reduce((n,x)=>n+x.minutes,0),previous:previous30(g.learning).reduce((n,x)=>n+x.minutes,0),extra:recent30(g.learning).length,evidence:recent30(g.learning).length,previousEvidence:previous30(g.learning).length,unit:'分钟学习',target:600,extraTarget:8,threshold:3,extraUnit:'次学习记录',reason:'安排 3 次 20 分钟专注学习，并记录具体主题'},
  {key:'discipline',name:'纪律',current:recent30(tasksDone).length,previous:previous30(tasksDone).length,extra:recent30(habitChecks).length,previousExtra:previous30(habitChecks).length,unit:'项任务',target:20,extraTarget:20,threshold:5,extraUnit:'次习惯打卡',reason:'先完成今天最重要的一项任务，再完成一个固定习惯'},
  {key:'social',name:'社交',current:recent30(g.social).length,previous:previous30(g.social).length,extra:0,unit:'次社交行动',target:8,extraTarget:0,threshold:2,extraUnit:'',reason:'主动联系一位朋友，或安排一次有质量的深入交流'},
  {key:'wealth',name:'财富',current:recent30(state.finance.transactions).length,previous:previous30(state.finance.transactions).length,extra:recent30(g.wealth).length,unit:'笔收支记录',target:20,extraTarget:1,threshold:2,extraUnit:'次资产快照',reason:'整理本月收支，并更新一次资产与负债快照'}
 ];
 const engineRoot=$('growthEngine');engineRoot.innerHTML='';
 const assessed=metrics.map(m=>{const evidence=m.evidence??m.current+m.extra,previousEvidence=m.previousEvidence??(m.previous+(m.previousExtra||0)),sufficient=evidence>=m.threshold,score=Math.min(100,Math.round(m.current/Math.max(1,m.target)*(m.extraTarget?70:100)+(m.extraTarget?m.extra/m.extraTarget*30:0))),stalled=previousEvidence>=m.threshold&&evidence===0,declining=previousEvidence>=m.threshold&&evidence<previousEvidence*0.5,status=!sufficient?'待积累':stalled?'停滞':declining?'有所回落':score>=75?'稳定推进':score>=40?'持续行动':'需要加强';return {...m,sufficient,score:sufficient?score:null,stalled,declining,status,detail:m.current+' '+m.unit+(m.extraTarget?' · '+m.extra+' '+m.extraUnit:'')}});
 assessed.forEach(m=>{const row=document.createElement('article');row.className='growth-engine-row';const top=document.createElement('div');top.className='growth-engine-head';const name=document.createElement('strong');name.textContent=m.name;const score=document.createElement('b');score.textContent=m.score===null?'待积累':m.score+'/100';top.append(name,score);const meta=document.createElement('div');meta.className='growth-engine-meta';const status=document.createElement('span');status.textContent=m.status;const detail=document.createElement('span');detail.textContent=m.detail;meta.append(status,detail);const track=document.createElement('div');track.className='growth-engine-track';const bar=document.createElement('i');bar.style.width=(m.score===null?0:m.score)+'%';track.append(bar);row.append(top,meta,track);engineRoot.append(row)});
 const focus=assessed.filter(m=>m.sufficient).sort((a,b)=>(a.stalled?0:a.declining?1:2)-(b.stalled?0:b.declining?1:2)||a.score-b.score)[0]||assessed.find(m=>!m.sufficient);
 if(focus){growthSuggestedTask={category:focus.key,title:({body:'完成一次训练，并记录体重或腰围',mind:'专注学习 20 分钟，并记录一个收获',discipline:'完成今天最重要的一项任务',social:'主动联系一位朋友，进行一次有质量的交流',wealth:'整理今天的收支，并检查预算'})[focus.key]};$('growthNextTitle').textContent=focus.name+'：'+focus.reason;$('growthNextReason').textContent=focus.sufficient?(focus.stalled?'过去 30 天有过行动，但最近 30 天没有记录。先恢复一个最小行动。':focus.declining?'近期行动比上一周期明显减少，先降低目标难度，恢复节奏。':'当前最值得补强的维度。建议先完成一个小行动。'):'该维度记录尚不足，先完成一条简单记录；在证据够之前不评分。'}
 const list=$('growthHistory');list.innerHTML='';
 const rows=[
  ...g.body.map(x=>({...x,type:'身体',detail:x.weight+' kg'+(x.waist?' · 腰围 '+x.waist+' cm':'' )})),
  ...g.learning.map(x=>({...x,type:'学习',detail:x.minutes+' 分钟 · '+x.topic})),
  ...g.social.map(x=>({...x,type:'社交',detail:x.kind+(x.note?' · '+x.note:'')})),
  ...g.wealth.map(x=>({...x,type:'财富',detail:'净资产 '+money(x.assets-x.liabilities)}))
 ].sort((x,y)=>y.date.localeCompare(x.date)||y.id.localeCompare(x.id)).slice(0,30);
 if(!rows.length){list.innerHTML='<div class="empty-state">还没有成长记录。先从一条最简单的数据开始。</div>';return}
 rows.forEach(x=>{const row=document.createElement('article');row.className='record-item';const head=document.createElement('div');head.className='record-head';const title=document.createElement('strong');title.textContent=x.type+' · '+x.date;head.append(title);const detail=document.createElement('p');detail.textContent=x.detail;row.append(head,detail);list.append(row)});
}
function updateGoalProgress(goalId){
 const goal=state.goals.find(g=>g.id===goalId);if(!goal||!goal.trackingMode)return;
 const completed=state.tasks.filter(t=>t.goalId===goalId&&t.done).length;
 const next=Math.min(100,Math.round(completed/goal.targetActions*100));
 goal.progress=next;goal.completedAt=next===100?today():'';
}
function renderGoals(){
 const list=$('goalList'),review=$('goalReview');list.innerHTML='';review.innerHTML='';
 const taskGoal=$('taskGoal'),selectedGoal=taskGoal.value;taskGoal.innerHTML='<option value="">不关联目标</option>';
 state.goals.filter(g=>g.progress<100).forEach(g=>{const option=document.createElement('option');option.value=g.id;option.textContent=g.title;taskGoal.append(option)});
 if(state.goals.some(g=>g.id===selectedGoal&&g.progress<100))taskGoal.value=selectedGoal;
 const active=state.goals.filter(g=>g.progress<100).sort((a,b)=>a.targetDate.localeCompare(b.targetDate));
 const completed=state.goals.filter(g=>g.progress>=100).sort((a,b)=>b.completedAt?.localeCompare(a.completedAt||'')||b.targetDate.localeCompare(a.targetDate));
 $('goalCount').textContent=active.length+' 个进行中 · '+completed.length+' 个已完成';
 if(!state.goals.length)list.innerHTML='<div class="empty-state">还没有目标。先建立一个最重要、能在本周期推进的目标。</div>';
 const names={body:'身体',mind:'智力',discipline:'纪律',social:'社交',wealth:'财富'},periods={year:'年度',quarter:'季度',week:'每周'};
 const todayDate=new Date(today()+'T12:00:00');
 const suggestions=[];
 active.forEach(g=>{
  const end=new Date(g.targetDate+'T12:00:00'),days=Math.ceil((end-todayDate)/86400000);
  let advice=days<0?'目标已逾期：缩小范围或更新截止日期。':days<=7&&g.progress<70?'临近截止但进度偏低：把剩余目标拆成 1–3 个小行动。':days>21&&g.progress===0?'尚未启动：今天先安排一个 15 分钟起步行动。':'节奏正常：保持当前计划，每周检查一次。';
  if(g.progress<100)suggestions.push({title:g.title,advice,urgent:days<0||(days<=7&&g.progress<70)});
  const card=document.createElement('article');card.className='goal-card';
  const head=document.createElement('div');head.className='goal-card-head';
  const title=document.createElement('strong');title.textContent=g.title;
  const tag=document.createElement('span');tag.className='goal-tag';tag.textContent=periods[g.period]+' · '+names[g.dimension];
  head.append(title,tag);
  const meta=document.createElement('div');meta.className='goal-meta';meta.textContent='截止 '+g.targetDate+' · '+(days<0?'已逾期 '+Math.abs(days)+' 天':days===0?'今天截止':'剩余 '+days+' 天');
  const track=document.createElement('div');track.className='goal-progress-track';const fill=document.createElement('i');fill.style.width=g.progress+'%';track.append(fill);
  const percent=document.createElement('div');percent.className='goal-progress-label';percent.textContent='进度 '+g.progress+'%';
  const actions=document.createElement('div');actions.className='goal-actions';
  [['add','+10%'],['complete','完成'],['delete','删除']].forEach(([action,label])=>{const btn=document.createElement('button');btn.type='button';btn.className=action==='complete'?'primary-button':'outline-button';btn.dataset.goalAction=action;btn.dataset.goalId=g.id;btn.textContent=label;actions.append(btn)});
  card.append(head,meta,track,percent,actions);list.append(card);
 });
 completed.forEach(g=>{const row=document.createElement('div');row.className='goal-completed-row';row.textContent='✓ '+g.title+' · '+(g.completedAt||g.targetDate);list.append(row)});
 if(!suggestions.length)review.innerHTML='<div class="empty-state">目前没有需要调整的目标。先设定一个清晰目标。</div>';
 else suggestions.slice(0,3).forEach(s=>{const row=document.createElement('article');row.className='goal-review-item'+(s.urgent?' urgent':'');const title=document.createElement('strong');title.textContent=s.title;const advice=document.createElement('p');advice.textContent=s.advice;row.append(title,advice);review.append(row)});
}
function renderProfile(){
 const form=$('profileForm');if(!form)return;
 PROFILE_FIELDS.forEach(key=>{const field=$('profile'+key[0].toUpperCase()+key.slice(1));if(field&&document.activeElement!==field)field.value=state.profile[key]||''});
 const list=$('profileHistory');list.innerHTML='';$('profileHistoryCount').textContent=state.profileHistory.length+' 个版本';
 if(!state.profileHistory.length){list.innerHTML='<div class="empty-state">还没有历史版本。首次修改档案后，系统会自动保存旧版本。</div>';return}
 [...state.profileHistory].reverse().forEach((entry,index)=>{
  const row=document.createElement('article');row.className='record-item profile-history-item';
  const copy=document.createElement('div');copy.className='record-copy';
  const title=document.createElement('strong');title.textContent='历史版本 · '+new Date(entry.savedAt).toLocaleString();
  const count=document.createElement('p');count.textContent='已填写 '+PROFILE_FIELDS.filter(k=>entry.profile[k]).length+' 项资料';
  copy.append(title,count);
  const restore=document.createElement('button');restore.type='button';restore.className='outline-button';restore.textContent='恢复此版本';restore.dataset.profileRestore=String(state.profileHistory.length-1-index);
  row.append(copy,restore);list.append(row);
 });
}
function saveProfile(){
 const next={};PROFILE_FIELDS.forEach(key=>{const field=$('profile'+key[0].toUpperCase()+key.slice(1));next[key]=field?field.value.trim():''});
 if(next.birthDate&&!/^\d{4}-\d{2}-\d{2}$/.test(next.birthDate)){toast('请检查出生日期');return false}
 for(const key of ['height','weight'])if(next[key]&&( !Number.isFinite(Number(next[key]))||Number(next[key])<=0||Number(next[key])>300)){toast(key==='height'?'身高请输入 0–300 cm':'体重请输入有效 kg 数值');return false}
 if(JSON.stringify(next)!==JSON.stringify(state.profile)){
  if(PROFILE_FIELDS.some(k=>state.profile[k]))state.profileHistory.push({savedAt:new Date().toISOString(),profile:{...state.profile}});
  state.profileHistory=state.profileHistory.slice(-10);state.profile=next;persist();renderProfile();renderHero();$('profileSaveHint').textContent='已保存 · '+new Date().toLocaleString();toast('个人档案已保存并同步');
 }else toast('档案没有变化');
 return true;
}
$('profileForm').addEventListener('submit',e=>{e.preventDefault();saveProfile()});
$('profileHistory').addEventListener('click',e=>{
 const button=e.target.closest('[data-profile-restore]');if(!button)return;
 const entry=state.profileHistory[Number(button.dataset.profileRestore)];if(!entry)return;
 if(!confirm('恢复这个历史档案版本？当前档案会先保存为历史版本。'))return;
 if(PROFILE_FIELDS.some(k=>state.profile[k]))state.profileHistory.push({savedAt:new Date().toISOString(),profile:{...state.profile}});
 state.profileHistory=state.profileHistory.slice(-50);state.profile={...entry.profile};persist();renderProfile();renderHero();toast('历史档案已恢复');
});
function renderAll(){renderProfile();renderHero();renderGoals();renderTasks();renderHabits();renderJournal();renderAchievements();renderFitness();renderFinance();renderOverview();renderStats();renderGrowth();renderWeeklyReview()}
function showPage(page){if(!document.querySelector('[data-page="'+page+'"]'))return;activePage=page;document.querySelectorAll('.page-view').forEach(p=>p.classList.toggle('active',p.dataset.page===page));document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));window.scrollTo(0,0)}
document.addEventListener('click',e=>{const nav=e.target.closest('[data-nav]');if(nav){e.preventDefault();showPage(nav.dataset.nav)}});
$('bodyGrowthForm').addEventListener('submit',e=>{e.preventDefault();const weight=Number($('bodyWeight').value),waist=$('bodyWaist').value===''?0:Number($('bodyWaist').value);if(!Number.isFinite(weight)||weight<20||weight>500||!Number.isFinite(waist)||waist<0||waist>300){toast('请检查体重和腰围数值');return}state.growth.body.unshift({id:uid(),date:$('bodyDate').value||today(),weight,waist});persist();renderGrowth();renderWeeklyReview();$('bodyWeight').value='';$('bodyWaist').value='';toast('身体数据已记录')});
$('learningForm').addEventListener('submit',e=>{e.preventDefault();const minutes=Number($('learningMinutes').value),topic=$('learningTopic').value.trim();if(!Number.isInteger(minutes)||minutes<1||minutes>1440||!topic){toast('请填写有效学习时长和内容');return}state.growth.learning.unshift({id:uid(),date:$('learningDate').value||today(),minutes,topic:topic.slice(0,100)});persist();renderGrowth();renderWeeklyReview();$('learningMinutes').value='';$('learningTopic').value='';toast('学习记录已保存')});
$('socialForm').addEventListener('submit',e=>{e.preventDefault();const kind=$('socialKind').value,note=$('socialNote').value.trim();state.growth.social.unshift({id:uid(),date:$('socialDate').value||today(),kind,note:note.slice(0,160)});persist();renderGrowth();renderWeeklyReview();$('socialNote').value='';toast('社交记录已保存')});
$('wealthForm').addEventListener('submit',e=>{e.preventDefault();const assets=Number($('wealthAssets').value),liabilities=Number($('wealthLiabilities').value);if(!Number.isFinite(assets)||!Number.isFinite(liabilities)||assets<0||liabilities<0||assets>1e12||liabilities>1e12){toast('请填写有效资产和负债');return}state.growth.wealth.unshift({id:uid(),date:$('wealthDate').value||today(),assets,liabilities});persist();renderGrowth();renderWeeklyReview();toast('资产负债快照已保存')});
$('growthAddNextTask').addEventListener('click',()=>{if(!growthSuggestedTask)return;const exists=state.tasks.some(t=>!t.done&&t.title===growthSuggestedTask.title&&t.createdAt===today());if(exists){toast('这项行动已在今日任务中');return}state.tasks.unshift({id:uid(),title:growthSuggestedTask.title,category:growthSuggestedTask.category,done:false,createdAt:today()});persist();renderAll();showPage('quests');toast('已加入今日任务')});
$('goalForm').addEventListener('submit',e=>{e.preventDefault();const title=$('goalTitle').value.trim(),dimension=$('goalDimension').value,period=$('goalPeriod').value,targetDate=$('goalDeadline').value,targetActions=Number($('goalTargetActions').value);if(!title||title.length>100||!targetDate||!Number.isInteger(targetActions)||targetActions<1||targetActions>1000){toast('请检查目标内容、截止日期和行动数');return}if(state.goals.filter(g=>g.progress<100).length>=8){toast('同时最多管理 8 个进行中目标，先完成或删除一个');return}state.goals.unshift({id:uid(),title,dimension,period,targetDate,targetActions,trackingMode:false,progress:0,createdAt:today(),completedAt:''});persist();renderGoals();$('goalTitle').value='';toast('目标已建立')});
$('goalList').addEventListener('click',e=>{const btn=e.target.closest('[data-goal-action]');if(!btn)return;const goal=state.goals.find(g=>g.id===btn.dataset.goalId);if(!goal)return;const action=btn.dataset.goalAction;if(action==='delete'){state.tasks.forEach(t=>{if(t.goalId===goal.id)t.goalId=''});state.goals=state.goals.filter(g=>g.id!==goal.id);toast('目标已删除')}else if(action==='add'){goal.progress=Math.min(100,goal.progress+10);if(goal.progress===100)goal.completedAt=today();toast(goal.progress===100?'目标已完成':'进度已更新')}else if(action==='complete'){goal.progress=100;goal.completedAt=today();toast('目标已完成')}persist();renderGoals()});
$('focusForm').addEventListener('submit',e=>{e.preventDefault();const title=$('focusInput').value.trim();if(!title){toast('先写下今天最重要的一件事');return}state.dailyFocus={date:today(),title:title.slice(0,100),done:false};persist();renderDailyFocus();toast('今日重点已保存')});
$('focusDoneBtn').addEventListener('click',()=>{if(!state.dailyFocus||state.dailyFocus.date!==today()||!state.dailyFocus.title)return;state.dailyFocus.done=true;persist();renderDailyFocus();toast('完成今日重点，做得好')});
$('taskGoal').addEventListener('change',()=>{const goal=state.goals.find(g=>g.id===$('taskGoal').value);if(goal)$('taskCategory').value=goal.dimension});
$('taskForm').addEventListener('submit',e=>{e.preventDefault();const title=$('taskInput').value.trim();if(!title)return;const goalId=$('taskGoal').value,linkedGoal=state.goals.find(g=>g.id===goalId&&g.progress<100),category=linkedGoal?linkedGoal.dimension:$('taskCategory').value;if(linkedGoal)linkedGoal.trackingMode=true;state.tasks.unshift({id:uid(),title,category,goalId:linkedGoal?linkedGoal.id:'',done:false,createdAt:today()});$('taskInput').value='';persist();renderAll();toast('任务已添加')});
$('habitForm').addEventListener('submit',e=>{e.preventDefault();const name=$('habitInput').value.trim();if(!name)return;if(state.habits.some(h=>h.name.toLowerCase()===name.toLowerCase())){toast('这个习惯已经存在');return}state.habits.push({id:uid(),name,checks:[]});$('habitInput').value='';persist();renderAll();toast('习惯已添加')});
$('moodButtons').addEventListener('click',e=>{const b=e.target.closest('button[data-mood]');if(!b)return;state.mood[today()]=b.dataset.mood;persist();renderJournal();renderOverview()});
$('journalInput').addEventListener('input',()=>{const value=$('journalInput').value;state.journal[today()]=value;persist();$('journalHint').textContent='当前记录 '+value.length+' / 1200 字 · 自动保存中'});
$('journalInput').addEventListener('input',()=>{$('journalHint').textContent='未保存 · '+today()+' · '+$('journalInput').value.length+' / 1200 字'});\n$('saveJournalBtn').addEventListener('click',()=>{state.journal[today()]=$('journalInput').value.trim();persist();renderJournal();renderOverview();toast('已保存 · '+today())});
$('quickForm').addEventListener('submit',e=>{e.preventDefault();const text=$('quickInput').value.trim();if(!text)return;state.quickNotes.unshift({id:uid(),date:today(),text,createdAt:new Date().toISOString()});$('quickInput').value='';persist();renderJournal();toast('快速记录已保存')});
document.querySelectorAll('[data-phase]').forEach(b=>b.addEventListener('click',()=>{phase=Number(b.dataset.phase);renderProgram();renderExerciseInputs(true)}));
document.querySelectorAll('[data-workout]').forEach(b=>b.addEventListener('click',()=>{workoutDay=b.dataset.workout;$('workoutType').value=workoutDay;renderProgram();renderExerciseInputs()}));
$('workoutType').addEventListener('change',()=>{workoutDay=$('workoutType').value==='B'?'B':$('workoutType').value==='自由训练'?'自由训练':'A';renderProgram();renderExerciseInputs()});
$('addExerciseBtn').addEventListener('click',()=>{if($('exerciseInputs').children.length>=20){toast('单次最多记录 20 个动作');return}addExerciseRow('',3,8)});
$('workoutForm').addEventListener('submit',e=>{e.preventDefault();const date=$('workoutDate').value,duration=Number($('workoutDuration').value);if(!date||!Number.isInteger(duration)||duration<1||duration>300){toast('请检查训练日期和时长');return}const exercises=[...$('exerciseInputs').querySelectorAll('.exercise-input-row')].map(row=>({name:row.querySelector('.exercise-name').value.trim(),sets:Number(row.querySelector('.exercise-sets').value),reps:Number(row.querySelector('.exercise-reps').value)}));if(!exercises.length||exercises.some(x=>!x.name||x.name.length>50||!Number.isInteger(x.sets)||x.sets<1||x.sets>20||!Number.isInteger(x.reps)||x.reps<1||x.reps>200)){toast('请填写有效动作名称、组数和次数');return}state.fitness.workouts.unshift({id:uid(),type:$('workoutType').value,date,duration,notes:$('workoutNotes').value.trim(),exercises,createdAt:new Date().toISOString()});if(!state.fitness.startDate)state.fitness.startDate=date;awardXP(25,'body');$('workoutDuration').value='';$('workoutNotes').value='';persist();renderExerciseInputs(true);renderAll();toast('训练已保存 +25 XP')});
$('transactionForm').addEventListener('submit',e=>{e.preventDefault();const amount=Math.round(Number($('txAmount').value)*100)/100,date=$('txDate').value;if(!Number.isFinite(amount)||amount<=0||amount>999999999||!date){toast('请填写有效金额和日期');return}const type=document.querySelector('input[name="txType"]:checked').value;state.finance.transactions.unshift({id:uid(),type,amount,category:$('txCategory').value,date,note:$('txNote').value.trim(),createdAt:new Date().toISOString()});$('txAmount').value='';$('txNote').value='';persist();renderAll();toast('账单已保存')});
$('budgetForm').addEventListener('submit',e=>{e.preventDefault();const raw=$('budgetAmount').value;if(raw===''){delete state.finance.budgets[monthNow()]}else{const n=Number(raw);if(!Number.isFinite(n)||n<0||n>999999999){toast('请输入有效预算');return}state.finance.budgets[monthNow()]=Math.round(n*100)/100}persist();renderFinance();toast('本月预算已保存')});
$('txMonthFilter').addEventListener('change',renderFinance);$('txTypeFilter').addEventListener('change',renderFinance);
$('backupBtn').addEventListener('click',()=>showPage('data'));
$('exportBtn').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='life-evolution-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('完整数据备份已导出')});
const RECOVERY_PREFIX='life-evolution-recovery-v1-',OWNER_KEY='life-evolution-account-owner-v1';
function recoveryEntries(){
 const owner=localStorage.getItem(OWNER_KEY);if(!owner)return [];
 const prefix=RECOVERY_PREFIX+owner+'-',rows=[];
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i);if(!key||!key.startsWith(prefix))continue;
  try{rows.push({key,snapshot:JSON.parse(localStorage.getItem(key))})}
  catch(e){rows.push({key,raw:localStorage.getItem(key)})}
 }
 return rows.sort((a,b)=>String(b.snapshot?.savedAt||'').localeCompare(String(a.snapshot?.savedAt||'')));
}
function recoverySummary(data){
 const journalCount=validRecord(data.journal)?Object.keys(data.journal).filter(k=>typeof data.journal[k]==='string'&&data.journal[k].trim()).length:0;
 return '档案 '+(PROFILE_FIELDS.some(k=>data.profile?.[k])?'已填写':'空')+' · LV.'+levelInfo(data.xp||0).level+' · 任务 '+(data.tasks?.length||0)+' · 训练 '+(data.fitness?.workouts?.length||0)+' · 账单 '+(data.finance?.transactions?.length||0)+' · 日记 '+journalCount+' 天';
}
function renderRecoveryCenter(){
 const hint=$('recoveryBackupHint'),center=$('recoveryCenter');if(!center)return;
 const rows=recoveryEntries();if(hint)hint.textContent=rows.length?'本账号在这台设备上有 '+rows.length+' 份自动恢复副本。恢复前会先保存当前版本。':'本账号目前没有自动恢复副本。日常保存后会自动创建每日副本。';
 center.innerHTML='';
 if(!rows.length){center.innerHTML='<div class="recovery-empty">暂无副本。新增或修改记录后，系统会自动创建每日恢复点。</div>';return}
 rows.forEach(row=>{
  const snapshot=row.snapshot||{},data=snapshot.data;
  const item=document.createElement('article');item.className='recovery-item';
  const head=document.createElement('div');head.className='recovery-item-head';
  const date=document.createElement('strong');date.textContent=snapshot.savedAt?new Date(snapshot.savedAt).toLocaleString():'日期未知';
  const reason=document.createElement('span');reason.textContent=snapshot.reason||'自动恢复副本';
  head.append(date,reason);
  const meta=document.createElement('p');meta.className='recovery-item-meta';
  let valid=false;
  try{sanitize(data);valid=true;meta.textContent=recoverySummary(data)}catch(e){meta.textContent=row.raw?'副本内容无法读取，不能直接恢复':'副本数据格式不兼容，不能直接恢复'}
  const action=document.createElement('button');action.type='button';action.className='outline-button recovery-restore';action.textContent='恢复此版本';action.disabled=!valid;
  if(valid)action.addEventListener('click',()=>restoreRecovery(row.key));
  item.append(head,meta,action);center.append(item);
 });
}
function renderRecoveryHint(){renderRecoveryCenter()}
function restoreRecovery(key){
 const row=recoveryEntries().find(item=>item.key===key);if(!row||!row.snapshot||!row.snapshot.data){toast('找不到可恢复的副本');return}
 let restored;try{restored=sanitize(row.snapshot.data)}catch(e){toast('这个副本的数据格式无效，无法恢复');return}
 const savedAt=row.snapshot.savedAt?new Date(row.snapshot.savedAt).toLocaleString():'日期未知';
 if(!confirm('确定恢复到 '+savedAt+' 的数据吗？当前数据会先自动保存为一份恢复副本，不会直接丢弃。'))return;
 const owner=localStorage.getItem(OWNER_KEY);if(!owner){toast('无法确认当前账号，已取消恢复');return}
 const currentKey=RECOVERY_PREFIX+owner+'-'+Date.now()+'-before-restore';
 const currentSnapshot={version:1,savedAt:new Date().toISOString(),reason:'恢复其他版本前自动保存当前数据',owner,data:state};
 try{localStorage.setItem(currentKey,JSON.stringify(currentSnapshot))}catch(e){toast('无法保存当前版本，已取消恢复；请先释放设备存储空间');return}
 try{localStorage.setItem(KEY,JSON.stringify(restored))}catch(e){toast('恢复失败：设备存储空间不足，当前数据未被覆盖');return}
 state=restored;
 let cloudQueued=true;
 try{if(window.LifeSync)window.LifeSync.schedule(state)}catch(e){cloudQueued=false}
 renderAll();showPage('data');renderRecoveryCenter();
 toast(cloudQueued?'本机数据恢复成功，正在同步云端':'本机数据已恢复，云端同步稍后重试');
}
$('exportRecoveryBtn').addEventListener('click',()=>{
 const rows=recoveryEntries();if(!rows.length){toast('目前没有自动恢复副本');renderRecoveryCenter();return}
 const blob=new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),recoveryCopies:rows},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='life-evolution-recovery-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已导出 '+rows.length+' 份自动恢复副本')
});
renderRecoveryCenter();
$('importInput').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const parsed=sanitize(JSON.parse(await file.text()));if(!confirm('导入会覆盖当前账号全部数据，确定继续吗？'))return;state=parsed;persist();renderAll();showPage('data');toast('数据恢复成功')}catch(err){toast('导入失败：文件格式无效')}finally{e.target.value=''}});
$('resetBtn').addEventListener('click',()=>{if(!confirm('确定清空本账号全部数据吗？此操作不可撤销，建议先导出备份。'))return;state=emptyState();persist();renderAll();showPage('data');toast('本账号数据已重置')});
$('txDate').value=today();$('workoutDate').value=today();['bodyDate','learningDate','socialDate','wealthDate'].forEach(id=>$(id).value=today());renderAll();
})();