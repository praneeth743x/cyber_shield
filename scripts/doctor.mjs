import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";

const source = existsSync(".env") ? await readFile(".env", "utf8") : "";
const variables = Object.fromEntries(
  source
    .split(/\r?\n/)
    .filter((line) => line.includes("=") && !line.startsWith("#"))
    .map((line) => {
      const [key, ...rest] = line.split("=");
      return [key, rest.join("=").replace(/^"|"$/g, "")];
    })
);

let failures = 0;

function command(bin, args = []) {
  try {
    return execFileSync(process.platform === "win32" && bin === "npm" ? "npm.cmd" : bin, args, {
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8"
    }).trim();
  } catch {
    return null;
  }
}

function check(name, ok, detail, required = true) {
  const badge = ok ? "PASS" : required ? "FAIL" : "WARN";
  console.log(`${badge}  ${name} — ${detail}`);
  if (!ok && required) failures++;
}

console.log("==========================================");
console.log(" CyberGuard Doctor Diagnostic System");
console.log("==========================================\n");

const node = process.version;
const npm = command("npm", ["--version"]) ?? (existsSync("node_modules") ? "available via workspace" : null);
const git = command("git", ["--version"]);
const ollama = command("ollama", ["--version"]);
const models = command("ollama", ["list"]);

check("Node.js Runtime", Boolean(node), node ?? "Install Node.js 20+");
check("npm Package Manager", Boolean(npm), npm ?? "Installed with Node.js");
check("Git Repository Tools", Boolean(git), git ?? "Git CLI installed");
check(".env Environment File", existsSync(".env"), existsSync(".env") ? "found" : "Copy .env.example to .env");
check("Supabase DATABASE_URL", Boolean(variables.DATABASE_URL), variables.DATABASE_URL ? "configured" : "Set DATABASE_URL in .env");
check("Prisma Client Generated", existsSync("node_modules/@prisma/client") || existsSync("packages/database/node_modules/@prisma/client"), "Prisma Client compiled");
check("Extension Manifest", existsSync("apps/extension/manifest.json"), "apps/extension/manifest.json present");
check("Extension Build Dist", existsSync("apps/extension/dist/manifest.json"), existsSync("apps/extension/dist/manifest.json") ? "compiled in dist/" : "Run: npm run extension:build");
check("Google OAuth Env", Boolean(variables.GOOGLE_CLIENT_ID && variables.GOOGLE_CLIENT_SECRET), variables.GOOGLE_CLIENT_ID ? "configured" : "Optional until Google login is configured", false);
check("Ollama AI Service", Boolean(ollama), ollama ?? "Optional: install Ollama for local AI analysis", false);
check("Gemma 3 4B Model", Boolean(models?.includes("gemma3:4b")), models?.includes("gemma3:4b") ? "gemma3:4b model present" : "Optional: run 'ollama pull gemma3:4b'", false);

console.log("\n==========================================");
if (failures) {
  console.log(`Diagnostic completed with ${failures} failure(s). Fix issues above and rerun.`);
  process.exitCode = 1;
} else {
  console.log("All required CyberGuard system checks PASSED!");
}
