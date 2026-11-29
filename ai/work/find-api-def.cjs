'use strict';
const fs = require('fs');

const js = fs.readFileSync('f:/github/xiuxian/ai/work/5692304.js', 'utf8');

// Find the full API definition for productionVersion/download
const idx = js.indexOf('/server/productionVersion/download');
if (idx >= 0) {
  console.log('=== productionVersion/download context ===');
  console.log(js.substring(Math.max(0, idx - 500), idx + 500));
}

// Find getProductionVersionDownload function
const fnIdx = js.indexOf('getProductionVersionDownload');
if (fnIdx >= 0) {
  console.log('\n=== getProductionVersionDownload context ===');
  console.log(js.substring(Math.max(0, fnIdx - 200), fnIdx + 800));
}

// Find the module that exports the 'g' function used in downloadDashboard
// In eefa34d.js, Object(m.g) is called. Let's find what m is.
const eefa = fs.readFileSync('f:/github/xiuxian/ai/work/eefa34d.js', 'utf8');
// Look for the import section at the top of the component module
// webpack modules typically start with "o.d(" or similar
const moduleStart = eefa.indexOf('downloadDashboard');
// Go back to find the module boundary
const before = eefa.substring(Math.max(0, moduleStart - 5000), moduleStart);
// Find the last "var X=o(N)" pattern before downloadDashboard
const imports = before.match(/var\s+\w+\s*=\s*o\(\d+\)/g) || [];
console.log('\n=== Module imports before downloadDashboard ===');
imports.forEach(m => console.log(m));

// Also find the specific m variable
const mMatch = before.match(/var\s+m\s*=\s*o\((\d+)\)/);
if (mMatch) {
  console.log('\nm is module o(' + mMatch[1] + ')');
  // Find module 5692304 or similar that defines the g export
}

// Search for all exported functions named 'g' in 5692304.js
// Look for patterns like g:function or g=function or "g":function
const gExports = js.match(/[,{]g\s*:\s*(?:async\s*)?function[^}]{0,300}/g) || [];
console.log('\n=== g exports in 5692304.js ===');
gExports.slice(0, 5).forEach(m => console.log(m.substring(0, 300)));

// Also look for the specific pattern: function that takes {url} and calls axios
const axiosCalls = js.match(/axios[^;]{0,200}url[^;]{0,200}/g) || [];
console.log('\n=== axios + url patterns ===');
axiosCalls.slice(0, 10).forEach(m => console.log(m.substring(0, 200)));