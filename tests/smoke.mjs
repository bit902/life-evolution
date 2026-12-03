import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync('index.html','utf8'),app=fs.readFileSync('app.js','utf8');
for(const id of ['home','training','review','settings','proteinVal','waterVal','saveSleep','saveBody','testToggle','saveTest','saveWorkout','exportData','importData'])assert.match(html,new RegExp('id="'+id+'"'));
assert.match(app,/zhu-body-recomposition-v1/);assert.match(app,/深蹲/);assert.match(app,/引体向上/);assert.match(app,/平板交替抬腿/);assert.match(app,/空腹吃甜食会肚子痛/);assert.match(app,/90–110g/);assert.match(app,/localStorage/);
console.log('Zhu body recomposition smoke checks passed.');