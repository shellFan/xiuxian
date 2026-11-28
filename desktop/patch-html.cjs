/**
 * 牛马修仙传 PC V1 — Post-build HTML/CSS patcher
 *
 * Patches the Cocos web-desktop build output for PC desktop:
 *   - Title: "牛马修仙传" (not project name)
 *   - Remove header/footer from default Cocos template
 *   - GameDiv: fullscreen (100vw × 100vh)
 *   - Background: #dfe9e8 (not white)
 *   - No border around GameDiv
 *   - Enhanced error logging for System.import
 *
 * Usage: node patch-html.cjs [build-dir]
 * Default build-dir: ./build/web-desktop
 */
const fs = require('fs');
const path = require('path');

const buildDir = process.argv[2] || path.join(__dirname, 'build', 'web-desktop');
const htmlPath = path.join(buildDir, 'index.html');
const cssPath = path.join(buildDir, 'style.css');
const GAME_WIDTH = 720;
const GAME_HEIGHT = 1280;

// Creator 3.8 reads screen settings from this file, not legacy Canvas fields.
const settingsPath = path.join(buildDir, 'src', 'settings.json');
if (fs.existsSync(settingsPath)) {
  const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  settings.screen.designResolution = { width: GAME_WIDTH, height: GAME_HEIGHT, policy: 2 };
  fs.writeFileSync(settingsPath, JSON.stringify(settings));
}

// ── Patch index.html ────────────────────────────────────────────────────────
if (fs.existsSync(htmlPath)) {
  let html = fs.readFileSync(htmlPath, 'utf-8');

  // Fix title
  html = html.replace(
    /<title>.*?<\/title>/,
    '<title>牛马修仙传</title>'
  );

  // Remove header
  html = html.replace(
    /<h1[^>]*class="header"[^>]*>.*?<\/h1>/,
    ''
  );

  // Remove footer (may span multiple lines)
  html = html.replace(
    /<p[^>]*class="footer"[^>]*>[\s\S]*?<\/p>/,
    ''
  );

  // Fix GameDiv sizing: fullscreen, no border
  html = html.replace(
    /<div id="GameDiv"[^>]*>/,
    '<div id="GameDiv">'
  );

  // Older local builds carried a runtime injection script that is not part of
  // the source tree. Remove stale references so copied builds are
  // self-contained and rely on the scene's GameUIController.
  html = html.replace(/\s*<script[^>]+src=["']pc-patch\.js["'][^>]*><\/script>/gi, '');

  // Keep the HTML canvas intrinsic size aligned with Main.scene's portrait design.
  html = html.replace(
    /<canvas\b[^>]*\bid="GameCanvas"[^>]*>/,
    `<canvas id="GameCanvas" width="${GAME_WIDTH}" height="${GAME_HEIGHT}" tabindex="99">`
  );

  // Enhance System.import error logging
  html = html.replace(
    /System\.import\('\.\/index\.js'\)\.catch\(function\(err\)\s*\{\s*console\.error\(err\);\s*\}\)/,
    `System.import('./index.js').catch(function(err) {
      console.error('[COCOS BOOT ERROR]', err);
      if (err && err.stack) console.error('[COCOS BOOT STACK]', err.stack);
      var div = document.getElementById('GameDiv');
      if (div) div.innerHTML = '<div style="color:red;padding:20px;font-size:16px;">游戏启动失败: ' + (err && err.message || err) + '</div>';
    })`
  );

  // Add viewport meta for desktop
  if (!html.includes('viewport')) {
    html = html.replace(
      '</head>',
      '  <meta name="viewport" content="width=720,initial-scale=1,viewport-fit=cover">\n</head>'
    );
  } else if (!html.includes('viewport-fit=cover')) {
    // V10.1 商业级：移动浏览器刘海屏安全区需要 viewport-fit=cover（配合 ui-overlay.css 的 env()）。
    html = html.replace(
      /(<meta[^>]*name="viewport"[^>]*content=")([^"]*)(")/,
      (m, head, content, tail) => `${head}${content},viewport-fit=cover${tail}`
    );
  }

  // ── Inject DOM Overlay UI ──────────────────────────────────────────────────
  // Copy ui-overlay.css and ui-overlay.js to build dir
  const overlayCss = path.join(__dirname, 'ui-overlay.css');
  const overlayJs  = path.join(__dirname, 'ui-overlay.js');
  const overlayV2Js = path.join(__dirname, 'ui-overlay-v2.js');
  const overlayV59fJs = path.join(__dirname, 'ui-v59f-home.js');
  const overlayMergeJs = path.join(__dirname, 'ui-merge-home.js');
  const overlayBattleCardJs = path.join(__dirname, 'ui-battle-card.js');
  const overlayGameFeelJs = path.join(__dirname, 'ui-game-feel.js');
  const overlayAutoBattleJs = path.join(__dirname, 'ui-auto-battle.js');
  const overlayV66SpriteJs = path.join(__dirname, 'ui-v66-sprite.js');
  const overlaySfxJs = path.join(__dirname, 'ui-sfx.js');
  const destCss    = path.join(buildDir, 'ui-overlay.css');
  const destJs     = path.join(buildDir, 'ui-overlay.js');
  const destV2Js   = path.join(buildDir, 'ui-overlay-v2.js');

  if (fs.existsSync(overlayCss)) {
    fs.copyFileSync(overlayCss, destCss);
    console.log('[patch-html] Copied ui-overlay.css');
  }
  if (fs.existsSync(overlayJs)) {
    fs.copyFileSync(overlayJs, destJs);
    console.log('[patch-html] Copied ui-overlay.js');
  }
  if (fs.existsSync(overlayV2Js)) {
    fs.copyFileSync(overlayV2Js, destV2Js);
    console.log('[patch-html] Copied ui-overlay-v2.js');
  }
  if (fs.existsSync(overlayV59fJs)) {
    fs.copyFileSync(overlayV59fJs, path.join(buildDir, 'ui-v59f-home.js'));
    console.log('[patch-html] Copied ui-v59f-home.js');
  }
  if (fs.existsSync(overlayMergeJs)) {
    fs.copyFileSync(overlayMergeJs, path.join(buildDir, 'ui-merge-home.js'));
    console.log('[patch-html] Copied ui-merge-home.js');
  }
  if (fs.existsSync(overlayBattleCardJs)) {
    fs.copyFileSync(overlayBattleCardJs, path.join(buildDir, 'ui-battle-card.js'));
    console.log('[patch-html] Copied ui-battle-card.js');
  }
  if (fs.existsSync(overlayGameFeelJs)) {
    fs.copyFileSync(overlayGameFeelJs, path.join(buildDir, 'ui-game-feel.js'));
    console.log('[patch-html] Copied ui-game-feel.js');
  }
  if (fs.existsSync(overlayAutoBattleJs)) {
    fs.copyFileSync(overlayAutoBattleJs, path.join(buildDir, 'ui-auto-battle.js'));
    console.log('[patch-html] Copied ui-auto-battle.js');
  }
  if (fs.existsSync(overlayV66SpriteJs)) {
    fs.copyFileSync(overlayV66SpriteJs, path.join(buildDir, 'ui-v66-sprite.js'));
    console.log('[patch-html] Copied ui-v66-sprite.js');
  }
  if (fs.existsSync(overlaySfxJs)) {
    fs.copyFileSync(overlaySfxJs, path.join(buildDir, 'ui-sfx.js'));
    console.log('[patch-html] Copied ui-sfx.js');
  }

  // V6.8 P0: ship the V6.6 sprite sheets into the actual playable build.
  // ui-v66-sprite.js resolves every character/animation/scene image as
  // "assets/sprites/sheets/<name>.png" relative to index.html. The sheets live
  // in desktop/assets/sprites/sheets, but the Cocos web-desktop build only
  // contains assets/internal + assets/main, so without this copy EVERY sprite
  // request 404s in both dev and the packaged EXE. The overlay then re-issues
  // those requests on each refresh, flooding the local GameServer.
  const spriteSheetSrc = path.join(__dirname, 'assets', 'sprites', 'sheets');
  const spriteSheetDest = path.join(buildDir, 'assets', 'sprites', 'sheets');
  if (fs.existsSync(spriteSheetSrc)) {
    fs.mkdirSync(spriteSheetDest, { recursive: true });
    const sheets = fs.readdirSync(spriteSheetSrc).filter((f) => f.endsWith('.png'));
    for (const f of sheets) {
      fs.copyFileSync(path.join(spriteSheetSrc, f), path.join(spriteSheetDest, f));
    }
    console.log(`[patch-html] Copied sprite sheets (${sheets.length} files)`);
    if (sheets.length === 0) {
      console.warn('[patch-html] WARNING: sprite sheets source is empty; V6.6 sprites will be blank');
    }
  } else {
    console.warn('[patch-html] WARNING: desktop/assets/sprites/sheets missing; V6.6 sprites will be blank');
  }

  // Copy sliced design assets (docs/img/image5.png → desktop/assets/ui-slice)
  const sliceSrc = path.join(__dirname, 'assets', 'ui-slice');
  const sliceDest = path.join(buildDir, 'ui-slice');
  if (fs.existsSync(sliceSrc)) {
    fs.mkdirSync(sliceDest, { recursive: true });
    let copied = 0;
    for (const f of fs.readdirSync(sliceSrc)) {
      if (!f.endsWith('.png') && !f.endsWith('.json')) continue;
      fs.copyFileSync(path.join(sliceSrc, f), path.join(sliceDest, f));
      copied++;
    }
    console.log(`[patch-html] Copied ui-slice assets (${copied} files)`);
  }

  // V8.0: copy unified icon set (desktop/assets/ui-icons → build/ui-icons)
  const iconsSrc = path.join(__dirname, 'assets', 'ui-icons');
  const iconsDest = path.join(buildDir, 'ui-icons');
  if (fs.existsSync(iconsSrc)) {
    fs.mkdirSync(iconsDest, { recursive: true });
    let copiedIcons = 0;
    for (const f of fs.readdirSync(iconsSrc)) {
      if (!f.endsWith('.png')) continue;
      fs.copyFileSync(path.join(iconsSrc, f), path.join(iconsDest, f));
      copiedIcons++;
    }
    console.log(`[patch-html] Copied ui-icons assets (${copiedIcons} files)`);
  }

  // Inject <link> and <script> into index.html
  // Position overlay relative to GameDiv for correct scaling
  const overlayLink = '<link rel="stylesheet" href="ui-overlay.css">';
  const overlayScript = '<script src="ui-sfx.js"></script>\n  <script src="ui-game-feel.js"></script>\n  <script src="ui-v66-sprite.js"></script>\n  <script src="ui-auto-battle.js"></script>\n  <script src="ui-v59f-home.js"></script>\n  <script src="ui-merge-home.js"></script>\n  <script src="ui-battle-card.js"></script>\n  <script src="ui-overlay-v2.js"></script>\n  <script src="ui-overlay.js"></script>';
  // Older builds already include the host overlay; add the merge module before it.
  if (html.includes('ui-overlay.js') && !html.includes('ui-merge-home.js')) {
    html = html.replace('<script src="ui-overlay.js"></script>', '<script src="ui-merge-home.js"></script>\n  <script src="ui-overlay.js"></script>');
  }

  if (!html.includes('ui-overlay.css')) {
    html = html.replace('</head>', `  ${overlayLink}\n</head>`);
  }
  if (!html.includes('ui-overlay.js')) {
    html = html.replace('</body>', `  ${overlayScript}\n</body>`);
  }
  if (html.includes('ui-overlay.js') && !html.includes('ui-overlay-v2.js')) {
    html = html.replace(
      '<script src="ui-overlay.js"></script>',
      '<script src="ui-v59f-home.js"></script>\n  <script src="ui-overlay-v2.js"></script>\n  <script src="ui-overlay.js"></script>',
    );
  }
  // V10 ULTIMATE: ensure ui-sfx.js is present (loads first, audio unlock)
  if (html.includes('ui-overlay.js') && !html.includes('ui-sfx.js')) {
    html = html.replace('<script src="ui-overlay.js"></script>', '<script src="ui-sfx.js"></script>\n  <script src="ui-overlay.js"></script>');
  }
  // V6.1: ensure ui-game-feel.js loads first (before all overlay modules)
  if (html.includes('ui-overlay.js') && !html.includes('ui-game-feel.js')) {
    if (html.includes('<script src="ui-v59f-home.js"></script>')) {
      html = html.replace('<script src="ui-v59f-home.js"></script>', '<script src="ui-game-feel.js"></script>\n  <script src="ui-v59f-home.js"></script>');
    } else {
      html = html.replace('<script src="ui-overlay.js"></script>', '<script src="ui-game-feel.js"></script>\n  <script src="ui-overlay.js"></script>');
    }
  }
  // V6.1: ensure ui-battle-card.js is present (loads before ui-overlay.js)
  if (html.includes('ui-overlay.js') && !html.includes('ui-battle-card.js')) {
    if (html.includes('<script src="ui-merge-home.js"></script>')) {
      html = html.replace('<script src="ui-merge-home.js"></script>', '<script src="ui-merge-home.js"></script>\n  <script src="ui-battle-card.js"></script>');
    } else {
      html = html.replace('<script src="ui-overlay.js"></script>', '<script src="ui-battle-card.js"></script>\n  <script src="ui-overlay.js"></script>');
    }
  }
  // V6.3: ensure ui-auto-battle.js is present (loads before ui-overlay.js)
  if (html.includes('ui-overlay.js') && !html.includes('ui-auto-battle.js')) {
    if (html.includes('<script src="ui-v59f-home.js"></script>')) {
      html = html.replace('<script src="ui-v59f-home.js"></script>', '<script src="ui-auto-battle.js"></script>\n  <script src="ui-v59f-home.js"></script>');
    } else {
      html = html.replace('<script src="ui-overlay.js"></script>', '<script src="ui-auto-battle.js"></script>\n  <script src="ui-overlay.js"></script>');
    }
  }
  // V6.6: ensure ui-v66-sprite.js is present (loads before ui-auto-battle.js)
  if (html.includes('ui-auto-battle.js') && !html.includes('ui-v66-sprite.js')) {
    html = html.replace('<script src="ui-auto-battle.js"></script>', '<script src="ui-v66-sprite.js"></script>\n  <script src="ui-auto-battle.js"></script>');
  }

  // Ensure #UiOverlay fills GameDiv (GameDiv already has position:absolute from style.css)
  const overlayPositionCss = `
/* DOM Overlay — fills GameDiv coordinate system */
#UiOverlay {
  position: absolute;
  inset: 0;
  z-index: 10;
}
`;
  if (!html.includes('#UiOverlay')) {
    html = html.replace('</head>', `  <style>${overlayPositionCss}</style>\n</head>`);
  }

  // F02_PROBE=1: inject the ownedEquipment write-watcher (temporary diagnostics —
  // never enabled in release builds; used by the developer to trace the [{}] corruption)
  if (process.env.F02_PROBE === '1' && !html.includes('[PROBE]')) {
    const probePath = path.join(__dirname, '.probe.tmp.js');
    if (fs.existsSync(probePath)) {
      const probe = fs.readFileSync(probePath, 'utf-8');
      html = html.replace('</body>', `<script>${probe}</script></body>`);
      console.log('[patch-html] F02 PROBE injected');
    }
  }

  fs.writeFileSync(htmlPath, html, 'utf-8');
  console.log('[patch-html] Injected DOM Overlay UI');
} else {
  console.warn('[patch-html] index.html not found at:', htmlPath);
}

// ── Patch style.css ─────────────────────────────────────────────────────────
if (fs.existsSync(cssPath)) {
  let css = fs.readFileSync(cssPath, 'utf-8');

  // Body: fullscreen, no margin, game background color
  css = css.replace(
    /body\s*\{[^}]*\}/,
    `body {
  cursor: default;
  padding: 0;
  border: 0;
  margin: 0;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background-color: #dfe9e8;
  font-family: Helvetica, Verdana, Arial, sans-serif;
}`
  );

  // GameDiv: fullscreen, no border
  css = css.replace(
    /#GameDiv\s*\{[^}]*\}/,
    `#GameDiv {
  width: min(100vw, 56.25vh);
  height: min(100vh, 177.77777778vw);
  margin: auto;
  position: absolute;
  inset: 0;
  border: none;
  border-radius: 0;
  box-shadow: none;
}`
  );

  // Canvas: keep the authored 720x1280 portrait design as the visual ceiling.
  // Only scale down on smaller windows; never enlarge the design artwork on a
  // large desktop viewport, otherwise the reference card looks stretched.
  const portraitCanvasRule = '#Cocos3dGameContainer, #GameCanvas { width: 100%; height: 100%; display: block; }';
  if (/#(?:Cocos3dGameContainer,\s*)?#GameCanvas\s*\{/.test(css)) {
    css = css.replace(/#(?:Cocos3dGameContainer,\s*)?#GameCanvas\s*\{[^}]*\}/, portraitCanvasRule);
  } else {
    css += `\n${portraitCanvasRule}\n`;
  }

  fs.writeFileSync(cssPath, css, 'utf-8');
  console.log('[patch-html] Patched style.css');
} else {
  console.warn('[patch-html] style.css not found at:', cssPath);
}

console.log('[patch-html] Done');
