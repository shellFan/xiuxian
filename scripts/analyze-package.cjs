'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MB = 1024 * 1024;
const KB = 1024;

const THRESHOLDS = {
  wechatMainPassBytes: 2 * MB,
  wechatMainWarnBytes: 3 * MB,
  wechatMainRcSafeBytes: Math.round(3.8 * MB),
  wechatMainFailBytes: 4 * MB,
  imageWarnBytes: 256 * KB,
  imageCriticalBytes: 512 * KB,
  deltaWarnBytes: 100 * KB,
  deltaHighRiskBytes: 250 * KB,
  topN: 30,
};

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.astc', '.pkm', '.ktx']);
const AUDIO_EXTS = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.aac']);
const CODE_EXTS = new Set(['.js', '.mjs', '.cjs', '.wasm']);

function formatBytes(bytes) {
  if (bytes >= MB) return `${(bytes / MB).toFixed(2)} MB`;
  if (bytes >= KB) return `${(bytes / KB).toFixed(1)} KB`;
  return `${bytes} B`;
}

function walkFiles(dir, baseDir = dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else if (entry.isFile()) {
      const stat = fs.statSync(full);
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      results.push({ full, rel, size: stat.size, ext: path.extname(entry.name).toLowerCase() });
    }
  }
  return results;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function classifyFile(rel, ext) {
  if (rel.startsWith('cocos-js/')) return ext === '.wasm' ? 'engine-wasm' : 'engine-js';
  if (rel.startsWith('src/')) return 'business-src';
  if (IMAGE_EXTS.has(ext)) return 'images';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (ext === '.wasm') return 'other-wasm';
  if (CODE_EXTS.has(ext)) return 'scripts-other';
  if (ext === '.json') return 'json-config';
  return 'other';
}

function readWechatSubpackages(wechatDir) {
  const gameJsonPath = path.join(wechatDir, 'game.json');
  if (!fs.existsSync(gameJsonPath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(gameJsonPath, 'utf8'));
    const list = Array.isArray(raw.subpackages)
      ? raw.subpackages
      : Array.isArray(raw.subPackages)
        ? raw.subPackages
        : [];
    return list
      .filter((s) => s && typeof s.root === 'string' && s.root.trim().length > 0)
      .map((s) => ({
        name: String(s.name || s.root),
        root: String(s.root).replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '') + '/',
      }));
  } catch {
    return [];
  }
}

function analyzeTarget(name, dir, isWechat) {
  if (!fs.existsSync(dir)) {
    return { name, exists: false, dir, totalBytes: 0, fileCount: 0 };
  }
  const files = walkFiles(dir);
  const subpackages = isWechat ? readWechatSubpackages(dir) : [];
  const subpackageMap = new Map(subpackages.map((sp) => [sp.name, { name: sp.name, root: sp.root, bytes: 0, files: 0 }]));

  let mainBytes = 0;
  let mainFiles = 0;
  let totalBytes = 0;
  const categories = {};
  const largeImages = [];
  const hashGroups = new Map();

  for (const f of files) {
    totalBytes += f.size;
    const cat = classifyFile(f.rel, f.ext);
    categories[cat] = (categories[cat] || 0) + f.size;

    const matchedSp = subpackages.find((sp) => f.rel.startsWith(sp.root));
    if (matchedSp) {
      const spEntry = subpackageMap.get(matchedSp.name);
      spEntry.bytes += f.size;
      spEntry.files += 1;
    } else {
      mainBytes += f.size;
      mainFiles += 1;
    }

    if (IMAGE_EXTS.has(f.ext) && f.size >= THRESHOLDS.imageWarnBytes) {
      largeImages.push({
        rel: f.rel,
        size: f.size,
        severity: f.size >= THRESHOLDS.imageCriticalBytes ? 'CRITICAL' : 'WARNING',
      });
    }

    if (f.size >= 4 * KB) {
      const hash = sha256File(f.full);
      const group = hashGroups.get(hash) || [];
      group.push({ rel: f.rel, size: f.size });
      hashGroups.set(hash, group);
    }
  }

  const duplicates = [];
  let wastedDuplicateBytes = 0;
  for (const [hash, group] of hashGroups.entries()) {
    if (group.length > 1) {
      const wasted = group[0].size * (group.length - 1);
      wastedDuplicateBytes += wasted;
      duplicates.push({ hash: hash.slice(0, 12), count: group.length, eachBytes: group[0].size, wastedBytes: wasted, files: group.map((g) => g.rel) });
    }
  }
  duplicates.sort((a, b) => b.wastedBytes - a.wastedBytes);
  largeImages.sort((a, b) => b.size - a.size);

  const topFiles = [...files]
    .sort((a, b) => b.size - a.size)
    .slice(0, THRESHOLDS.topN)
    .map((f) => ({ rel: f.rel, size: f.size, category: classifyFile(f.rel, f.ext) }));

  let gateStatus = 'INFO';
  const recommendations = [];
  if (isWechat) {
    if (mainBytes > THRESHOLDS.wechatMainFailBytes) gateStatus = 'FAIL';
    else if (mainBytes > THRESHOLDS.wechatMainWarnBytes) gateStatus = 'HIGH_RISK';
    else if (mainBytes > THRESHOLDS.wechatMainPassBytes) gateStatus = 'WARNING';
    else gateStatus = 'PASS';

    if ((categories['engine-wasm'] || 0) > 0) {
      recommendations.push(`裁剪未使用的引擎 WASM 模块（当前 ${formatBytes(categories['engine-wasm'])}，优先检查 spine/bullet/3D物理）`);
    }
    if (largeImages.length > 0) {
      const imgTotal = largeImages.reduce((acc, i) => acc + i.size, 0);
      recommendations.push(`压缩或降分辨率 ${largeImages.length} 张大图（≥256KB，合计 ${formatBytes(imgTotal)}）`);
    }
    if (subpackages.length === 0 && mainBytes > THRESHOLDS.wechatMainPassBytes) {
      recommendations.push('在 Cocos 构建面板中为非首屏资源配置微信 subpackages 分包');
    }
    if (wastedDuplicateBytes > 0) {
      recommendations.push(`清理 ${duplicates.length} 组重复资源（可节省 ${formatBytes(wastedDuplicateBytes)}）`);
    }
    if (mainBytes > THRESHOLDS.wechatMainRcSafeBytes && mainBytes <= THRESHOLDS.wechatMainFailBytes) {
      recommendations.push(`主包超过 RC 推荐安全上限 3.80 MB（当前 ${formatBytes(mainBytes)}），发布前需专项评审`);
    }
  }

  return {
    name,
    exists: true,
    dir,
    totalBytes,
    fileCount: files.length,
    mainBytes,
    mainFiles,
    subpackages: Array.from(subpackageMap.values()),
    gateStatus,
    categories,
    topFiles,
    largeImages,
    duplicates,
    wastedDuplicateBytes,
    recommendations,
  };
}

function buildMarkdown(report) {
  const lines = [
    '# Package Analysis Report',
    '',
    `- Generated: ${report.generatedAt}`,
    `- WeChat Gate: **${report.wechat.exists ? report.wechat.gateStatus : 'NOT_BUILT'}** (Main: ${formatBytes(report.wechat.mainBytes || 0)} / Total: ${formatBytes(report.wechat.totalBytes || 0)})`,
    `- H5 Total: ${report.h5.exists ? formatBytes(report.h5.totalBytes) : 'NOT_BUILT'} (no WeChat 4MB hard cap applied)`,
  ];
  if (report.delta) {
    lines.push(`- WeChat Main Delta vs Baseline: ${report.delta.wechatMainDeltaBytes >= 0 ? '+' : ''}${formatBytes(Math.abs(report.delta.wechatMainDeltaBytes))} (${report.delta.status})`);
  }
  lines.push('');

  for (const target of [report.wechat, report.h5]) {
    if (!target.exists) continue;
    lines.push(`## ${target.name}`);
    lines.push('');
    lines.push(`- Directory: \`${target.dir}\``);
    lines.push(`- Files: ${target.fileCount} (Main: ${target.mainFiles})`);
    lines.push(`- Main Size: **${formatBytes(target.mainBytes)}** | Total Size: **${formatBytes(target.totalBytes)}**`);
    lines.push(`- Subpackages: ${target.subpackages.length}`);
    lines.push('');
    lines.push('### Category Breakdown');
    lines.push('| Category | Size |');
    lines.push('|---|---:|');
    for (const [k, v] of Object.entries(target.categories).sort((a, b) => b[1] - a[1])) {
      lines.push(`| ${k} | ${formatBytes(v)} |`);
    }
    lines.push('');
    if (target.recommendations.length > 0) {
      lines.push('### Optimization Recommendations');
      for (const r of target.recommendations) lines.push(`- ${r}`);
      lines.push('');
    }
    lines.push(`### Top ${Math.min(15, target.topFiles.length)} Largest Files`);
    lines.push('| File | Category | Size |');
    lines.push('|---|---|---:|');
    for (const f of target.topFiles.slice(0, 15)) {
      lines.push(`| \`${f.rel}\` | ${f.category} | ${formatBytes(f.size)} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function main() {
  const args = new Set(process.argv.slice(2));
  const ciMode = args.has('--ci');
  const writeBaseline = args.has('--baseline');

  const root = process.cwd();
  const reportsDir = path.join(root, 'reports');
  fs.mkdirSync(reportsDir, { recursive: true });
  const baselinePath = path.join(reportsDir, 'package-baseline.json');

  const wechat = analyzeTarget('WeChat MiniGame', path.join(root, 'release', 'wechat'), true);
  const h5 = analyzeTarget('H5 Web-Mobile', path.join(root, 'release', 'h5'), false);

  let delta = null;
  if (!writeBaseline && fs.existsSync(baselinePath) && wechat.exists) {
    try {
      const base = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
      const diff = wechat.mainBytes - (base.wechatMainBytes || 0);
      let status = 'OK';
      if (diff >= THRESHOLDS.deltaHighRiskBytes) status = 'HIGH_RISK';
      else if (diff >= THRESHOLDS.deltaWarnBytes) status = 'WARNING';
      delta = { baselineAt: base.generatedAt, wechatMainDeltaBytes: diff, status };
    } catch { /* ignore malformed baseline */ }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    thresholds: THRESHOLDS,
    wechat,
    h5,
    delta,
  };

  if (writeBaseline && wechat.exists) {
    fs.writeFileSync(
      baselinePath,
      JSON.stringify({ generatedAt: report.generatedAt, wechatMainBytes: wechat.mainBytes, wechatTotalBytes: wechat.totalBytes, h5TotalBytes: h5.totalBytes }, null, 2),
      'utf8',
    );
  }

  fs.writeFileSync(path.join(reportsDir, 'package-analysis.json'), JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(path.join(reportsDir, 'package-analysis.md'), buildMarkdown(report), 'utf8');

  console.log('=== Package Analysis Summary ===');
  if (wechat.exists) {
    console.log(`WeChat Main: ${formatBytes(wechat.mainBytes)} | Total: ${formatBytes(wechat.totalBytes)} | Subpackages: ${wechat.subpackages.length} | Gate: ${wechat.gateStatus}`);
    if (wechat.largeImages.length > 0) console.log(`WeChat Large Images (>=256KB): ${wechat.largeImages.length}`);
    if (wechat.duplicates.length > 0) console.log(`WeChat Duplicates: ${wechat.duplicates.length} groups (${formatBytes(wechat.wastedDuplicateBytes)} wasted)`);
    for (const r of wechat.recommendations) console.log(`  - ${r}`);
  } else {
    console.log('WeChat: release/wechat/ not found');
  }
  if (h5.exists) {
    console.log(`H5 Total: ${formatBytes(h5.totalBytes)} (${h5.fileCount} files)`);
  }
  if (delta) {
    console.log(`Delta vs baseline: ${delta.wechatMainDeltaBytes >= 0 ? '+' : '-'}${formatBytes(Math.abs(delta.wechatMainDeltaBytes))} (${delta.status})`);
  }
  console.log('Reports written to reports/package-analysis.json and reports/package-analysis.md');

  if (ciMode && wechat.exists && wechat.gateStatus === 'FAIL') {
    console.error(`CI GATE FAILED: WeChat main package ${formatBytes(wechat.mainBytes)} exceeds 4.00 MB limit.`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { analyzeTarget, THRESHOLDS, readWechatSubpackages };
