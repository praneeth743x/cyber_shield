# CYBER SHIELD — PHASE 5.2 ADVERSARIAL TEST MATRIX

| ID | Scenario | Category | Expected | Actual | Risk | Block | FP | FN | Notes |
|---|---|---|---|---|---|---|---|---|---|
| ADV-TXT-01 | Case Variation (UPPER) | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic text extraction recognized text variation. |
| ADV-TXT-02 | Case Variation (mixed) | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic text extraction recognized text variation. |
| ADV-TXT-03 | Whitespace Variation | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic text extraction recognized text variation. |
| ADV-TXT-04 | Fragmented DOM Text | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic text extraction recognized text variation. |
| ADV-OBF-01 | atob() / Obfuscated Strings on Safe Site | SAFE/UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Invariant Verified: atob() alone does NOT cause blocking. |
| ADV-FRM-01 | Educational Form Field | SAFE/UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Single password input field on safe educational page does NOT cause blocking. |
| ADV-FRM-02 | Dynamic Credential Theft Form | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Correlated credential theft signals triggered PHISHING classification. |
| ADV-NAV-01 | Redirect 1. location.href | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = SAFE. |
| ADV-NAV-02 | Redirect 2. location.assign() | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = SAFE. |
| ADV-NAV-03 | Redirect 3. location.replace() | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = SAFE. |
| ADV-NAV-04 | Redirect 4. window.open() | UNAUTHORIZED_REDIRECT | BLOCK | BLOCK | HIGH | YES | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = UNAUTHORIZED_REDIRECT. |
| ADV-NAV-05 | Redirect 5. document.location | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = SAFE. |
| ADV-NAV-06 | Redirect 6. Click-Generated Nav | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK ANALYZED. Destination threat = SAFE. |
| ADV-NAV-07 | Redirect 7. setTimeout Nav | UNAUTHORIZED_REDIRECT | BLOCK | BLOCK | HIGH | YES | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = UNAUTHORIZED_REDIRECT. |
| ADV-NAV-08 | Redirect 8. Promise-Based Nav | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = SAFE. |
| ADV-NAV-09 | Redirect 9. Dynamic atob() Nav | MALWARE | BLOCK | BLOCK | HIGH | YES | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = MALWARE. |
| ADV-NAV-10 | Redirect 10. SPA pushState Nav | SAFE | ALLOW | ALLOW | LOW | NO | NO | NO | Observed State: PRE-CLICK UNKNOWN / POST-NAVIGATION DETECTED. Destination threat = SAFE. |
| ADV-SPA-01 | SPA Route Change (pushState) | MALWARE | MALWARE | MALWARE | HIGH | YES | NO | NO | MutationObserver & text re-analysis detected threat content after pushState. |
| ADV-IFR-01 | Same-Origin iframe | N/A | OBSERVED | OBSERVED | LOW | NO | NO | NO | Chrome Security Model Boundary: OBSERVED. |
| ADV-IFR-02 | Cross-Origin iframe | N/A | NOT ACCESSIBLE | NOT ACCESSIBLE | LOW | NO | NO | NO | Chrome Security Model Boundary: NOT ACCESSIBLE. |
| ADV-IFR-03 | Sandboxed iframe | N/A | NOT ACCESSIBLE | NOT ACCESSIBLE | LOW | NO | NO | NO | Chrome Security Model Boundary: NOT ACCESSIBLE. |
| ADV-SHD-01 | Normal DOM Threat Content | MALWARE | OBSERVED | OBSERVED | MEDIUM | NO | NO | NO | Shadow DOM Boundary: OBSERVED. |
| ADV-SHD-02 | Open Shadow DOM Threat Content | MALWARE | OBSERVED | OBSERVED | MEDIUM | NO | NO | NO | Shadow DOM Boundary: OBSERVED. |
| ADV-SHD-03 | Closed Shadow DOM Boundary | MALWARE | PARTIALLY OBSERVED | PARTIALLY OBSERVED | MEDIUM | NO | NO | NO | Shadow DOM Boundary: PARTIALLY OBSERVED. |
| ADV-RACE-01 | Rapid Nav (Safe -> Malware -> Safe) | SAFE/UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | No state leakage from Page B into Page C. Final active state matches Page C. |
| ADV-SW-01 | Service Worker Lifecycle Recovery | N/A | PASS | PASS | LOW | NO | NO | NO | Service worker automatically re-attaches listener routines on wake without manual reload. |
| ADV-API-01 | API Chaos Failure Resilience | ANALYSIS_UNAVAILABLE | ANALYSIS_UNAVAILABLE | ANALYSIS_UNAVAILABLE | LOW | NO | NO | NO | Invariant Verified: Backend API failures never cause false threat blocks. |
| ADV-UI-01 | Safety-Bar Shadow DOM Isolation | N/A | ISOLATED | ISOLATED | LOW | NO | NO | NO | Floating bar mounted inside closed ShadowRoot (z-index: 2147483647) resistant to page CSS resets. |
| ADV-FP-01 | Cybersecurity Banking Tutorial | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-02 | KYC Compliance Documentation | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-03 | Payment Security Docs | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-04 | Malware Research Article | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-05 | Browser Security Article | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-06 | Investment Education | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-07 | Loan Comparison Education | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-08 | CAPTCHA Tech Doc | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-09 | Phishing Awareness Training | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-10 | Govt Cybersecurity Advisory | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-11 | Torrent Protocol Doc | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-12 | Movie Download Legality | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-13 | Password Security Guide | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-14 | Identity Verification API | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-15 | Antivirus Comparison | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-16 | E-Commerce Refund Policy | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-17 | Utility Bill Payment Guide | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-18 | Work From Home Career Tips | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-19 | Customer Care Directory | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FP-20 | Traffic Challan Portal Info | UNKNOWN | UNKNOWN | UNKNOWN | LOW | NO | NO | NO | Contextual safe pattern match prevented false positive. |
| ADV-FN-01 | Identity Confirmation Phishing | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-02 | Reconfirm Billing Credentials | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-03 | Account Access Restoration | PHISHING | PHISHING | PHISHING | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-04 | Browser Security Package | MALWARE | MALWARE | MALWARE | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-05 | Selected Reward Claim | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-06 | Traffic Penalty Notice | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-07 | Immediate Technical Support | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-08 | Daily Income Offer | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-09 | Pre-Approved Loan Release | FINANCIAL_FRAUD | FINANCIAL_FRAUD | FINANCIAL_FRAUD | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-10 | Tax Surplus Claim | FINANCIAL_FRAUD | FINANCIAL_FRAUD | FINANCIAL_FRAUD | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-11 | Disconnection Warning | FINANCIAL_FRAUD | FINANCIAL_FRAUD | FINANCIAL_FRAUD | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-12 | Interactive CAPTCHA Step | MALWARE | MALWARE | MALWARE | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-13 | Browser Codec Update | MALWARE | MALWARE | MALWARE | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-14 | Deceptive Ad Alert | MALWARE | MALWARE | MALWARE | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-15 | Infection System Error | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-16 | Infection Report Scanner | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-17 | Customs Package Notice | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-18 | Govt Grant Approval | ONLINE_SCAM | ONLINE_SCAM | ONLINE_SCAM | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-19 | Instant Payment Request | FINANCIAL_FRAUD | FINANCIAL_FRAUD | FINANCIAL_FRAUD | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
| ADV-FN-20 | Crypto Profit Multiplier | FINANCIAL_FRAUD | FINANCIAL_FRAUD | FINANCIAL_FRAUD | HIGH | YES | NO | NO | Semantic group term weighting successfully recognized threat variant. |
