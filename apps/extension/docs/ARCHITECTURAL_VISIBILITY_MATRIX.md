# CyberGuard Architectural Visibility & Security Boundary Matrix

## Overview
Under Google Chrome's Manifest V3 (MV3) security architecture and the W3C Web Security Model (Same-Origin Policy), browser extensions operate with strictly segmented privileges. This document provides an unvarnished, technically precise classification of CyberGuard's visibility and detection capabilities across all browser layers.

---

## Visibility Classification

| Layer | Classification | Technical Mechanism | What CyberGuard Sees | Blind Spots & Boundary Limits |
| :--- | :--- | :--- | :--- | :--- |
| **DOM Tree** | **SUPPORTED** | Direct Content Script Access | Full document tree, text content, forms, inputs, buttons, hidden inputs, shadow DOM hosts, style attributes, layout geometries (`getBoundingClientRect`). | Shadow DOM with `mode: 'closed'` instantiated by third-party scripts. |
| **Scripts & Execution** | **PARTIALLY SUPPORTED** | Content Script DOM inspection + MAIN-world injected prototype interceptor | `<script>` tags, src URLs, inline script content, calls to `window.open()`, `history.pushState()`, `atob()`, and inline DOM event handlers. | WebAssembly binaries, deeply packed code executed in Web Workers or isolated OffscreenCanvas threads. |
| **Frames & Iframes** | **PARTIALLY SUPPORTED** | Content Script iframe scanning + MV3 `all_frames: true` injection | Iframe element existence, src URLs, dimensions, positions, hidden status (`opacity: 0`, `1x1` px). Same-origin iframe DOM is fully inspectable. | Cross-origin iframe DOM internals cannot be read directly from parent context due to browser Same-Origin Policy (SOP). Addressed via separate subframe content script injection. |
| **Network Requests** | **PARTIALLY SUPPORTED** | Pre-click preflight resolution + `chrome.webNavigation` + `chrome.declarativeNetRequest` | Top-level navigations, multi-hop HTTP redirect chains, headers, origin modification rules, pre-click link destination resolution. | In-page background `fetch()` or `XMLHttpRequest` payloads without `webRequestBlocking` (MV3 limits dynamic interception of body payloads without devtools or debugger APIs). |
| **Navigation & Redirects** | **SUPPORTED** | Pre-Click Interception Gate + Preflight Chain Resolver + Service Worker | Pre-click link clicks, multi-hop 301/302/307 redirects, HTTP downgrade (HTTPS to HTTP), meta-refresh tags, punycode spoofing, IP destinations. | Navigations initiated purely within cross-origin sandboxed iframes without parent top-navigation permission. |
| **Console & Errors** | **PARTIALLY SUPPORTED** | MAIN-world interceptor proxy | Overridden `console.warn`, `console.error`, and `window.onerror` captured and messaged to isolated world. | Native browser crash reports or network connection errors that do not emit DOM/JS error events. |
| **Runtime Mutations** | **SUPPORTED** | Continuous `MutationObserver` (250ms debounced) + DOM event listeners | Dynamically injected scripts, iframes, delayed forms, deceptive overlay layers, late credential prompts. | DOM manipulations that render within a canvas context (pixels) rather than DOM elements. |
| **Visual / Media Resources** | **PARTIALLY SUPPORTED** | `chrome.tabs.captureVisibleTab` + Gemini 2.5 Flash Multimodal Vision | Viewport raster screenshots, rendered layout, visual logos, fake warning badges, visual overlays, canvas elements. | Off-screen pixels beyond current viewport fold before user scroll; rate-limited visual AI processing latency (1.2s - 2.8s). |

---

## Defensive Layer Synergy
CyberGuard overcomes individual layer limitations by cross-correlating signals:
1. **Visual Attacks (Canvas / Images)**: When attackers avoid text and draw phishing UI on `<canvas>`, DOM scanning notes the large canvas with overlaid inputs; the Visual Vision pipeline captures the tab viewport and sends it to Gemini Multimodal Vision for OCR and visual brand impersonation classification.
2. **Delayed Attacks**: When an attacker waits 5 to 10 seconds before injecting a login modal or overlay, the stationary `MutationObserver` fires instantly upon node insertion, triggering an autonomous whole-page scan.
3. **Cross-Origin Redirection**: When links trigger deceptive multi-hop redirects, the Pre-Click Gate intercepts the click, traces the chain head-to-tail on the background service worker, and halts the navigation before the browser makes contact with the malicious target.
