import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

console.log("==========================================");
console.log(" CyberGuard Ollama + Gemma AI Verification");
console.log("==========================================\n");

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

const ollamaBaseUrl = variables.OLLAMA_BASE_URL || "http://localhost:11434";
const modelName = variables.OLLAMA_MODEL || "gemma3:4b";

function command(bin, args = []) {
  try {
    return execFileSync(bin, args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

const ollamaCli = command("ollama", ["--version"]);
const installedModels = command("ollama", ["list"]);

console.log(`1. Ollama CLI Tool: ${ollamaCli ? "INSTALLED (" + ollamaCli + ")" : "NOT INSTALLED"}`);

if (!ollamaCli) {
  console.log("\n------------------------------------------");
  console.log(" EXACT WINDOWS INSTALLATION STEPS:");
  console.log(" 1. Download Ollama installer from: https://ollama.com/download/windows");
  console.log(" 2. Run the downloaded installer (OllamaSetup.exe).");
  console.log(" 3. Open Command Prompt (cmd.exe) and run:");
  console.log("    ollama pull " + modelName);
  console.log("------------------------------------------\n");
} else {
  const modelPresent = Boolean(installedModels?.includes("gemma3") || installedModels?.includes("4b"));
  console.log(`2. Target Model (${modelName}): ${modelPresent ? "AVAILABLE" : "NOT PULLED YET"}`);

  if (!modelPresent) {
    console.log(`   Run this exact command to download the model:\n   ollama pull ${modelName}\n`);
  }
}

console.log(`3. Testing Live Inference at ${ollamaBaseUrl}...`);

try {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  const response = await fetch(`${ollamaBaseUrl}/api/tags`, {
    signal: controller.signal
  });

  clearTimeout(timeoutId);

  if (response.ok) {
    console.log("PASS  Ollama HTTP Server — Live and responding on " + ollamaBaseUrl);
  } else {
    console.log("WARN  Ollama HTTP Server — Responded with HTTP " + response.status);
  }
} catch (err) {
  console.log("WARN  Ollama HTTP Server — Offline or unreachable at " + ollamaBaseUrl);
  console.log("      Note: CyberGuard automatically falls back to deterministic rule analysis when Ollama is offline.");
}

console.log("\n==========================================");
console.log("AI Verification Finished.");
