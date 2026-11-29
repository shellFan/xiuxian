'use strict';
const fs = require('fs');
const https = require('https');

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function main() {
  // Fetch the eefa34d.js which contains downloadDashboard
  const js = await fetch('https://www.cocos.com/_nuxt/eefa34d.js');
  fs.writeFileSync('f:/github/xiuxian/ai/work/eefa34d.js', js);
  console.log('Saved eefa34d.js, size:', js.length);

  // Find downloadDashboard function and its context
  const idx = js.indexOf('downloadDashboard');
  if (idx >= 0) {
    console.log('\n=== downloadDashboard context ===');
    console.log(js.substring(Math.max(0, idx - 500), idx + 1000));
  }

  // Find any URL construction or API calls
  const apiCalls = js.match(/(?:axios|fetch|\$http|request)\s*[.(]\s*[^)]{0,200}/g) || [];
  console.log('\n=== API calls ===');
  apiCalls.forEach(m => console.log(m.substring(0, 200)));

  // Find URL patterns
  const urls = js.match(/["']https?:\/\/[^"']+["']/g) || [];
  console.log('\n=== URLs ===');
  [...new Set(urls)].forEach(u => console.log(u));

  // Also check 5692304.js for the main page logic
  const js2 = await fetch('https://www.cocos.com/_nuxt/5692304.js');
  fs.writeFileSync('f:/github/xiuxian/ai/work/5692304.js', js2);
  console.log('\nSaved 5692304.js, size:', js2.length);

  // Find download-related functions
  const dlFns = js2.match(/download[A-Za-z]*\s*[=:]\s*[^;]{0,300}/g) || [];
  console.log('\n=== Download functions in 5692304.js ===');
  dlFns.slice(0, 10).forEach(m => console.log(m.substring(0, 300)));

  // Find API base URLs
  const apiBase = js2.match(/baseURL\s*[:=]\s*["'][^"']+["']/g) || [];
  console.log('\n=== API base URLs ===');
  apiBase.forEach(m => console.log(m));

  // Find the yapi mock endpoints context
  const yapiIdx = js2.indexOf('yapi.cocos.org');
  if (yapiIdx >= 0) {
    console.log('\n=== yapi context ===');
    console.log(js2.substring(Math.max(0, yapiIdx - 300), yapiIdx + 300));
  }
}

main().catch(console.error);