import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(x=>x[1]));
for(const id of ['home','training','review','settings','dailyOverview','proteinVal','waterVal','waterViz','saveSleep','sleepDate','sleepViz','saveBody','weeklyPlanCard','weeklyPlanContent','saveWorkout','exportData','importData','saveFoodLog','foodLogList','profileBtn','timerStart','history','trend','trend2','homeTrainingTrend']) {
  assert.ok(ids.has(id),'missing UI element: '+id);
}
const selectors=[...new Set([...app.matchAll(/\$\('([^']+)'\)/g)].map(x=>x[1]))];
for(const id of selectors) assert.ok(ids.has(id),'app.js references missing element: '+id);
assert.ok(app.includes("document.addEventListener('click',e=>{let b="),'delegated click handler must use a declared variable');
assert.ok(app.includes('data-delete-food'),'manual food records must support deletion');
assert.ok(app.includes('训练打卡已保存'),'workout save must persist training check-ins');
assert.ok(app.includes('data-set') && app.includes('TRAINING_PLAN'),'training plan and set inputs must be present');
assert.ok(!html.includes('testToggle') && !html.includes('saveTest'),'baseline test UI must stay removed');
assert.ok(app.includes('腰围须为40–150cm'),'body measurement must validate waist range');
assert.ok(app.includes('日期记录无效'),'backup import must validate day records');
assert.ok(!app.includes("toLocaleDateString('en-CA')"),'date keys must not depend on browser locale formatting');
assert.ok(app.includes('renderWaterChart') && app.includes('sleepRecordDate'),'daily visualizations must render');
assert.ok(!html.includes('data-protein=') && !html.includes('activityDone') && !html.includes('mealPlan'),'removed legacy interactions must stay removed');
console.log('Zhu application interaction-contract smoke checks passed.');
