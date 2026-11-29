'use strict';
const fs = require('fs');

const js = fs.readFileSync('f:/github/xiuxian/ai/work/eefa34d.js', 'utf8');

// Find the module imports at the top - look for "m=" or "m=o(" patterns
const importMatches = js.match(/[a-z]=o\(\d+\)/g) || [];
console.log('=== Imports ===');
importMatches.forEach(m => console.log(m));

// Find the full context around downloadDashboard to identify module m
const idx = js.indexOf('downloadDashboard');
// Look backwards for module definition
const before = js.substring(Math.max(0, idx - 3000), idx);

// Find variable assignments like m=o(X) or m=something
const mDefs = before.match(/[a-z]\s*=\s*o\(\d+\)/g) || [];
console.log('\n=== Module defs before downloadDashboard ===');
mDefs.forEach(m => console.log(m));

// Search for the function that takes {url:...} and returns {url:...}
// This is likely a redirect/signing service
const redirectFns = js.match(/redirect|signed|presign|getUrl|fetchUrl|resolveUrl/gi) || [];
console.log('\n=== Redirect/signing keywords ===');
[...new Set(redirectFns)].forEach(m => console.log(m));

// Look for the module 'm' specifically - find where m is defined
// In webpack, modules are typically at the end of the file
const moduleSection = js.substring(js.length - 5000);
console.log('\n=== Last 2000 chars ===');
console.log(moduleSection.substring(moduleSection.length - 2000));

// Also check 5692304.js for the m.g function
const js2 = fs.readFileSync('f:/github/xiuxian/ai/work/5692304.js', 'utf8');
// Search for functions that take url and return signed url
const signApi = js2.match(/["'][^"']*(?:redirect|sign|presign|getDownloadUrl|resolveUrl)[^"']*["']/gi) || [];
console.log('\n=== Signing API in 5692304.js ===');
[...new Set(signApi)].forEach(m => console.log(m));

// Search for server-portal or portal-admin API endpoints
const portalApi = js2.match(/["'][^"']*portal[^"']*["']/gi) || [];
console.log('\n=== Portal APIs ===');
[...new Set(portalApi)].slice(0, 20).forEach(m => console.log(m));