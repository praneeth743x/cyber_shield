import { execSync } from "node:child_process";
import { resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";

console.log("==========================================");
console.log(" CyberGuard n8n Local Integration");
console.log("==========================================\n");

const n8nFolder = resolve(process.cwd(), ".n8n");

// Ensure the local persistence directory exists
if (!existsSync(n8nFolder)) {
  console.log(`[INFO] Creating local n8n persistence directory: ${n8nFolder}`);
  mkdirSync(n8nFolder, { recursive: true });
}

console.log(`[INFO] Setting N8N_USER_FOLDER to ${n8nFolder}`);
console.log(`[INFO] Starting real n8n server on port 5678...\n`);

process.env.N8N_USER_FOLDER = n8nFolder;
// Avoid telemetry/diagnostics noise in the console for a cleaner dev experience
process.env.N8N_DIAGNOSTICS_ENABLED = "false";
// Run npx n8n synchronously, hooking stdio to the current process
try {
  execSync("npx --yes n8n@latest", { stdio: "inherit" });
} catch (err) {
  console.log("\n[WARN] n8n server stopped.");
}
