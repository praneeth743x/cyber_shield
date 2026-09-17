# CYBER SHIELD — PHASE 6: PRIVACY & DATA FLOW ARCHITECTURE

## 1. END-TO-END DATA FLOW MAPPING

```
┌─────────────────────────────────────────────────────────────────────────┐
│                             BROWSER PAGE                                │
│  DOM Signals (Text, Links, Forms) ──► Redaction Engine (Client-side)    │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        CONTENT SCRIPT (content.ts)                      │
│  - Form Input Exclusion: password, card, CVV, token fields ignored      │
│  - Text Redaction: sanitizeSensitiveText() strips cards/CVVs/OTPs       │
│  - Local Signal Extraction (Rule engine triggers)                      │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ chrome.runtime.sendMessage
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     SERVICE WORKER (service-worker.ts)                  │
│  - Local Fast-Path Decision (< 5ms)                                      │
│  - Evaluates Threat Taxonomy (31 Categories)                            │
│  - NO raw text or form values persisted to disk                         │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ (Optional user-consented cloud check)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   BACKEND WEBHOOK & DATABASE (Optional)                 │
│  - Minimum Telemetry Payload: domain, sanitized URL, threat signals     │
│  - ZERO PII (No passwords, credentials, form inputs, or cookies)       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. PII LEAKAGE PREVENTION & SENSITIVE DATA EXCLUSION

Cyber Shield enforces absolute privacy protections to guarantee zero sensitive data exposure:

### 2.1 Complete Form Input Exclusion
1. **Password Field Protection**: Input elements with `type="password"` or name/id matching password fields are **NEVER read, extracted, serialized, or logged**.
2. **Form Value Exclusion**: Cyber Shield scans DOM structure, page text headers, and domain metadata. It **NEVER reads input value properties** (`input.value`, `textarea.value`, `select.value`) entered by the user in login forms, payment gateways, or checkout fields.
3. **Session Cookies & Auth Headers**: Extension scripts do not intercept, read, or forward `Cookie`, `Authorization`, `Bearer`, or session token headers.

### 2.2 In-Memory Client Redaction (`sanitizeSensitiveText`)
Before any text snippet is processed or dispatched via internal extension messaging, `sanitizeSensitiveText()` scrubs sensitive numeric patterns:

```typescript
function sanitizeSensitiveText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\b(?:\d[ -]*?){13,16}\b/g, "[REDACTED_CARD]")
    .replace(/\b\d{3,4}\b(?=.*(?:cvv|cvc|security code))/gi, "[REDACTED_CVV]")
    .replace(/\b\d{4,8}\b(?=.*(?:otp|one time password|pin))/gi, "[REDACTED_OTP]");
}
```

---

## 3. TELEMETRY & ANALYTICS PAYLOAD DISCLOSURE

When local threat signals indicate a potential threat and remote verification is triggered, the transmitted payload strictly conforms to this minimal, zero-PII schema:

```json
{
  "url": "https://example-scam-site.com/login",
  "domain": "example-scam-site.com",
  "category": "PHISHING_SCAM",
  "confidence": 0.93,
  "detectionReasons": [
    "Credential harvesting pattern matched on non-bank domain",
    "Suspicious TLD .xyz"
  ],
  "timingMetrics": {
    "localEvaluationMs": 3.2,
    "preClickCaptureMs": 1.1
  }
}
```

- **Excluded Data**: User IP (stripped at edge), browser profile details, input form values, cookies, local storage keys, tab browsing history outside active threat events.

---

## 4. LOCAL-FIRST PRIVACY GUARANTEE

1. **100% Offline Rule Evaluation**: The core 31-category detection engine runs locally inside the browser's Service Worker extension sandbox. No internet connection or cloud server is required to detect phishing, malware, investment scams, or dynamic navigation anomalies.
2. **User Consent & Onboarding**: Remote reporting mechanisms require explicit onboarding opt-in. Users can toggle monitoring off at any time via extension popup state (`monitoringEnabled: false`).
