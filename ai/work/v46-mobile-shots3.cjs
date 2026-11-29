'use strict';
/* V46 验收：窗口缩放 → 等待重绘 → 抓图（两步分离，避免抓到未重绘的旧帧） */
const fs = require('fs');
const { execSync } = require('child_process');

const PS = 'powershell -NoProfile -ExecutionPolicy Bypass -File F:/github/xiuxian/ai/work/snap-window.ps1';
const shots = [
  { name: 'v46-mobile-360', w: 360, h: 780 },
  { name: 'v46-mobile-390', w: 390, h: 844 },
  { name: 'v46-mobile-430', w: 430, h: 932 },
];
const out = [];
for (const s of shots) {
  const png = 'F:/github/xiuxian/ai/work/' + s.name + '.png';
  let shotOk = false;
  try {
    // 第一步：移动窗口
    const moved = execSync(PS + ' -W ' + (s.w + 16) + ' -H ' + (s.h + 60), { timeout: 30000 }).toString().trim();
    // 第二步：等页面重绘完成后单独抓图
    execSync('powershell -NoProfile -Command "Start-Sleep -Milliseconds 2500"', { timeout: 10000 });
    const res = execSync(PS + ' -OutPng "' + png + '"', { timeout: 30000 }).toString().trim();
    shotOk = fs.existsSync(png) && fs.statSync(png).size > 10000;
    console.log(s.name + ':', moved, '|', res, 'shot=' + shotOk);
    out.push({ name: s.name, moved, capture: res, screenshot: shotOk });
  } catch (e) {
    console.log(s.name + ' ERROR:', String(e).slice(0, 160));
    out.push({ name: s.name, error: String(e).slice(0, 160) });
  }
}
fs.writeFileSync('F:/github/xiuxian/ai/work/v46-mobile-shots.json', JSON.stringify(out, null, 1));
process.exit(0);
