// CyberShield Main-World Navigation & API Instrumentation
// Runs in the webpage execution context (world: "MAIN") at document_start

(function () {
  if ((window as any).__CYBERSHIELD_INTERCEPTOR_LOADED__) return;
  (window as any).__CYBERSHIELD_INTERCEPTOR_LOADED__ = true;

  const MESSAGE_SOURCE = "CYBERSHIELD_MAIN_WORLD";

  function notifyExtension(type: string, payload: any) {
    try {
      window.postMessage(
        {
          source: MESSAGE_SOURCE,
          type,
          payload,
          timestamp: Date.now()
        },
        "*"
      );
    } catch {}
  }

  function isLockActive(): boolean {
    try {
      return document.documentElement.getAttribute("data-cg-page-lock") === "active" ||
             document.documentElement.getAttribute("data-cg-ui-interacting") === "true";
    } catch {
      return false;
    }
  }

  // Priority capture-phase listener installed at document_start (index 0)
  const PRIORITY_INTERACTION_EVENTS = ['pointerdown', 'mousedown', 'click', 'pointerup', 'mouseup', 'auxclick', 'touchstart', 'touchend'];
  PRIORITY_INTERACTION_EVENTS.forEach((type) => {
    const priorityCapture = (e: Event) => {
      let isCgEvent = false;
      if (e && (e as any).composedPath) {
        try {
          const path = (e as any).composedPath();
          if (Array.isArray(path)) {
            for (const n of path) {
              const id = n?.id || "";
              const cls = typeof n?.className === "string" ? n.className : "";
              if (
                id === "cyberguard-root" ||
                id === "cyberguard-safety-bar-host" ||
                id === "cyberguard-page-lock" ||
                id === "cyberguard-safety-bar-root" ||
                id.startsWith("cg-") ||
                cls.includes("cg-") ||
                cls.includes("cyberguard")
              ) {
                isCgEvent = true;
                break;
              }
            }
          }
        } catch {}
      }

      if (isCgEvent) {
        // Allow CyberGuard UI events to pass through to CyberGuard controls
        return;
      }

      if (document.documentElement.getAttribute("data-cg-page-lock") === "active") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
    };

    try {
      window.addEventListener(type, priorityCapture, { capture: true, passive: false });
      document.addEventListener(type, priorityCapture, { capture: true, passive: false });
      if (document.documentElement) {
        document.documentElement.addEventListener(type, priorityCapture, { capture: true, passive: false });
      }
    } catch {}
  });

  // 1. Instrument window.open
  const origOpen = window.open;
  window.open = function (url?: string | URL, target?: string, features?: string): WindowProxy | null {
    const targetUrl = url ? String(url) : "";
    if (isLockActive()) {
      console.warn("[CyberShield] Blocked hostile window.open attempt during page lock / CyberGuard interaction:", targetUrl);
      notifyExtension("BLOCKED_HOSTILE_NAVIGATION", { intent: "window_open", targetUrl });
      return null;
    }

    notifyExtension("NAV_INTENT", {
      intent: "window_open",
      targetUrl,
      targetWindow: target || "_blank",
      features: features || ""
    });

    return origOpen.call(this, url as any, target as any, features as any);
  };

  // 2. Instrument location.assign and location.replace
  try {
    const origAssign = window.location.assign;
    if (typeof origAssign === "function") {
      window.location.assign = function (url: string | URL) {
        const targetUrl = String(url);
        if (isLockActive()) {
          console.warn("[CyberShield] Blocked hostile location.assign attempt during page lock / CyberGuard interaction:", targetUrl);
          notifyExtension("BLOCKED_HOSTILE_NAVIGATION", { intent: "location_assign", targetUrl });
          return;
        }
        notifyExtension("NAV_INTENT", {
          intent: "location_assign",
          targetUrl
        });
        return origAssign.call(this, url);
      };
    }
  } catch {}

  try {
    const origReplace = window.location.replace;
    if (typeof origReplace === "function") {
      window.location.replace = function (url: string | URL) {
        const targetUrl = String(url);
        if (isLockActive()) {
          console.warn("[CyberShield] Blocked hostile location.replace attempt during page lock / CyberGuard interaction:", targetUrl);
          notifyExtension("BLOCKED_HOSTILE_NAVIGATION", { intent: "location_replace", targetUrl });
          return;
        }
        notifyExtension("NAV_INTENT", {
          intent: "location_replace",
          targetUrl
        });
        return origReplace.call(this, url);
      };
    }
  } catch {}

  // 3. Instrument history.pushState & replaceState
  try {
    const origPushState = history.pushState;
    history.pushState = function (data: any, unused: string, url?: string | URL | null) {
      if (url) {
        notifyExtension("NAV_INTENT", {
          intent: "history_pushState",
          targetUrl: String(url)
        });
      }
      return origPushState.apply(this, arguments as any);
    };

    const origReplaceState = history.replaceState;
    history.replaceState = function (data: any, unused: string, url?: string | URL | null) {
      if (url) {
        notifyExtension("NAV_INTENT", {
          intent: "history_replaceState",
          targetUrl: String(url)
        });
      }
      return origReplaceState.apply(this, arguments as any);
    };
  } catch {}

  // 4. Instrument HTMLFormElement.prototype.submit
  try {
    const origSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () {
      notifyExtension("NAV_INTENT", {
        intent: "form_submit",
        targetUrl: this.action || window.location.href,
        method: this.method || "GET"
      });
      return origSubmit.apply(this, arguments as any);
    };
  } catch {}

  // 5. Track dynamic click handler registration & disarm during lock/UI interaction
  try {
    const origAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) {
      if (type === "click" && this instanceof Element) {
        try {
          this.setAttribute("data-cg-has-js-click", "true");
        } catch {}
      }

      if (
        (type === "click" || type === "pointerdown" || type === "mousedown" || type === "mouseup") &&
        typeof listener === "function"
      ) {
        const wrappedListener = function (this: any, event: Event) {
          if (isLockActive()) {
            return;
          }
          return (listener as Function).apply(this, arguments as any);
        };
        return origAddEventListener.call(this, type, wrappedListener, options as any);
      }

      return origAddEventListener.call(this, type, listener, options as any);
    };
  } catch {}

  // 6. Detect Obfuscated URL patterns (e.g. window.atob)
  try {
    const origAtob = window.atob;
    window.atob = function (data: string): string {
      const decoded = origAtob.call(this, data);
      if (typeof decoded === "string" && (decoded.includes("http://") || decoded.includes("https://") || decoded.startsWith("//"))) {
        notifyExtension("DYNAMIC_JS_DETECTED", {
          pattern: "atob_url",
          encoded: data,
          decoded
        });
      }
      return decoded;
    };
  } catch {}

  // 7. Instrument window.fetch & XMLHttpRequest for network visibility in active tab
  try {
    const origFetch = window.fetch;
    window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      try {
        const targetUrl = typeof input === "string" ? input : (input instanceof Request ? input.url : String(input));
        notifyExtension("NETWORK_ACTIVITY", {
          type: "fetch",
          url: targetUrl,
          method: init?.method || "GET"
        });
      } catch {}
      return origFetch.apply(this, arguments as any);
    };
  } catch {}

  try {
    const origXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method: string, url: string | URL): void {
      try {
        notifyExtension("NETWORK_ACTIVITY", {
          type: "xhr",
          url: String(url),
          method
        });
      } catch {}
      return origXhrOpen.apply(this, arguments as any);
    };
  } catch {}

  // 8. Instrument document.createElement for dynamic script and iframe injection
  try {
    const origCreateElement = document.createElement;
    document.createElement = function (tagName: string, options?: ElementCreationOptions): HTMLElement {
      const el = origCreateElement.call(this, tagName, options);
      const lowerTag = (tagName || "").toLowerCase();
      if (lowerTag === "script" || lowerTag === "iframe") {
        notifyExtension("DYNAMIC_ELEMENT_CREATED", {
          tag: lowerTag
        });
      }
      return el;
    };
  } catch {}

  // 9. Instrument console.error and window error events for security diagnostics
  try {
    const origConsoleError = console.error;
    console.error = function (...args: any[]) {
      try {
        const errorSummary = args.map(a => (typeof a === "object" ? (a?.message || a?.name || "Error") : String(a))).join(" ").slice(0, 300);
        if (errorSummary.includes("CSP") || errorSummary.includes("refused") || errorSummary.includes("blocked") || errorSummary.includes("SecurityError") || errorSummary.includes("threat") || errorSummary.includes("redirect")) {
          notifyExtension("CONSOLE_ERROR", {
            type: "security_console_error",
            summary: errorSummary
          });
        }
      } catch {}
      return origConsoleError.apply(this, args);
    };

    window.addEventListener("error", (e) => {
      try {
        const msg = String(e.message || "");
        if (msg.includes("Script error") || msg.includes("SecurityError") || msg.includes("blocked")) {
          notifyExtension("CONSOLE_ERROR", {
            type: "runtime_error",
            summary: msg.slice(0, 300),
            filename: e.filename
          });
        }
      } catch {}
    }, true);
  } catch {}

  console.log("[CyberShield] Main-world navigation, network & runtime instrumentation active.");
})();
