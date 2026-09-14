document.addEventListener("DOMContentLoaded", () => {
  const screenAuth = document.getElementById("screenAuth") as HTMLElement;
  const screenProfile = document.getElementById("screenProfile") as HTMLElement;
  const screenDashboard = document.getElementById("screenDashboard") as HTMLElement;

  const btnGoogleSignIn = document.getElementById("btnGoogleSignIn") as HTMLButtonElement;
  const btnSaveProfile = document.getElementById("btnSaveProfile") as HTMLButtonElement;

  const inputFullName = document.getElementById("inputFullName") as HTMLInputElement;
  const inputMobile = document.getElementById("inputMobile") as HTMLInputElement;
  const selectStateUT = document.getElementById("selectStateUT") as HTMLSelectElement;
  const profileErrorMsg = document.getElementById("profileErrorMsg") as HTMLElement;

  const userName = document.getElementById("userName") as HTMLElement;
  const userEmail = document.getElementById("userEmail") as HTMLElement;
  const userAvatar = document.getElementById("userAvatar") as HTMLElement;
  const reportingConfigBadge = document.getElementById("reportingConfigBadge") as HTMLElement;

  const protectionToggle = document.getElementById("protectionToggle") as HTMLInputElement;
  const statusText = document.getElementById("statusText");
  const statusDot = document.getElementById("statusDot");
  const openDashboard = document.getElementById("openDashboard");

  const BACKEND_URL = "http://localhost:3000";

  let currentUser: { email: string; name?: string; id?: string; googleId?: string } | null = null;

  function showScreen(screen: "AUTH" | "PROFILE" | "DASHBOARD") {
    if (screenAuth) screenAuth.style.display = screen === "AUTH" ? "flex" : "none";
    if (screenProfile) screenProfile.style.display = screen === "PROFILE" ? "flex" : "none";
    if (screenDashboard) screenDashboard.style.display = screen === "DASHBOARD" ? "flex" : "none";

    if (statusText && statusDot) {
      if (screen === "DASHBOARD") {
        statusText.textContent = "Protected";
        statusDot.style.backgroundColor = "#10b981";
      } else {
        statusText.textContent = "Setup Required";
        statusDot.style.backgroundColor = "#ef4444";
      }
    }
  }

  function checkState() {
    chrome.storage.local.get(["userIdentity", "userProfile", "isOnboarded"], (data) => {
      if (data.userIdentity && data.userIdentity.email) {
        currentUser = data.userIdentity;
        
        // Fetch fresh profile status from API
        fetch(`${BACKEND_URL}/api/user/profile?email=${encodeURIComponent(currentUser!.email)}`)
          .then(res => res.json())
          .then(resData => {
            if (resData.success && resData.profile && resData.profile.isOnboarded) {
              const p = resData.profile;
              chrome.storage.local.set({ userProfile: p, isOnboarded: true });
              renderDashboard(currentUser!, p);
              showScreen("DASHBOARD");
            } else {
              // Pre-fill profile fields if available
              if (resData.profile) {
                if (inputFullName && resData.profile.fullName) inputFullName.value = resData.profile.fullName;
                if (inputMobile && resData.profile.mobileNumber) inputMobile.value = resData.profile.mobileNumber;
                if (selectStateUT && resData.profile.stateUT) selectStateUT.value = resData.profile.stateUT;
              }
              showScreen("PROFILE");
            }
          })
          .catch(() => {
            // Fallback to local storage
            if (data.isOnboarded && data.userProfile) {
              renderDashboard(currentUser!, data.userProfile);
              showScreen("DASHBOARD");
            } else {
              showScreen("PROFILE");
            }
          });
      } else {
        showScreen("AUTH");
      }
    });
  }

  function renderDashboard(user: { email: string; name?: string }, profile: { fullName?: string; mobileNumber?: string; stateUT?: string }) {
    if (userName) userName.textContent = profile.fullName || user.name || "Verified User";
    if (userEmail) userEmail.textContent = user.email;
    if (userAvatar) userAvatar.textContent = (user.email.charAt(0) || "U").toUpperCase();

    if (reportingConfigBadge) {
      if (profile.fullName && profile.mobileNumber && profile.stateUT) {
        reportingConfigBadge.innerHTML = `<span>✅</span> Cybercrime Reporting: CONFIGURED`;
        reportingConfigBadge.style.color = "#10b981";
      } else {
        reportingConfigBadge.innerHTML = `<span>⚠️</span> Cybercrime Reporting: INCOMPLETE`;
        reportingConfigBadge.style.color = "#ef4444";
      }
    }
  }

  // Handle Google Sign In
  if (btnGoogleSignIn) {
    btnGoogleSignIn.addEventListener("click", () => {
      console.log("[CG-TRACE][GOOGLE_LOGIN_START]");
      
      // Since this is an unpacked extension without a fixed key, 
      // chrome.identity.getAuthToken fails with invalid_client.
      // We'll open a local web app page that handles real Google Auth and sends the token back via onMessageExternal.
      
      const extId = chrome.runtime.id;
      const authUrl = `http://localhost:3000/auth/extension-login?extId=${extId}`;
      
      chrome.tabs.create({ url: authUrl });
      
      // Poll storage to see when user is logged in
      const checkAuthInterval = setInterval(() => {
        chrome.storage.local.get(["userIdentity"], (data) => {
          if (data.userIdentity && data.userIdentity.email) {
            clearInterval(checkAuthInterval);
            currentUser = data.userIdentity;
            checkState();
          }
        });
      }, 1000);
    });
  }

  function syncUserWithBackend(user: { email: string; name?: string; googleId?: string }) {
    fetch(`${BACKEND_URL}/api/user/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(user)
    })
    .then(res => res.json())
    .then(data => {
      if (data.success && data.user) {
        currentUser = data.user;
        chrome.storage.local.set({ userIdentity: data.user });
        checkState();
      }
    })
    .catch(() => {
      currentUser = user;
      chrome.storage.local.set({ userIdentity: user });
      checkState();
    });
  }

  // Handle Profile Save
  if (btnSaveProfile) {
    btnSaveProfile.addEventListener("click", () => {
      if (profileErrorMsg) profileErrorMsg.style.display = "none";

      const fullName = inputFullName ? inputFullName.value.trim() : "";
      const mobile = inputMobile ? inputMobile.value.trim() : "";
      const stateUT = selectStateUT ? selectStateUT.value : "";

      if (!fullName) {
        showProfileError("Full Name is required.");
        return;
      }

      const cleanedMobile = mobile.replace(/\D/g, "");
      if (!cleanedMobile || !/^[6-9]\d{9}$/.test(cleanedMobile)) {
        showProfileError("Please enter a valid 10-digit Indian Mobile Number (starting with 6, 7, 8, 9).");
        return;
      }

      if (!stateUT) {
        showProfileError("Please select your State or Union Territory.");
        return;
      }

      if (!currentUser || !currentUser.email) {
        showProfileError("Authentication session expired. Please sign in with Google again.");
        showScreen("AUTH");
        return;
      }

      const profilePayload = {
        email: currentUser.email,
        fullName,
        mobileNumber: cleanedMobile,
        stateUT
      };

      fetch(`${BACKEND_URL}/api/user/profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profilePayload)
      })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.profile) {
          console.log("[CG-TRACE][REPORT_PROFILE_SAVED]", data.profile);
          chrome.storage.local.set({
            userProfile: data.profile,
            isOnboarded: true
          });
          renderDashboard(currentUser!, data.profile);
          showScreen("DASHBOARD");
        } else {
          showProfileError(data.error || "Failed to save profile.");
        }
      })
      .catch(err => {
        console.error("[CG-TRACE][PROFILE_SAVE_ERROR]", err);
        // Save locally if offline
        const localProfile = { fullName, mobileNumber: cleanedMobile, stateUT, isOnboarded: true };
        chrome.storage.local.set({ userProfile: localProfile, isOnboarded: true });
        renderDashboard(currentUser!, localProfile);
        showScreen("DASHBOARD");
      });
    });
  }

  function showProfileError(msg: string) {
    if (profileErrorMsg) {
      profileErrorMsg.textContent = msg;
      profileErrorMsg.style.display = "block";
    }
  }

  // Dashboard Stats & Toggle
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

  if (openDashboard) {
    openDashboard.addEventListener("click", () => {
      chrome.tabs.create({ url: "http://localhost:3000/admin" });
    });
  }

  // Initial onboarding check
  checkState();
});
