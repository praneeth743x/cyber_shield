const fs = require('fs');
let code = fs.readFileSync('apps/web/app/admin/admin-client.tsx', 'utf8');

// 1. Add imports
code = code.replace(
  'import { AnalyticsView } from "./AnalyticsView";',
  'import { AnalyticsView } from "./AnalyticsView";\nimport { addPortal, deletePortal, togglePortalStatus } from "./actions";'
);

// 2. Add handlers
const handlers = `
  const [newPortalName, setNewPortalName] = useState("");
  const [newPortalEmail, setNewPortalEmail] = useState("");

  const handleTogglePortal = async (id: string, currentStatus: boolean) => {
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) {
        await togglePortalStatus(data.session.access_token, id, !currentStatus);
        setPortals(portals.map(p => p.id === id ? { ...p, isActive: !currentStatus } : p));
      }
    } catch(e) { console.error(e) }
  };

  const handleDeletePortal = async (id: string) => {
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) {
        await deletePortal(data.session.access_token, id);
        setPortals(portals.filter(p => p.id !== id));
      }
    } catch(e) { console.error(e) }
  };

  const handleAddPortal = async () => {
    if (!newPortalName || !newPortalEmail) return;
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (data.session) {
        await addPortal(data.session.access_token, newPortalName, "https://" + newPortalName.toLowerCase().replace(/ /g, "") + ".gov", newPortalEmail, "EMAIL", ["PHISHING", "MALWARE"]);
        window.location.reload();
      }
    } catch(e) { console.error(e) }
  };

  // Compute filtered incidents
  const filteredIncidents = incidents.filter(inc => {
    if (activeTab === "ALL" || activeTab === "PORTALS") return true;
    if (activeTab === "HIGH_RISK") return inc.severity === "HIGH" || inc.severity === "CRITICAL";
    if (activeTab === "REPORTED") return inc.status === "REPORTED";
    return true;
  });
`;

code = code.replace(
  'const [isRefreshing, setIsRefreshing] = useState(false);',
  'const [isRefreshing, setIsRefreshing] = useState(false);\n' + handlers
);

// 3. Replace mapping incidents.slice(0, 10).map -> filteredIncidents.slice(0, 10).map
code = code.replace('incidents.slice(0, 10).map((inc)', 'filteredIncidents.slice(0, 10).map((inc)');

// 4. Wrap the Main Content Grid with activeTab check
const mainContentGridStart = '{/* Main Content Grid */}';
const newMainContentGrid = `
{activeTab === "PORTALS" ? (
  <div style={{ background: "#1e293b", borderRadius: "12px", padding: "32px", border: "1px solid rgba(255,255,255,0.08)" }}>
    <h2 style={{ fontSize: "24px", fontWeight: "700", marginBottom: "32px", color: "#e2e8f0" }}>Manage Reporting Channels</h2>
    
    <div style={{ display: "grid", gap: "16px", marginBottom: "40px" }}>
      {portals.map((portal) => (
        <div key={portal.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(255,255,255,0.03)", padding: "20px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.05)" }}>
          <div>
            <div style={{ fontSize: "16px", fontWeight: "600", color: "#f8fafc" }}>{portal.name}</div>
            <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "4px" }}>{portal.contactEmail || "No Email"} • {portal.supportedCategories?.join(", ") || "All Categories"}</div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <button 
              onClick={() => handleTogglePortal(portal.id, portal.isActive)}
              style={{ background: portal.isActive ? "rgba(16, 185, 129, 0.2)" : "rgba(255,255,255,0.1)", color: portal.isActive ? "#10b981" : "#94a3b8", border: "none", padding: "8px 16px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
            >
              {portal.isActive ? "Active" : "Inactive"}
            </button>
            <button 
              onClick={() => handleDeletePortal(portal.id)}
              style={{ background: "rgba(239, 68, 68, 0.2)", color: "#ef4444", border: "none", padding: "8px 16px", borderRadius: "6px", cursor: "pointer", fontWeight: "600" }}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>

    <div style={{ background: "rgba(0,0,0,0.2)", padding: "24px", borderRadius: "12px", border: "1px dashed rgba(255,255,255,0.1)" }}>
      <h3 style={{ fontSize: "16px", fontWeight: "600", marginBottom: "16px", color: "#e2e8f0" }}>Register New Agency Portal</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px", alignItems: "end" }}>
        <div>
          <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Agency Name</label>
          <input value={newPortalName} onChange={e => setNewPortalName(e.target.value)} style={{ width: "100%", background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", padding: "12px", borderRadius: "8px", color: "#fff" }} placeholder="e.g. Cyber Crime Unit" />
        </div>
        <div>
          <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "8px" }}>Official Email</label>
          <input value={newPortalEmail} onChange={e => setNewPortalEmail(e.target.value)} style={{ width: "100%", background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", padding: "12px", borderRadius: "8px", color: "#fff" }} placeholder="e.g. report@police.gov" />
        </div>
        <div>
          <button onClick={handleAddPortal} style={{ width: "100%", background: "#3b82f6", color: "#fff", border: "none", padding: "12px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>Add Portal</button>
        </div>
      </div>
    </div>
  </div>
) : (
  <div style={{ display: "contents" }}>
  {/* Main Content Grid */}
`;
code = code.replace(mainContentGridStart, newMainContentGrid);

// 5. Wrap the end of the return statement
// Replace the last closing div of the else branch
const targetEnding = "          </div>\\n        </div>\\n        </div>\\n      </div>\\n    );\\n  }";
const regexTargetEnding = /<\/div>\s*<\/div>\s*<\/div>\s*<\/div>\s*\);\s*\}/s;
const newEnding = "          </div>\n        </div>\n        </div>\n      </div>\n      )}\n    </div>\n  );\n}";
code = code.replace(regexTargetEnding, newEnding);

fs.writeFileSync('apps/web/app/admin/admin-client.tsx', code);
console.log("Successfully modified admin-client.tsx");
