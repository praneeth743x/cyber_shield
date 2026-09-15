import re

with open('apps/extension/src/content.ts', 'r', encoding='utf-8') as f:
    ts = f.read()

new_render = """function renderSafetyBar(state: string, result?: any, referenceId?: string) {
  let container = document.getElementById("cyberguard-safety-bar-root");
  if (!container) {
    container = document.createElement("div");
    container.id = "cyberguard-safety-bar-root";
    
    // Add double click to toggle minimize
    container.addEventListener("dblclick", (e) => {
      // Don't toggle if clicking a button or input
      if ((e.target as HTMLElement).closest('button, input, a')) return;
      isMinimized = !isMinimized;
      renderSafetyBar(state, result, referenceId);
    });
    
    document.body.appendChild(container);
  }

  // Set minimized class on root
  if (isMinimized) {
    container.classList.add('cg-minimized');
  } else {
    container.classList.remove('cg-minimized');
  }

  const confidencePct = result && result.confidence ? Math.round(result.confidence * 100) : 0;
  const categoryLabel = result && result.category ? result.category.replace(/_/g, " ") : "THREAT";
  const reasonText = result?.signals?.[0]?.description || "";

  let barContent = "";
  let icon = "🛡️";
  let title = "CyberGuard Protected";
  let sub = "Active session monitoring live";
  let barClass = "cg-bar-safe";
  let actions = "";

  if (state === "REPORT_RECOMMENDED" || state === "REPORTABLE_INCIDENT" || state === "WARNING" || state === "CONFIRMED_THREAT") {
    icon = "🚨";
    title = `${categoryLabel} Detected`;
    sub = reasonText || "Strong evidence of a security threat.";
    barClass = "cg-bar-warning";
    actions = `
      <button id="cg-btn-details" class="cg-btn cg-btn-outline">Details</button>
      <button id="cg-btn-initiate-ncrp" class="cg-btn cg-btn-danger">Report Incident</button>
    `;
  } else if (state === "REPORT_OTP_REQUIRED") {
    icon = "🔐";
    title = "Portal Verification";
    sub = "An OTP was sent to your registered number.";
    barClass = "cg-bar-otp";
    actions = `
      <input type="text" id="cg-otp-input" placeholder="OTP" maxlength="6" style="padding:8px 12px; border-radius:8px; border:none; width:70px; text-align:center; font-weight:bold; font-size:14px;" />
      <button id="cg-btn-submit-otp" class="cg-btn cg-btn-primary">Verify</button>
    `;
  } else if (state === "REPORT_SUBMITTING") {
    icon = "⏳";
    title = "Submitting Report...";
    sub = "Securely transmitting evidence to authorities.";
    barClass = "cg-bar-scanning";
  } else if (state === "REPORT_SUBMITTED" || state === "REPORTED") {
    icon = "✅";
    title = "Complaint Submitted";
    sub = `Ref: ${referenceId || "NCRP-2026-CONFIRMED"}`;
    barClass = "cg-bar-reported";
    actions = `<a href="https://cyber-shield-web-seven.vercel.app/admin" target="_blank" class="cg-btn cg-btn-primary">View Portal</a>`;
  } else if (state === "ANALYSIS_UNAVAILABLE") {
    icon = "⚠️";
    title = "Analysis Unavailable";
    sub = "Deep Analysis failed. Operating on local heuristics.";
    barClass = "cg-bar-safe";
  } else if (state === "SCANNING") {
    icon = "🔍";
    title = "AI Scanning in Progress";
    sub = "Analyzing page content and mechanics...";
    barClass = "cg-bar-scanning";
  }

  container.innerHTML = `
    <div class="cg-bar ${barClass}">
      <div class="cg-icon-wrapper">${icon}</div>
      <div class="cg-text">
        <div class="cg-title">${title}</div>
        <div class="cg-sub">${sub}</div>
      </div>
      ${actions ? `<div class="cg-actions">${actions}</div>` : ''}
    </div>
  `;

  // Attach listeners
  const reportBtn = document.getElementById("cg-btn-initiate-ncrp");
  if (reportBtn) reportBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "INITIATE_NCRP_REPORT" });
  });

  const submitOtpBtn = document.getElementById("cg-btn-submit-otp");
  if (submitOtpBtn) submitOtpBtn.addEventListener("click", () => {
    const otpInput = document.getElementById("cg-otp-input") as HTMLInputElement;
    const otpValue = otpInput ? otpInput.value.trim() : "";
    if (!otpValue || otpValue.length < 4) {
      alert("Please enter the valid OTP received on your mobile number.");
      return;
    }
    chrome.runtime.sendMessage({ type: "SUBMIT_NCRP_OTP", otp: otpValue });
  });

  const detailsBtn = document.getElementById("cg-btn-details");
  if (detailsBtn) detailsBtn.addEventListener("click", () => alert(`CyberGuard Analysis:\\n\\nCategory: ${categoryLabel}\\nReason: ${reasonText}`));
}
"""

start_index = ts.find('function renderSafetyBar')
end_index = start_index

brace_count = 0
started = False
for i in range(start_index, len(ts)):
    if ts[i] == '{':
        brace_count += 1
        started = True
    elif ts[i] == '}':
        brace_count -= 1
    
    if started and brace_count == 0:
        end_index = i + 1
        break

ts = ts[:start_index] + new_render + ts[end_index:]

with open('apps/extension/src/content.ts', 'w', encoding='utf-8') as f:
    f.write(ts)
