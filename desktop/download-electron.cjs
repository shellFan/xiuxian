'use strict';
// Download electron binary from Huawei mirror and extract to node_modules/electron/dist
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const VERSION = '28.3.3';
const URL = `https://mirrors.huaweicloud.com/electron/${VERSION}/electron-v${VERSION}-win32-x64.zip`;
const ZIP_PATH = path.join(__dirname, 'electron-bin.zip');
const DIST_DIR = path.join(__dirname, 'node_modules', 'electron', 'dist');
const PATH_TXT = path.join(__dirname, 'node_modules', 'electron', 'path.txt');

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let received = 0;
      res.on('data', (chunk) => {
        received += chunk.length;
        if (total > 0) process.stdout.write(`\rDownloading: ${(received / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`);
      });
      res.pipe(file);
      file.on('finish', () => { file.close(); process.stdout.write('\n'); resolve(); });
    }).on('error', (err) => { file.close(); fs.unlinkSync(dest); reject(err); });
  });
}

(async () => {
  console.log(`Downloading electron ${VERSION} from Huawei mirror...`);
  await download(URL, ZIP_PATH);
  console.log('Download complete. Extracting...');
  fs.mkdirSync(DIST_DIR, { recursive: true });
  execSync(`powershell -NoProfile -Command "Expand-Archive -Path '${ZIP_PATH}' -DestinationPath '${DIST_DIR}' -Force"`, { stdio: 'inherit' });
  fs.writeFileSync(PATH_TXT, 'electron.exe');
  fs.unlinkSync(ZIP_PATH);
  console.log('Electron binary installed to', DIST_DIR);
  console.log('Verify:', fs.existsSync(path.join(DIST_DIR, 'electron.exe')) ? 'OK' : 'FAILED');
})();