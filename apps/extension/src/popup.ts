document.addEventListener("DOMContentLoaded", () => {
  const screenSetupRequired = document.getElementById("screenSetupRequired") as HTMLElement;
  const screenDashboard = document.getElementById("screenDashboard") as HTMLElement;

  const statusText = document.getElementById("statusText") as HTMLElement;
  const statusDot = document.getElementById("statusDot") as HTMLElement;
  const statusPill = document.getElementById("statusPill") as HTMLElement;

  const btnStartSetup = document.getElementById("btnStartSetup") as HTMLButtonElement;
  const btnUpdateProfile = document.getElementById("btnUpdateProfile") as HTMLButtonElement;

  const userName = document.getElementById("userName") as HTMLElement;
  const userEmail = document.getElementById("userEmail") as HTMLElement;
  const userAvatar = document.getElementById("userAvatar") as HTMLElement;
  const reportingConfigBadge = document.getElementById("reportingConfigBadge") as HTMLElement;
  const protectionToggle = document.getElementById("protectionToggle") as HTMLInputElement;

  const BACKEND_URL = "https://cyber-shield-web-seven.vercel.app";

  function checkState() {
    chrome.storage.local.get(["userIdentity", "userProfile", "isOnboarded"], (data) => {
      const isComplete = !!(data.isOnboarded && data.userIdentity && data.userIdentity.email);

      if (isComplete) {
        renderDashboard(data.userIdentity, data.userProfile || {});
      } else {
        // Query live backend for session by extension ID
        const extId = chrome.runtime.id;
        fetch(`${BACKEND_URL}/api/user/extension-session?extId=${extId}`)
          .then(res => res.json())
          .then(resData => {
            if (resData.success && resData.isOnboarded && resData.user) {
              chrome.storage.local.set({
                userIdentity: resData.user,
                userProfile: resData.profile,
                isOnboarded: true,
                isGmailAuthorized: true
              }, () => {
                renderDashboard(resData.user, resData.profile);
              });
            } else {
              showSetupRequired();
            }
          })
          .catch(() => showSetupRequired());
      }
    });
  }

  function renderDashboard(user: any, profile: any) {
    if (screenSetupRequired) screenSetupRequired.style.display = "none";
    if (screenDashboard) screenDashboard.style.display = "flex";

    const isProfileConfigured = !!(profile.fullName && profile.mobileNumber && profile.stateUT);

    if (isProfileConfigured) {
      if (statusText) statusText.textContent = "Protected";
      if (statusDot) statusDot.style.backgroundColor = "#10b981";
      if (statusPill) {
        statusPill.style.background = "rgba(16, 185, 129, 0.15)";
        statusPill.style.color = "#10b981";
        statusPill.style.borderColor = "rgba(16, 185, 129, 0.3)";
      }
    } else {
      if (statusText) statusText.textContent = "Profile Required";
      if (statusDot) statusDot.style.backgroundColor = "#f59e0b";
      if (statusPill) {
        statusPill.style.background = "rgba(245, 158, 11, 0.15)";
        statusPill.style.color = "#f59e0b";
        statusPill.style.borderColor = "rgba(245, 158, 11, 0.3)";
      }
    }

    if (userName) userName.textContent = profile.fullName || user.name || "Verified Citizen";
    if (userEmail) userEmail.textContent = user.email;
    if (userAvatar) userAvatar.textContent = ((profile.fullName || user.email || "U").charAt(0)).toUpperCase();

    if (reportingConfigBadge) {
      if (isProfileConfigured) {
        reportingConfigBadge.innerHTML = `✅ NCRP Profile: CONFIGURED`;
        reportingConfigBadge.style.color = "#10b981";
      } else {
        reportingConfigBadge.innerHTML = `⚠️ NCRP Profile: INCOMPLETE`;
        reportingConfigBadge.style.color = "#f59e0b";
      }
    }
  }

  function showSetupRequired() {
    if (screenSetupRequired) screenSetupRequired.style.display = "flex";
    if (screenDashboard) screenDashboard.style.display = "none";

    if (statusText) statusText.textContent = "Setup Required";
    if (statusDot) statusDot.style.backgroundColor = "#ef4444";
    if (statusPill) {
      statusPill.style.background = "rgba(239, 68, 68, 0.15)";
      statusPill.style.color = "#ef4444";
      statusPill.style.borderColor = "rgba(239, 68, 68, 0.3)";
    }
  }

  function launchSetupPage() {
    const extId = chrome.runtime.id;
    const authUrl = `${BACKEND_URL}/auth/extension-login?extId=${extId}`;
    
    // Open sleek 480x640 popup window for Google Authentication & Citizen Profile Setup
    chrome.windows.create({
      url: authUrl,
      type: "popup",
      width: 480,
      height: 640
    });

    if (statusText) statusText.textContent = "Authenticating...";

    // Poll backend extension-session API & local storage until setup completes
    const checkInterval = setInterval(() => {
      chrome.storage.local.get(["isOnboarded"], (data) => {
        if (data.isOnboarded) {
          clearInterval(checkInterval);
          checkState();
        } else {
          fetch(`${BACKEND_URL}/api/user/extension-session?extId=${extId}`)
            .then(res => res.json())
            .then(resData => {
              if (resData.success && resData.isOnboarded) {
                clearInterval(checkInterval);
                chrome.storage.local.set({
                  userIdentity: resData.user,
                  userProfile: resData.profile,
                  isOnboarded: true,
                  isGmailAuthorized: true
                }, () => {
                  checkState();
                });
              }
            })
            .catch(() => {});
        }
      });
    }, 1000);
  }

  if (btnStartSetup) btnStartSetup.addEventListener("click", launchSetupPage);
  if (btnUpdateProfile) btnUpdateProfile.addEventListener("click", launchSetupPage);

  // Stats & Toggle
  chrome.storage.local.get(["monitoringEnabled", "scannedCount", "threatsCount"], (data) => {
    const isEnabled = data.monitoringEnabled !== false;
    if (protectionToggle) protectionToggle.checked = isEnabled;

    if (data.scannedCount !== undefined) {
      const scannedEl = document.getElementById("statScanned");
      if (scannedEl) scannedEl.textContent = String(data.scannedCount);
    }
    if (data.threatsCount !== undefined) {
      const threatsEl = document.getElementById("statThreats");
      if (threatsEl) threatsEl.textContent = String(data.threatsCount);
    }
  });

  if (protectionToggle) {
    protectionToggle.addEventListener("change", () => {
      const isEnabled = protectionToggle.checked;
      chrome.storage.local.set({ monitoringEnabled: isEnabled });
      chrome.runtime.sendMessage({ type: "TOGGLE_MONITORING", enabled: isEnabled });
    });
  }

  // Initial check
  checkState();
});
