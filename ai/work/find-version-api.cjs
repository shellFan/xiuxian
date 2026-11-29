'use strict';
const fs = require('fs');

const h = fs.readFileSync('f:/github/xiuxian/ai/work/cocos-dl-page.html', 'utf8');
const nuxtIdx = h.indexOf('__NUXT__=');
const scriptEnd = h.indexOf('</script>', nuxtIdx);
const nuxtCode = h.substring(nuxtIdx + 10, scriptEnd);

// Find the full 3.8.4 version entry structure
// Look for version:"3.8.4" and extract the full object
const idx = nuxtCode.indexOf('version:"3.8.4"');
if (idx >= 0) {
  // Find the start of this object (look backwards for {)
  let start = idx;
  let braceCount = 0;
  for (let i = idx; i >= Math.max(0, idx - 500); i--) {
    if (nuxtCode[i] === '}') braceCount++;
    if (nuxtCode[i] === '{') {
      braceCount--;
      if (braceCount < 0) { start = i; break; }
    }
  }
  // Find the end of this object
  let end = idx;
  braceCount = 0;
  for (let i = start; i < Math.min(nuxtCode.length, start + 50000); i++) {
    if (nuxtCode[i] === '{') braceCount++;
    if (nuxtCode[i] === '}') {
      braceCount--;
      if (braceCount === 0) { end = i + 1; break; }
    }
  }
  // Extract the object but skip the content field (release notes HTML)
  const obj = nuxtCode.substring(start, end);
  // Remove the content field to see the structure
  const cleaned = obj.replace(/content:"[^"]*(?:\\.[^"]*)*"/g, 'content:"..."');
  console.log('=== 3.8.4 entry structure ===');
  console.log(cleaned);
}

// Also check for the version list API
// Look for productionVersion/list or similar
const js = fs.readFileSync('f:/github/xiuxian/ai/work/5692304.js', 'utf8');
const listApis = js.match(/path\s*:\s*["'][^"']*version[^"']*["']/gi) || [];
console.log('\n=== Version API paths ===');
[...new Set(listApis)].forEach(m => console.log(m));

// Find all API definitions with their full config
const apiDefs = js.match(/path\s*:\s*["'][^"']+["'][^}]*requestFunctionName\s*:\s*["'][^"']+["']/g) || [];
console.log('\n=== All API definitions ===');
apiDefs.forEach(m => {
  const path = m.match(/path\s*:\s*["']([^"']+)["']/);
  const fn = m.match(/requestFunctionName\s*:\s*["']([^"']+)["']/);
  const method = m.match(/method\s*:\s*[^,]+/);
  const params = m.match(/paramNames\s*:\s*\[[^\]]*\]/);
  const query = m.match(/queryNames\s*:\s*\[[^\]]*\]/);
  console.log(`  ${fn ? fn[1] : '?'}: ${method ? method[0] : '?'} ${path ? path[1] : '?'} params=${params ? params[0] : '[]'} query=${query ? query[0] : '[]'}`);
});