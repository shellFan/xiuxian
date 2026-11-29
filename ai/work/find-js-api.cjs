'use strict';
const fs = require('fs');
const https = require('https');

const h = fs.readFileSync('f:/github/xiuxian/ai/work/cocos-dl-page.html', 'utf8');

// Find all _nuxt JS bundle URLs
const jsUrls = h.match(/\/_nuxt\/[^"'\s]+\.js/g) || [];
console.log('JS bundles found:', jsUrls.length);
jsUrls.forEach(u => console.log(u));

// Download each JS bundle and search for download API endpoints
const unique = [...new Set(jsUrls)].slice(0, 10);
let done = 0;

unique.forEach(url => {
  const fullUrl = 'https://www.cocos.com' + url;
  https.get(fullUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      // Search for download-related API endpoints
      const apiMatches = data.match(/["'](https?:\/\/[^"']*(?:download|api)[^"']*)["']/g) || [];
      const downloadFn = data.match(/download[A-Za-z]*\s*[=:]\s*(?:async\s*)?(?:function|\(|[^;]{0,100})/g) || [];
      const signedUrl = data.match(/signed|token|auth[^;]{0,200}/gi) || [];
      
      if (apiMatches.length > 0 || downloadFn.length > 0) {
        console.log('\n=== ' + url + ' ===');
        console.log('Size:', data.length);
        apiMatches.slice(0, 10).forEach(m => console.log('API:', m));
        downloadFn.slice(0, 5).forEach(m => console.log('FN:', m.substring(0, 150)));
      }
      
      done++;
      if (done === unique.length) process.exit(0);
    });
  }).on('error', (e) => {
    console.error('Error fetching', url, e.message);
    done++;
    if (done === unique.length) process.exit(0);
  });
});