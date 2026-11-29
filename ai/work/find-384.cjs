'use strict';
const fs = require('fs');
const h = fs.readFileSync('f:/github/xiuxian/ai/work/cocos-dl-page.html', 'utf8');
const nuxtIdx = h.indexOf('__NUXT__=');
const scriptEnd = h.indexOf('</script>', nuxtIdx);
const nuxtCode = h.substring(nuxtIdx + 10, scriptEnd);

// Search for 3.8.4 related content
const idx384 = nuxtCode.indexOf('3.8.4');
if (idx384 >= 0) {
  console.log('=== 3.8.4 found at index', idx384, '===');
  // Print surrounding context
  console.log(nuxtCode.substring(Math.max(0, idx384 - 200), idx384 + 500));
}

// Search for all version entries with download URLs
const versionEntries = nuxtCode.match(/version:"3\.8\.\d"[^}]*}/g);
if (versionEntries) {
  console.log('\n=== 3.8.x version entries ===');
  versionEntries.forEach(v => console.log(v.substring(0, 300)));
}

// Check for win32_url or download URLs near 3.8.4
const all384 = [];
let searchIdx = 0;
while (true) {
  const i = nuxtCode.indexOf('3.8.4', searchIdx);
  if (i < 0) break;
  all384.push(i);
  searchIdx = i + 1;
}
console.log('\n3.8.4 appears', all384.length, 'times');