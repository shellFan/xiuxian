'use strict';
const fs = require('fs');

// Search both JS files for /server/ API paths
const files = ['eefa34d.js', '5692304.js'];

for (const f of files) {
  const js = fs.readFileSync('f:/github/xiuxian/ai/work/' + f, 'utf8');
  console.log('\n======== ' + f + ' ========');

  // Find all path: "/server/..." patterns
  const serverPaths = js.match(/path\s*:\s*["'][^"']+["']/g) || [];
  console.log('\n=== API paths ===');
  [...new Set(serverPaths)].forEach(m => console.log(m));

  // Find all prodUrl patterns
  const prodUrls = js.match(/prodUrl\s*:\s*["'][^"']*["']/g) || [];
  console.log('\n=== prodUrls ===');
  [...new Set(prodUrls)].forEach(m => console.log(m));

  // Find functions that return {url: ...}
  const urlReturns = js.match(/url\s*:\s*[^,}]{0,100}/g) || [];
  const relevant = urlReturns.filter(u => u.includes('data') || u.includes('res') || u.includes('result') || u.includes('sent'));
  if (relevant.length > 0) {
    console.log('\n=== URL return patterns ===');
    [...new Set(relevant)].slice(0, 10).forEach(m => console.log(m));
  }

  // Search for "download" related API definitions
  const dlApis = js.match(/["'][^"']*download[^"']*["']/gi) || [];
  console.log('\n=== Download strings ===');
  [...new Set(dlApis)].slice(0, 20).forEach(m => console.log(m));
}

// Now let's also look at the other JS bundles for the m.g function
// The m module is likely in one of the shared chunks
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
  // Check ed8f1ea.js and 98e0087.js (likely vendor/shared chunks)
  for (const name of ['ed8f1ea', '98e0087', '9358a6b']) {
    try {
      const js = await fetch('https://www.cocos.com/_nuxt/' + name + '.js');
      // Search for redirect/download URL signing
      const hasRedirect = js.includes('redirect') && js.includes('url');
      const hasServer = js.includes('/server/');
      if (hasRedirect || hasServer) {
        console.log('\n======== ' + name + '.js (relevant) ========');
        const serverPaths = js.match(/["']\/server\/[^"']+["']/g) || [];
        console.log('Server paths:', [...new Set(serverPaths)]);
        const redirectCtx = js.match(/redirect[^;]{0,200}/gi) || [];
        console.log('Redirect contexts:', [...new Set(redirectCtx)].slice(0, 5));
      }
      console.log(name + '.js size:', js.length, 'hasRedirect:', hasRedirect, 'hasServer:', hasServer);
    } catch (e) {
      console.log(name + '.js error:', e.message);
    }
  }
}
main().catch(console.error);