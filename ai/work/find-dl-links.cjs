'use strict';
const fs = require('fs');
const h = fs.readFileSync('f:/github/xiuxian/ai/work/cocos-dl-page.html', 'utf8');
console.log('HTML length:', h.length);

// Find all script src
const scripts = h.match(/src=["']([^"']*\.js)["']/g);
if (scripts) {
  console.log('\n=== Script sources ===');
  scripts.slice(0, 20).forEach(x => console.log(x));
} else {
  console.log('No script src found');
}

// Find download.cocos URLs
const dlUrls = h.match(/https?:\/\/download\.cocos[^"'\s<>)]+/g);
if (dlUrls) {
  console.log('\n=== download.cocos URLs ===');
  [...new Set(dlUrls)].forEach(x => console.log(x));
} else {
  console.log('\nNo download.cocos URLs found');
}

// Find api.cocos URLs
const apiUrls = h.match(/https?:\/\/api\.cocos[^"'\s<>)]+/g);
if (apiUrls) {
  console.log('\n=== api.cocos URLs ===');
  [...new Set(apiUrls)].forEach(x => console.log(x));
}

// Find any .7z or .zip URLs
const archiveUrls = h.match(/https?:\/\/[^"'\s<>)]+\.(7z|zip|exe)/g);
if (archiveUrls) {
  console.log('\n=== Archive URLs ===');
  [...new Set(archiveUrls)].forEach(x => console.log(x));
}

// Find __NUXT__ data
const nuxtIdx = h.indexOf('__NUXT__');
if (nuxtIdx >= 0) {
  console.log('\n=== __NUXT__ found at index', nuxtIdx, '===');
  console.log(h.substring(nuxtIdx, nuxtIdx + 2000));
}