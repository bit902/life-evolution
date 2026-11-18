(() => {
  'use strict';
  const KEY = 'life-evolution-v1';
  const $ = (id) => document.getElementById(id);
  const today = () => new Date().toLocaleDateString('sv-SE');
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const initial = () => ({
    version: 1, xp: 0, tasks: [], habits: [
      {id:uid(),name:'喝足够的水',checks:[]},
      {id:uid(),name:'阅读或学习 20 分钟',checks:[]},
      {id:uid(),name:'完成一次运动',checks:[]}
    ], journal: {}, mood: {}, stats: {body:1,mind:1,discipline:1,social:1,wealth:1}, unlocked: []
  });
  let state = load();
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return initial();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.habits) || !Number.isFinite(parsed.xp) || parsed.xp < 0) return initial();
      const base = initial();
      const categories = ['body','mind','discipline','social','wealth'];
      const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
      const tasks = parsed.tasks.filter(t => t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.done === 'boolean' && categories.includes(t.category) && typeof t.createdAt === 'string');
      const habits = parsed.habits.filter(h => h && typeof h.id === 'string' && typeof h.name === 'string' && Array.isArray(h.checks) && h.checks.every(d => typeof d === 'string'));
      const stats = {...base.stats};
      if (isRecord(parsed.stats)) categories.forEach(key => { if (Number.isFinite(parsed.stats[key])) stats[key] = Math.min(99, Math.max(1, parsed.stats[key])); });
      return {...base, ...parsed, xp: Math.floor(parsed.xp), tasks, habits, journal: isRecord(parsed.journal) ? parsed.journal : {}, mood: isRecord(parsed.mood) ? parsed.mood : {}, stats, unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked.filter(id => typeof id === 'string') : []};
    } catch (e) { console.warn('读取本地数据失败',e); return initial(); }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); $('saveState').textContent='● 本地已保存'; if (window.LifeSync) window.LifeSync.schedule(state); }
    catch(e) { $('saveState').textContent='● 保存失败'; toast('保存失败：设备存储空间可能不足'); console.error(e); }
  }
  function toast(message) {
    const el=$('toast'); el.textContent=message; el.classList.add('show');
    clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2200);
  }
  function levelInfo(xp) {
    let level=1, remaining=Math.max(0,xp), need=100;
    while (remaining>=need && level<999) { remaining-=need; level++; need=100+(level-1)*25; }
    return {level,inside:remaining,need};
  }
  function awardXP(amount, category) {
    const before=levelInfo(state.xp).level;
    state.xp=Math.max(0,state.xp+amount);
    if (category && state.stats[category] !== undefined) state.stats[category]=Math.min(99,(state.stats[category]||1)+1);
    const after=levelInfo(state.xp).level;
    if(after>before) toast('升级成功！你现在是 LV.'+after);
  }
  function renderHero() {
    const {level,inside,need}=levelInfo(state.xp);
    $('levelValue').textContent=level; $('xpText').textContent=inside+' / '+need;
    $('xpFill').style.width=(inside/need*100)+'%';
    $('nextLevelText').textContent='再获得 '+(need-inside)+' XP 即可升级';
    const ranks=['见习者','探索者','行动者','进阶者','精英冒险者','传奇进化者'];
    $('rankLabel').textContent=(ranks[Math.min(ranks.length-1,Math.floor((level-1)/5))])+' · LV.'+level;
    $('todayLabel').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short'});
    Object.entries(state.stats).forEach(([key,value])=>{
      const node=$('stat-'+key); if(node){node.textContent=value;node.parentElement.querySelector('i').style.width=Math.min(100,value*5)+'%';}
    });
  }
  function renderTasks() {
    const list=$('taskList'); list.innerHTML='';
    const todaysTasks=state.tasks.filter(t=>t.createdAt===today());
    const done=todaysTasks.filter(t=>t.done).length;
    $('taskCount').textContent=done+' / '+todaysTasks.length+' 完成';
    if(!todaysTasks.length){list.innerHTML='<div class="empty-state">今天还没有任务。添加一项行动，开始积累经验。</div>';return;}
    todaysTasks.forEach(task=>{
      const item=document.createElement('div'); item.className='task-item'+(task.done?' done':'');
      const check=document.createElement('button');check.className='task-check';check.type='button';check.textContent=task.done?'✓':'';check.setAttribute('aria-label',task.done?'标记未完成':'完成任务');
      check.addEventListener('click',()=>{task.done=!task.done;if(task.done){awardXP(20,task.category);toast('任务完成 +20 XP');}else{state.xp=Math.max(0,state.xp-20);if(state.stats[task.category]<99)state.stats[task.category]=Math.max(1,state.stats[task.category]-1);toast('已撤销任务，经验已扣回');}persist();render();});
      const copy=document.createElement('div');copy.className='task-copy';const title=document.createElement('strong');title.textContent=task.title;const meta=document.createElement('div');meta.className='task-meta';meta.textContent=({body:'体能',mind:'智力',discipline:'纪律',social:'社交',wealth:'财富'})[task.category]+' · 今日任务';copy.append(title,meta);
      const reward=document.createElement('span');reward.className='xp-reward';reward.textContent='+20 XP';
      const del=document.createElement('button');del.className='delete-button';del.type='button';del.textContent='×';del.setAttribute('aria-label','删除任务');del.addEventListener('click',()=>{if(task.done){state.xp=Math.max(0,state.xp-20);state.stats[task.category]=Math.max(1,state.stats[task.category]-1);}state.tasks=state.tasks.filter(t=>t.id!==task.id);persist();render();});
      item.append(check,copy,reward,del);list.append(item);
    });
  }
  function renderHabits() {
    const list=$('habitList');list.innerHTML='';
    if(!state.habits.length){list.innerHTML='<div class="empty-state">还没有习惯，添加一个小目标吧。</div>';return;}
    state.habits.forEach(habit=>{
      const done=habit.checks.includes(today());const item=document.createElement('div');item.className='habit-item'+(done?' done':'');
      const check=document.createElement('button');check.className='habit-check';check.type='button';check.textContent=done?'✓':'';check.setAttribute('aria-label',done?'取消今日打卡':'完成今日打卡');
      check.addEventListener('click',()=>{if(done){habit.checks=habit.checks.filter(d=>d!==today());state.xp=Math.max(0,state.xp-10);if(state.stats.discipline<99)state.stats.discipline=Math.max(1,state.stats.discipline-1);toast('已取消打卡');}else{habit.checks.push(today());awardXP(10,'discipline');toast('习惯打卡 +10 XP');}persist();render();});
      const copy=document.createElement('div');copy.className='habit-copy';const title=document.createElement('strong');title.textContent=habit.name;const meta=document.createElement('div');meta.className='task-meta';meta.textContent='累计打卡 '+habit.checks.length+' 天';copy.append(title,meta);
      const del=document.createElement('button');del.className='delete-button';del.type='button';del.textContent='×';del.setAttribute('aria-label','删除习惯');del.addEventListener('click',()=>{state.habits=state.habits.filter(h=>h.id!==habit.id);persist();render();});
      item.append(check,copy,del);list.append(item);
    });
  }
  const achievements=[
    {id:'first-task',icon:'⚔️',name:'初次出征',desc:'完成第一个任务',ok:()=>state.tasks.some(t=>t.done)},
    {id:'five-tasks',icon:'🏅',name:'行动派',desc:'累计完成 5 个任务',ok:()=>state.tasks.filter(t=>t.done).length>=5},
    {id:'habit-three',icon:'🌱',name:'习惯萌芽',desc:'累计完成 3 次习惯打卡',ok:()=>state.habits.reduce((n,h)=>n+h.checks.length,0)>=3},
    {id:'level-five',icon:'👑',name:'实力进阶',desc:'角色达到 5 级',ok:()=>levelInfo(state.xp).level>=5}
  ];
  function renderAchievements(){
    const grid=$('achievementGrid');grid.innerHTML='';let count=0;
    achievements.forEach(a=>{if(a.ok()&&!state.unlocked.includes(a.id)){state.unlocked.push(a.id);persist();}const unlocked=state.unlocked.includes(a.id);if(unlocked)count++;const card=document.createElement('div');card.className='achievement-card'+(unlocked?' unlocked':'');const icon=document.createElement('div');icon.className='achievement-icon';icon.textContent=unlocked?a.icon:'🔒';const text=document.createElement('div');const name=document.createElement('strong');name.textContent=a.name;const desc=document.createElement('small');desc.textContent=unlocked?'已解锁 · '+a.desc:a.desc;text.append(name,desc);card.append(icon,text);grid.append(card);});
    $('achievementCount').textContent=count+' / '+achievements.length+' 解锁';
  }
  function renderJournal(){
    $('journalInput').value=state.journal[today()]||'';
    const mood=state.mood[today()]||'';document.querySelectorAll('#moodButtons button').forEach(b=>b.classList.toggle('selected',b.dataset.mood===mood));
    $('journalHint').textContent='点击保存后，记录会保存在这台设备';
  }
  function render(){renderHero();renderTasks();renderHabits();renderAchievements();renderJournal();}
  $('taskForm').addEventListener('submit',e=>{e.preventDefault();const title=$('taskInput').value.trim();if(!title)return;state.tasks.unshift({id:uid(),title,category:$('taskCategory').value,done:false,createdAt:today()});$('taskInput').value='';persist();render();toast('任务已添加');});
  $('habitForm').addEventListener('submit',e=>{e.preventDefault();const name=$('habitInput').value.trim();if(!name)return;if(state.habits.some(h=>h.name.toLowerCase()===name.toLowerCase())){toast('这个习惯已经存在');return;}state.habits.push({id:uid(),name,checks:[]});$('habitInput').value='';persist();render();toast('习惯已添加');});
  $('moodButtons').addEventListener('click',e=>{const b=e.target.closest('button[data-mood]');if(!b)return;state.mood[today()]=b.dataset.mood;persist();renderJournal();});
  $('saveJournalBtn').addEventListener('click',()=>{state.journal[today()]=$('journalInput').value.trim();persist();toast('今日记录已保存');});
  $('backupBtn').addEventListener('click',()=>$('backupDialog').showModal());
  $('closeBackup').addEventListener('click',()=>$('backupDialog').close());
  $('exportBtn').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='life-evolution-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('备份文件已导出');});
  $('importInput').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const parsed=JSON.parse(await file.text());if(parsed.version!==1||!Array.isArray(parsed.tasks)||!Array.isArray(parsed.habits)||!Number.isFinite(parsed.xp)||parsed.xp<0||!parsed.tasks.every(t=>t&&typeof t.id==='string'&&typeof t.title==='string'&&typeof t.done==='boolean'&&typeof t.createdAt==='string'&&['body','mind','discipline','social','wealth'].includes(t.category))||!parsed.habits.every(h=>h&&typeof h.id==='string'&&typeof h.name==='string'&&Array.isArray(h.checks)&&h.checks.every(d=>typeof d==='string'))||!parsed.journal||typeof parsed.journal!=='object'||Array.isArray(parsed.journal)||!parsed.mood||typeof parsed.mood!=='object'||Array.isArray(parsed.mood)||!parsed.stats||typeof parsed.stats!=='object'||Array.isArray(parsed.stats)||(parsed.unlocked!==undefined&&!Array.isArray(parsed.unlocked))||!['body','mind','discipline','social','wealth'].every(k=>Number.isFinite(parsed.stats[k])&&parsed.stats[k]>=1&&parsed.stats[k]<=99))throw new Error('格式不匹配');if(!confirm('导入会覆盖当前设备上的人生进化数据，确定继续吗？'))return;state={...initial(),...parsed,stats:{...initial().stats,...parsed.stats}};persist();render();$('backupDialog').close();toast('数据恢复成功');}catch(err){toast('导入失败：文件格式无效');}finally{e.target.value='';}});
  $('resetBtn').addEventListener('click',()=>{if(!confirm('确定清空这台设备上的所有人生进化数据吗？此操作不可撤销，建议先导出备份。'))return;state=initial();persist();render();$('backupDialog').close();toast('本机数据已重置');});
  render();
})();