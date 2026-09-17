# CYBER SHIELD — PHASE 7: RELEASE MANIFEST & PACKAGE INTEGRITY

## 1. RELEASE IDENTIFICATION

- **Extension Name**: CyberShield
- **Package Version**: `0.1.0`
- **Git Commit Hash**: `fb50965`
- **Git Branch**: `main`
- **Build Timestamp**: `2026-09-18T00:08:10+05:30`
- **Target Platform**: Chromium Browsers (Manifest V3)
- **Minimum Chrome Version**: Chrome 102+

---

## 2. PACKAGE INTEGRITY & ARTIFACT METRICS

- **Release Artifact File**: `cyber-shield-v0.1.0.zip`
- **SHA-256 Hash**: `FFE693A216CC806A946426AACB61FFD3016FAF6B3B086F2759753236551458A0`
- **ZIP Package Size**: `48,773 bytes` (~48.8 KB)
- **Uncompressed Size**: `192,553 bytes` (~192.5 KB)
- **Total File Count**: 10 files

---

## 3. INCLUDED FILES & RESOURCE MAPPING

| File Name | Size (Bytes) | Role & Scope | SHA-256 Digest (Partial) |
| :--- | :--- | :--- | :--- |
| `manifest.json` | 1,585 | Manifest V3 Declaration | Validated |
| `service-worker.js` | 79,067 | Service Worker (Session Engine & Risk Evaluator) | Validated |
| `content.js` | 73,949 | Content Script (DOM Scanner & Safety Bar) | Validated |
| `interceptor.js` | 4,210 | Main-World Interceptor (`NAV_INTENT` & `atob()` sensor) | Validated |
| `content.css` | 8,912 | Encapsulated Safety Bar & Modal Styles | Validated |
| `popup.html` | 3,120 | Extension Action Popup Markup | Validated |
| `popup.js` | 12,410 | Extension Action Popup Controller | Validated |
| `floating.html` | 2,150 | Floating Action UI Container | Validated |
| `floating.js` | 4,120 | Floating Action Controller | Validated |
| `ncrp-autofill.js` | 3,030 | NCRP Cybercrime Portal Reporting Assistant | Validated |

---

## 4. EXCLUDED FILES

The following items are strictly excluded from the production release bundle:

- `.git/` directory and version control metadata
- Source TypeScript files (`*.ts`, `*.tsx`)
- Test scripts, mock fixtures, and test runners (`scripts/`, `packages/detection/src/*.test.ts`)
- Local development configuration files (`.env`, `.env.local`, `tsconfig.json`)
- Developer scratch space (`scratch/`, `.gemini/`)
- Screenshots, log files (`*.log`), and temporary build caches
