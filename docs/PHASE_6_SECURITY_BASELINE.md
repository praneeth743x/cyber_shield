# CYBER SHIELD — PHASE 6: SECURITY BASELINE & ISOLATION AUDIT

## 1. MANIFEST V3 PERMISSION AUDIT & LEAST PRIVILEGE ANALYSIS

Cyber Shield is built strictly on Chrome Manifest V3 (`apps/extension/manifest.json`). Every declared permission is mapped to an active runtime requirement. No speculative or over-broad permissions are requested.

| Permission | Purpose & Scope | Justification & Safeguards |
| :--- | :--- | :--- |
| `tabs` | Track active tab ID, tab switching, and navigation URL updates. | Required to maintain per-tab threat state isolation (`activeTabThreatState` Map in SW) so background tabs never trigger UI overlays or state leaks into the active tab. |
| `activeTab` | Temporary interaction with currently active tab. | Grants user-initiated access to active tab DOM for overlay mounting without requiring persistent full DOM write access. |
| `storage` | Synchronize user onboarding state, session allowlists, and local threat indicators. | Uses `chrome.storage.local`. No sensitive tokens or raw DOM contents are stored. State is compartmentalized per tab session. |
| `scripting` | Programmatically inject `main-world.js` interceptor script into active web pages. | `main-world.js` is injected at `DOCUMENT_START` into `MAIN` world to catch low-level dynamic navigation calls (`location.href`, `window.open`, `atob()`) before dynamic navigation occurs. |
| `identity` | Optional OAuth authentication for reporting mechanisms. | Only invoked upon explicit user action in the reporting interface. |
| `webNavigation` | Observe pre-navigation target URLs (`onBeforeNavigate`, `onCommitted`). | Enables pre-click redirect chain tracking and local fast-path threat evaluation before rendering. |
| `downloads` | Detect potential drive-by malware downloads or executable downloads from untrusted sources. | Inspects download target URLs against threat taxonomy before file write completes. Never accesses downloaded file contents on disk. |
| `declarativeNetRequest` | Enforce declarative blocking of confirmed high-risk malware or scam destinations. | Uses local block lists and rule IDs. Evaluated natively inside Chrome network stack. |
| `<all_urls>` (Host Permission) | Enable threat evaluation and safety bar overlay across arbitrary web destinations visited by the user. | Necessary for real-time cyber protection on un-categorized or newly registered web domains. Main-world access is restricted to navigation intent monitoring. |

---

## 2. COMPONENT ISOLATION & SANDBOXING ARCHITECTURE

```
┌────────────────────────────────────────────────────────────────────────┐
│                        BROWSER TAB (WEBPAGE)                           │
│                                                                        │
│  ┌─────────────────────────┐         ┌──────────────────────────────┐  │
│  │     MAIN WORLD (DOM)    │  post   │   ISOLATED WORLD (CONTENT)   │  │
│  │  main-world.js          │ Message │   content.ts                 │  │
│  │  (Nav Intent Sensor)    ├────────►│   (DOM Scanner & Safety Bar) │  │
│  └─────────────────────────┘         └──────────────┬───────────────┘  │
└─────────────────────────────────────────────────────┼──────────────────┘
                                                      │ chrome.runtime.sendMessage
                                                      ▼
                                       ┌──────────────────────────────┐
                                       │   SERVICE WORKER (BACKGROUND) │
                                       │   service-worker.ts          │
                                       │   (Session Risk Engine &     │
                                       │    Tab State Isolation)      │
                                       └──────────────────────────────┘
```

### 2.1 Main World vs Isolated World Boundaries
1. **MAIN World Interceptor (`main-world.js`)**:
   - Runs in the web page's execution context to monitor dynamic navigation functions (`location.href` setters, `window.open`, dynamic `atob()` decodes).
   - **Isolation Rule**: Does NOT possess access to Chrome extension APIs (`chrome.runtime`, `chrome.storage`, etc.).
   - Communicates strictly via `window.postMessage`.

2. **ISOLATED World Content Script (`content.ts`)**:
   - Has access to Chrome APIs (`chrome.runtime.sendMessage`, `chrome.storage.local`).
   - Does NOT expose extension pointers, global objects, or internal APIs to web page scripts (`window` object in MAIN world).
   - Encapsulated via closure and non-enumerable properties.

3. **Shadow DOM Encapsulation (`#cyberguard-safety-bar-root`)**:
   - The safety bar UI is mounted inside a **Closed / Open Shadow Root** attached to `#cyberguard-safety-bar-root`.
   - Host page CSS styles cannot spill into or break the safety bar UI.
   - Host page JavaScript queries (e.g. `document.querySelectorAll('.btn')`) cannot inspect or tamper with safety bar DOM elements or click handlers.

---

## 3. MESSAGE ORIGIN & TYPE VALIDATION

All cross-context communication paths enforce strict authentication and type validation:

### 3.1 `window.postMessage` (MAIN ➔ ISOLATED World)
```typescript
window.addEventListener("message", (event) => {
  // 1. Source verification: MUST originate from current window
  if (event.source !== window) return;

  // 2. Discriminator check: MUST match exact internal identifier
  if (!event.data || event.data.source !== "CYBERSHIELD_MAIN_WORLD") return;

  // 3. Strict payload type routing
  const { type, payload } = event.data;
  if (type === "NAV_INTENT" || type === "DYNAMIC_JS_DETECTED") {
    // Process validated navigation intent
  }
});
```

### 3.2 `chrome.runtime.onMessage` (Content Script ➔ Service Worker)
- Service Worker validates incoming message `type` enum (`CONTENT_EVENT`, `REQUEST_STATE`, `DISMISS_WARNING`, `OVERRIDE_ALLOW`).
- Sender identity is checked via `sender.tab` context. Messages lacking valid `sender.tab.id` are safely ignored.

---

## 4. STORAGE SECURITY & PER-TAB STATE ISOLATION

1. **Background Memory Isolation**:
   - Session threat states are stored in an in-memory `Map<number, TabThreatSession>` keyed strictly by `tabId`.
   - Switching active tabs immediately switches the active threat context in the Service Worker.
   - Closing a tab triggers `chrome.tabs.onRemoved`, which instantly purges the corresponding `tabId` entry from memory to prevent memory leaks or cross-tab contamination.

2. **`chrome.storage.local` Scope**:
   - Stores only user onboarding state (`isOnboarded`), user profile preference (`userIdentity`), session allowlist hashes, and monitoring toggle (`monitoringEnabled`).
   - No authentication tokens, raw page content, or browsing history logs are stored in `chrome.storage.local`.

---

## 5. RESTRICTED & INTERNAL PAGES HANDLING

Cyber Shield explicitly guards against attempting content script execution or DOM manipulation on restricted browser pages:

- **Restricted URL Schemes**: `chrome://`, `edge://`, `about:`, `chrome-extension://`, `devtools://`, `view-source:`.
- **Handling Mechanism**:
  - `ensureContentScriptReady()` returns `false` instantly without calling `chrome.scripting.executeScript`.
  - `monitorActiveTab()` exits immediately on restricted schemes without throwing unhandled promise rejections or console errors.
  - Returns `NOT_SUPPORTED` / `RESTRICTED` status safely to background controllers.
