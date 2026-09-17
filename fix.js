const fs = require('fs');
let code = fs.readFileSync('apps/web/app/admin/admin-client.tsx', 'utf8');

const topDomainsStart = "{/* Top Reported Domains */}";
let parts = code.split(topDomainsStart);
let before = parts[0];

const newTail = `          {/* Top Reported Domains */}
          <div style={{ background: "#1e293b", borderRadius: "12px", padding: "20px", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h2 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "14px" }}>Top Reported Suspicious Domains</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {domains.slice(0, 5).map((d) => (
                <div key={d.domain} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px", background: "rgba(15, 23, 42, 0.5)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#ef4444" }}>{d.domain}</div>
                    <div style={{ fontSize: "10px", color: "#64748b" }}>Incidents: {d.incidents}</div>
                  </div>
                  <span style={{ fontSize: "10px", background: "rgba(239,68,68,0.2)", color: "#ef4444", padding: "2px 6px", borderRadius: "4px", fontWeight: "700" }}>
                    FLAGGED
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      </div>
      )}
      </div>
      )}
    </div>
  );
}
`;

fs.writeFileSync('apps/web/app/admin/admin-client.tsx', before + newTail);
console.log("Fixed end block!");
