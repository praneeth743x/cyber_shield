# CyberGuard n8n Automation Engine - Windows Setup Guide

This guide details the steps to set up, configure, and persist the real n8n automation engine locally without Docker. The setup is configured to store all n8n data (workflows, credentials, owner account) persistently inside the `.n8n` directory in this repository.

## Prerequisites
- **Node.js**: Ensure Node.js (v18+) is installed on your Windows machine.
- **npm**: Installed alongside Node.js.

## 1. Start n8n
CyberGuard includes a custom script to launch n8n and force it to use a local directory for data persistence.
Open a new PowerShell or Command Prompt terminal in the project root and run:
```bash
npm run n8n:start
```
*Note: Leave this terminal open. It is the active automation engine.*

## 2. Open the Interface & Create Owner Account
1. Open your web browser and navigate to: **http://localhost:5678**
2. Since this is a fresh, local instance, n8n will ask you to **Set up your owner account**.
3. Fill out the email and password fields. 
   > [!NOTE]
   > This is strictly a **local** account stored in your `.n8n` folder. It is not connected to the cloud, so you do not need to use real credentials if you prefer not to.
4. Skip the onboarding questionnaires until you reach the blank workflow canvas.

## 3. Import & Activate Workflow
1. In the n8n UI, click **Workflows** on the left menu.
2. Click **Import from File** (often found in the `...` menu on the canvas or top right).
3. Select the file: `n8n/workflows/cyberguard_workflow.json` from this repository.
4. The 17-node CyberGuard automation pipeline will appear on the canvas.
5. In the top right corner, toggle the switch from Inactive to **Active**.
6. Click **Save**.

## 4. Webhook & Credential Configuration
The n8n workflow uses an authenticated webhook trigger.
- **Webhook URL**: `http://localhost:5678/webhook/cyberguard`
- **Method**: `POST`

No manual credentials need to be configured inside n8n for the webhook. However, the Next.js backend needs to know how to reach it securely.

## 5. CyberGuard Environment Variables
Ensure your `C:\Users\prane\.gemini\antigravity\scratch\cyber-shield\.env` file has the following variables configured (they should already be present):

```env
# n8n Workflow Automation Engine
N8N_WEBHOOK_URL="http://localhost:5678/webhook/cyberguard"
N8N_WEBHOOK_SECRET="cybershield-n8n-secret"

# Local AI (Ollama is called by n8n, not Next.js)
OLLAMA_BASE_URL="http://localhost:11434"
OLLAMA_MODEL="gemma3:4b"
```

## 6. Testing (E2E Verification)
CyberGuard includes a robust End-to-End diagnostic test that fires a simulated phishing incident into the Next.js API, routes it to your local n8n instance, and verifies that the database was successfully updated.

With n8n actively running in one terminal, open a **second terminal** and run the backend:
```bash
npm run dev
```

Open a **third terminal** and run the diagnostic:
```bash
npm run verify:n8n
```
The test will output `[PASS]` for all 4 stages (Reachability, Next.js, n8n Webhook, and Database Persistence).

## 7. Data Persistence
All n8n data is strictly localized. 
If you look in your project directory, you will see a hidden folder named `.n8n`. This folder contains the SQLite database with your owner account, workflow history, and configurations. It is added to `.gitignore` so your private credentials are never committed.

## 8. Stopping / Restarting n8n
- **To Stop**: Go to the terminal where `npm run n8n:start` is running and press `Ctrl + C`.
- **To Restart**: Simply run `npm run n8n:start` again. Because of the local persistence folder, your owner account and activated workflows will load instantly.

## 9. Troubleshooting
- **Address in Use (EADDRINUSE)**: If n8n fails to start because port 5678 is in use, make sure you don't have another instance of n8n running in Docker or another terminal.
- **Workflow not triggering**: Ensure you toggled the workflow to **Active** in the n8n UI. The webhook will return a 404 error to Next.js if the workflow is inactive.
- **AI Offline**: If Ollama is offline, the workflow will gracefully fall back to base-level rule detection without breaking the complaint generation pipeline.
