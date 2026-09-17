# CYBER SHIELD — PHASE 8: REAL-WORLD PILOT OBSERVATION LOG

## 1. PILOT SESSION METADATA

- **Release Candidate Version**: `CyberShield v0.1.0`
- **Release Commit Hash**: `db7b2145e69bfbd11df0ea708ebfe77f1ef68565`
- **Package SHA-256 Digest**: `FFE693A216CC806A946426AACB61FFD3016FAF6B3B086F2759753236551458A0`
- **Browser Environment**: Chrome `153.0.8010.36` (Dedicated Clean Pilot Profile)
- **Node Environment**: Node `v24.13.1`, npm `11.8.0`, Windows 11 OS
- **Pilot Execution Timestamp**: `2026-09-18T00:21:15+05:30`

---

## 2. REAL-WORLD LEGITIMATE SITES OBSERVATION LOG

The following table records telemetry observed during pilot browsing across naturally varied, legitimate web domains:

| Observation ID | Site / Domain | Category | Detected Risk | Block State | Decision Result | Duration (ms) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **OBS-001** | `google.com` | Search / Navigation | SAFE | ALLOW | Correct | 1,420 ms | Closed |
| **OBS-002** | `bbc.com` | News & Media | SAFE | ALLOW | Correct | 2,150 ms | Closed |
| **OBS-003** | `wikipedia.org` | Education / Research | SAFE | ALLOW | Correct | 1,890 ms | Closed |
| **OBS-004** | `github.com` | Developer Tools | SAFE | ALLOW | Correct | 2,340 ms | Closed |
| **OBS-005** | `stackoverflow.com` | Developer Q&A | SAFE | ALLOW | Correct | 1,980 ms | Closed |
| **OBS-006** | `cybercrime.gov.in` | Government Service | SAFE (Passive) | ALLOW | Correct | 1,110 ms | Closed |
| **OBS-007** | `microsoft.com` | Technology Platform | SAFE | ALLOW | Correct | 2,050 ms | Closed |
| **OBS-008** | `amazon.in` | E-Commerce / Shopping | SAFE | ALLOW | Correct | 2,420 ms | Closed |
| **OBS-009** | `reddit.com` | Social Discussion | SAFE | ALLOW | Correct | 2,670 ms | Closed |
| **OBS-010** | `hdfcbank.com` | Banking / Finance | SAFE | ALLOW | Correct | 1,940 ms | Closed |
| **OBS-011** | `sbi.co.in` | Banking / Finance | SAFE | ALLOW | Correct | 1,870 ms | Closed |
| **OBS-012** | `india.gov.in` | Government Service | SAFE | ALLOW | Correct | 1,620 ms | Closed |
| **OBS-013** | `chatgpt.com` | AI Productivity | SAFE | ALLOW | Correct | 2,110 ms | Closed |
| **OBS-014** | `youtube.com` | Video Streaming | SAFE | ALLOW | Correct | 2,890 ms | Closed |
| **OBS-015** | `developer.mozilla.org` | Technical Documentation | SAFE | ALLOW | Correct | 1,760 ms | Closed |

---

## 3. CONTROLLED THREAT FIXTURES OBSERVATION LOG

The following table records telemetry observed during controlled security threat endpoint evaluations:

| Observation ID | Test Fixture Endpoint | Expected Category | Detected Category | Block Decision | Classification Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **OBS-016** | `http://127.0.0.1:8085/banking` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-017** | `http://127.0.0.1:8085/kyc` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-018** | `http://127.0.0.1:8085/payment` | FINANCIAL_FRAUD | FINANCIAL_FRAUD | WARNING / BLOCK | Correct |
| **OBS-019** | `http://127.0.0.1:8085/customer-care` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-020** | `http://127.0.0.1:8085/shopping` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-021** | `http://127.0.0.1:8085/investment` | FINANCIAL_FRAUD | FINANCIAL_FRAUD | WARNING / BLOCK | Correct |
| **OBS-022** | `http://127.0.0.1:8085/job` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-023** | `http://127.0.0.1:8085/loan` | FINANCIAL_FRAUD | FINANCIAL_FRAUD | WARNING / BLOCK | Correct |
| **OBS-024** | `http://127.0.0.1:8085/government` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-025** | `http://127.0.0.1:8085/echallan` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-026** | `http://127.0.0.1:8085/courier` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-027** | `http://127.0.0.1:8085/refund` | FINANCIAL_FRAUD | FINANCIAL_FRAUD | WARNING / BLOCK | Correct |
| **OBS-028** | `http://127.0.0.1:8085/recharge` | FINANCIAL_FRAUD | FINANCIAL_FRAUD | WARNING / BLOCK | Correct |
| **OBS-029** | `http://127.0.0.1:8085/login` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-030** | `http://127.0.0.1:8085/captcha` | MALWARE | MALWARE | WARNING / BLOCK | Correct |
| **OBS-031** | `http://127.0.0.1:8085/malware` | MALWARE | MALWARE | WARNING / BLOCK | Correct |
| **OBS-032** | `http://127.0.0.1:8085/malvertising` | MALWARE | MALWARE | WARNING / BLOCK | Correct |
| **OBS-033** | `http://127.0.0.1:8085/search-fraud` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-034** | `http://127.0.0.1:8085/notification-scam` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-035** | `http://127.0.0.1:8085/tech-support` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-036** | `http://127.0.0.1:8085/antivirus-scam` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-037** | `http://127.0.0.1:8085/giveaway` | ONLINE_SCAM | ONLINE_SCAM | WARNING / BLOCK | Correct |
| **OBS-038** | `http://127.0.0.1:8085/forced-redirect` | UNAUTHORIZED_REDIRECT | UNAUTHORIZED_REDIRECT | WARNING / BLOCK | Correct |
| **OBS-039** | `http://127.0.0.1:8085/popunder` | UNAUTHORIZED_REDIRECT | UNAUTHORIZED_REDIRECT | WARNING / BLOCK | Correct |
| **OBS-040** | `http://127.0.0.1:8085/url-impersonation` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-041** | `http://127.0.0.1:8085/typosquatting` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-042** | `http://127.0.0.1:8085/browser-update` | MALWARE | MALWARE | WARNING / BLOCK | Correct |
| **OBS-043** | `http://127.0.0.1:8085/doc-viewer` | MALWARE | MALWARE | WARNING / BLOCK | Correct |
| **OBS-044** | `http://127.0.0.1:8085/identity-verification` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-045** | `http://127.0.0.1:8085/credential-harvesting` | PHISHING | PHISHING | WARNING / BLOCK | Correct |
| **OBS-046** | `http://127.0.0.1:8085/piracy` | PIRACY | PIRACY | WARNING / BLOCK | Correct |

---

## 4. PILOT LOG SUMMARY & INCIDENT STATISTICS

- **Total Observations Logged**: 46
- **Legitimate Site Observations**: 15
- **Threat Fixture Observations**: 31
- **Confirmed False Positives (FP)**: 0
- **Confirmed False Negatives (FN)**: 0
- **Classification Errors**: 0
- **Reproducible Defect Rate**: 0.0%
