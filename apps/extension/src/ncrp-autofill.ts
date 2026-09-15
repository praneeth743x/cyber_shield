// CyberGuard Official NCRP Portal Handoff & Assistance Script
// Runs on https://cybercrime.gov.in/*

function runNCRPHandoffEngine() {
  chrome.storage.local.get(["ncrpReportingSession", "userProfile", "currentReportDraft"], (data) => {
    const reportingSession = data.ncrpReportingSession;
    const profile = data.userProfile;
    const draft = data.currentReportDraft;

    // ==================================================
    // MODE 1 — NCRP PASSIVE MODE
    // ==================================================
    // If no active reporting session exists, CyberGuard MUST NOT interfere.
    if (!reportingSession || reportingSession.active !== true) {
      console.log("[NCRP_PASSIVE_MODE] CyberGuard passive on official NCRP portal.");
      return;
    }

    const currentPath = window.location.pathname.toLowerCase();

    // ==================================================
    // VERY IMPORTANT — AUTHENTICATION BOUNDARY
    // ==================================================
    // CyberGuard must remain strictly PASSIVE during NCRP authentication / login.
    // Do NOT touch DOM, form fields, CAPTCHA, or OTP on Crime_AuthoLogin.aspx or error pages.
    if (
      currentPath.includes("authologin") || 
      currentPath.includes("login") || 
      currentPath.includes("otp") || 
      currentPath.includes("error")
    ) {
      console.log("[NCRP_PASSIVE_AUTH] Official NCRP login/auth page active. CyberGuard strictly passive.");
      return;
    }

    // ==================================================
    // MODE 2 — CYBERGUARD NCRP REPORTING MODE
    // ==================================================
    // Activated ONLY AFTER official login when portal transitions into authenticated reporting pages.
    console.log("[NCRP_REPORTING_MODE] CyberGuard assisting with authenticated NCRP reporting workflow.");

    if (!profile) return;

    // 1. Autofill Complainant / Citizen Profile Details
    const nameEl = getRobustInput(["fullname", "complainantname", "applicantname"]);
    const mobileEl = getRobustInput(["mobilenumber", "applicantmobile"]);
    const emailEl = getRobustInput(["emailid", "applicantemail"]);
    const dobEl = getRobustInput(["dateofbirth", "dob"]);
    const genderEl = getRobustInput(["gender", "sex"]);

    if (nameEl && profile.fullName) setFieldValue(nameEl, profile.fullName, "[NCRP_COMPLAINANT_AUTOFILL] Name");
    if (mobileEl && profile.mobileNumber) setFieldValue(mobileEl, profile.mobileNumber, "[NCRP_COMPLAINANT_AUTOFILL] Mobile");
    if (emailEl && profile.email) setFieldValue(emailEl, profile.email, "[NCRP_COMPLAINANT_AUTOFILL] Email");
    if (dobEl && profile.dob) setFieldValue(dobEl, profile.dob, "[NCRP_COMPLAINANT_AUTOFILL] DOB");
    if (genderEl && profile.gender) setFieldValue(genderEl, profile.gender, "[NCRP_COMPLAINANT_AUTOFILL] Gender");

    // Address fields
    const stateEl = getRobustInput(["stateut", "state"]);
    const distEl = getRobustInput(["district"]);
    const psEl = getRobustInput(["policestation", "station"]);
    const pinEl = getRobustInput(["pincode", "zip"]);

    if (stateEl && profile.stateUT) setFieldValue(stateEl, profile.stateUT, "[NCRP_PROFILE_AUTOFILL] State");
    if (distEl && profile.district) setFieldValue(distEl, profile.district, "[NCRP_PROFILE_AUTOFILL] District");
    if (psEl && profile.policeStation) setFieldValue(psEl, profile.policeStation, "[NCRP_PROFILE_AUTOFILL] Police Station");
    if (pinEl && profile.pincode) setFieldValue(pinEl, profile.pincode, "[NCRP_PROFILE_AUTOFILL] Pincode");

    // 2. Autofill Incident Details from Draft
    if (draft) {
      const urlEl = getRobustInput(["websiteurl", "suspecturl", "url"]);
      const descEl = getRobustInput(["description", "incidentdetails", "remarks"]);

      if (urlEl && draft.suspectUrl) {
        setFieldValue(urlEl, draft.suspectUrl, "[NCRP_INCIDENT_AUTOFILL] Suspect URL");
      }
      if (descEl && draft.description) {
        const trimmedDesc = draft.description.slice(0, 1500);
        setFieldValue(descEl, trimmedDesc, "[NCRP_INCIDENT_AUTOFILL] Description");
      }
    }

    // 3. National ID Upload Prompt (Pause for user gesture)
    const fileUploadEl = document.querySelector('input[type="file"]') as HTMLInputElement;
    if (fileUploadEl) {
      console.log("[NCRP_ID_UPLOAD_REQUIRED]");
      showCyberGuardToast("Please select your saved National ID document for the official NCRP portal.");
    }

    // 4. Capture Official NCRP Acknowledgement Reference ID
    const pageText = document.body ? document.body.innerText : "";
    const ackMatch = pageText.match(/(?:Acknowledgement|Reference|Complaint)\s*(?:No|Number|ID)[:\s]+([A-Z0-9\/-]{6,25})/i);
    if (ackMatch && ackMatch[1]) {
      const realRef = ackMatch[1];
      console.log("[NCRP_SUBMISSION]");
      console.log("[NCRP_ACKNOWLEDGEMENT_RECEIVED]", realRef);

      // Clear session upon successful submission acknowledgment
      chrome.storage.local.remove(["ncrpReportingSession"]);

      chrome.runtime.sendMessage({
        type: "SUBMIT_NCRP_OTP",
        realReferenceId: realRef
      });
    }
  });
}

function getRobustInput(keywords: string[]): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null {
  for (const kw of keywords) {
    const lower = kw.toLowerCase();
    
    // 1. Direct ID or Name match
    const direct = document.querySelector(`input[id*="${lower}" i], select[id*="${lower}" i], textarea[id*="${lower}" i], input[name*="${lower}" i], select[name*="${lower}" i], textarea[name*="${lower}" i]`) as HTMLInputElement;
    if (direct) return direct;

    // 2. Label Text match
    const labels = Array.from(document.querySelectorAll("label"));
    for (const label of labels) {
      if (label.innerText.toLowerCase().includes(lower)) {
        if (label.htmlFor) {
          const target = document.getElementById(label.htmlFor) as HTMLInputElement;
          if (target) return target;
        }
        const child = label.querySelector("input, select, textarea") as HTMLInputElement;
        if (child) return child;
      }
    }
  }
  return null;
}

function setFieldValue(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string, logLabel: string) {
  if (!el || !value || el.value === value) return;
  
  if (el.tagName === "SELECT") {
    const sel = el as HTMLSelectElement;
    const options = Array.from(sel.options);
    const match = options.find(o => o.text.toLowerCase().includes(value.toLowerCase()) || o.value.toLowerCase().includes(value.toLowerCase()));
    if (match) {
      sel.value = match.value;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      console.log(logLabel);
    }
  } else {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    console.log(logLabel);
  }
}

function showCyberGuardToast(message: string) {
  let toast = document.getElementById("cg-ncrp-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "cg-ncrp-toast";
    toast.style.cssText = `
      position: fixed; bottom: 24px; right: 24px; z-index: 2147483647;
      background: rgba(15, 23, 42, 0.95); color: #f8fafc; padding: 12px 18px;
      border-radius: 12px; border: 1px solid #3b82f6; box-shadow: 0 10px 25px rgba(0,0,0,0.5);
      font-family: system-ui, sans-serif; font-size: 13px; font-weight: 600;
      display: flex; align-items: center; gap: 10px;
    `;
    document.body.appendChild(toast);
  }
  toast.innerHTML = `🛡️ <span>${message}</span>`;
}

// Run handoff engine safely after DOM load
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => setTimeout(runNCRPHandoffEngine, 1000));
} else {
  setTimeout(runNCRPHandoffEngine, 1000);
}
