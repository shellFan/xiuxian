'use strict';
const fs = require('fs');
const h = fs.readFileSync('f:/github/xiuxian/ai/work/cocos-dl-page.html', 'utf8');

const nuxtIdx = h.indexOf('__NUXT__=');
if (nuxtIdx < 0) { console.log('not found'); process.exit(1); }

// Extract the full __NUXT__ function body (until </script>)
const scriptEnd = h.indexOf('</script>', nuxtIdx);
const nuxtCode = h.substring(nuxtIdx + 10, scriptEnd);
console.log('NUXT code length:', nuxtCode.length);

// Find all URL-like strings
const urls = nuxtCode.match(/https?:\\u002F\\u002F[^"']+/g) || nuxtCode.match(/https?:\/\/[^"']+/g) || [];
console.log('\n=== All URLs in NUXT data ===');
[...new Set(urls)].forEach(u => {
  // Decode \u002F to /
  console.log(u.replace(/\\u002F/g, '/'));
});

// Find win32_url assignment - look for variable i definition
const winMatch = nuxtCode.match(/win32_url\s*=\s*([^;]+)/);
if (winMatch) console.log('\nwin32_url raw:', winMatch[1]);

// Find the variable that i is assigned to (look backwards for i=)
const iMatch = nuxtCode.match(/[,;]i\s*=\s*"([^"]+)"/);
if (iMatch) console.log('\nvariable i =', iMatch[1].replace(/\\u002F/g, '/'));

// Also look for CocosDashboard in the code
const dashMatches = nuxtCode.match(/[^"']*CocosDashboard[^"']*/g);
if (dashMatches) {
  console.log('\n=== CocosDashboard references ===');
  [...new Set(dashMatches)].forEach(m => console.log(m));
}