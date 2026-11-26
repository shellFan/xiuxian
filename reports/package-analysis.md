# Package Analysis Report

- Generated: 2026-11-26T10:53:18.047Z
- WeChat Gate: **FAIL** (Main: 11.43 MB / Total: 11.43 MB)
- H5 Total: 13.40 MB (no WeChat 4MB hard cap applied)

## WeChat MiniGame

- Directory: `D:\git\fan\xiuxian\release\wechat`
- Files: 62 (Main: 62)
- Main Size: **11.43 MB** | Total Size: **11.43 MB**
- Subpackages: 0

### Category Breakdown
| Category | Size |
|---|---:|
| images | 5.13 MB |
| engine-js | 3.11 MB |
| scripts-other | 1.15 MB |
| engine-wasm | 801.4 KB |
| json-config | 686.0 KB |
| business-src | 600.5 KB |

### Optimization Recommendations
- 裁剪未使用的引擎 WASM 模块（当前 801.4 KB，优先检查 spine/bullet/3D物理）
- 压缩或降分辨率 2 张大图（≥256KB，合计 4.85 MB）
- 在 Cocos 构建面板中为非首屏资源配置微信 subpackages 分包

### Top 15 Largest Files
| File | Category | Size |
|---|---|---:|
| `cocos-js/_virtual_cc-36d03eac.js` | engine-js | 3.05 MB |
| `assets/main/native/ed/ede466c5-53d8-4083-902e-1f3f4916f98e.png` | images | 2.64 MB |
| `assets/main/native/7b/7b9fa0d8-5883-47ce-8d83-b0ddf2792796.png` | images | 2.21 MB |
| `assets/main/index.js` | scripts-other | 1001.0 KB |
| `assets/internal/import/0f/0fcbd05f8.json` | json-config | 614.0 KB |
| `src/chunks/bundle.js` | business-src | 577.5 KB |
| `cocos-js/assets/bullet.release.wasm-10f8cbd4.wasm` | engine-wasm | 457.8 KB |
| `cocos-js/assets/spine-17c81aa0.wasm` | engine-wasm | 343.6 KB |
| `assets/main/native/76/76b237bb-d72e-5060-895a-1c6a24779604.png` | images | 152.7 KB |
| `web-adapter.js` | scripts-other | 87.9 KB |
| `assets/main/native/61/617eaa63-c091-5b52-afa8-0bad585eb8e9.png` | images | 81.0 KB |
| `assets/main/import/0c/0c823a272.json` | json-config | 64.3 KB |
| `assets/internal/index.js` | scripts-other | 41.6 KB |
| `cocos-js/spine.wasm-1c40c461.js` | engine-js | 28.0 KB |
| `cocos-js/bullet.release.wasm-d22334c3.js` | engine-js | 25.9 KB |

## H5 Web-Mobile

- Directory: `D:\git\fan\xiuxian\release\h5`
- Files: 58 (Main: 58)
- Main Size: **13.40 MB** | Total Size: **13.40 MB**
- Subpackages: 0

### Category Breakdown
| Category | Size |
|---|---:|
| images | 5.11 MB |
| engine-js | 4.77 MB |
| json-config | 1.08 MB |
| scripts-other | 1.02 MB |
| engine-wasm | 801.4 KB |
| business-src | 635.8 KB |
| other | 3.3 KB |

### Top 15 Largest Files
| File | Category | Size |
|---|---|---:|
| `cocos-js/_virtual_cc-6740f867.js` | engine-js | 3.21 MB |
| `assets/main/native/ed/ede466c5-53d8-4083-902e-1f3f4916f98e.png` | images | 2.64 MB |
| `assets/main/native/7b/7b9fa0d8-5883-47ce-8d83-b0ddf2792796.png` | images | 2.21 MB |
| `assets/internal/import/0f/0fcbd05f8.json` | json-config | 1.01 MB |
| `assets/main/index.js` | scripts-other | 1003.3 KB |
| `cocos-js/bullet.release.asm-eb6c5266.js` | engine-js | 917.5 KB |
| `src/chunks/bundle.js` | business-src | 584.1 KB |
| `cocos-js/spine.asm-0201ae63.js` | engine-js | 567.7 KB |
| `cocos-js/assets/bullet.release.wasm-10f8cbd4.wasm` | engine-wasm | 457.8 KB |
| `cocos-js/assets/spine-17c81aa0.wasm` | engine-wasm | 343.6 KB |
| `assets/main/native/76/76b237bb-d72e-5060-895a-1c6a24779604.png` | images | 152.7 KB |
| `assets/main/native/61/617eaa63-c091-5b52-afa8-0bad585eb8e9.png` | images | 81.0 KB |
| `assets/main/import/0c/0c823a272.json` | json-config | 64.3 KB |
| `cocos-js/assets/spine.js.mem-dc937d48.bin` | engine-js | 56.0 KB |
| `assets/internal/index.js` | scripts-other | 41.6 KB |
