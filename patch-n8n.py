import json

with open('n8n/workflows/cyberguard_workflow.json', 'r', encoding='utf-8') as f:
    wf = json.load(f)

# Find the Ollama node
nodes = wf['nodes']
ollama_node = None
for n in nodes:
    if n['name'] == 'AI Analysis (Ollama)':
        ollama_node = n
        break

if ollama_node:
    # Rename to LLaVA
    ollama_node['name'] = 'Vision Analysis (LLaVA)'
    ollama_node['parameters']['bodyParameters']['parameters'][0]['value'] = 'llava'
    ollama_node['position'] = [800, 400]
    # LLaVA prompt
    ollama_node['parameters']['bodyParameters']['parameters'][1]['value'] = "={{ 'Analyze this website screenshot for cyber threats. Does it look like a fake login page, deceptive warning, scam, or illegal gambling site? Return JSON with category, severity (LOW/MEDIUM/HIGH/CRITICAL), confidence (0.0-1.0), and reason.' }}"

# Add Gemma3 node
gemma3_node = {
    "parameters": {
    "method": "POST",
    "url": "http://127.0.0.1:11434/api/generate",
    "sendBody": True,
    "bodyParameters": {
        "parameters": [
        {
            "name": "model",
            "value": "gemma3:4b"
        },
        {
            "name": "prompt",
            "value": "={{ 'Analyze this web text for cyber threats:\\nURL: ' + $json.body.url + ($json.body.session ? '\\nSession Timeline: ' + JSON.stringify($json.body.session.events) : '') + '\\nText: ' + $json.normalized.text + '\\nReturn JSON with category, severity (LOW/MEDIUM/HIGH/CRITICAL), confidence (0.0-1.0), and reason.' }}"
        },
        {
            "name": "stream",
            "value": "={{false}}"
        }
        ]
    },
    "options": {
        "timeout": 120000
    }
    },
    "name": "Text Analysis (Gemma3)",
    "type": "n8n-nodes-base.httpRequest",
    "typeVersion": 3,
    "position": [
        800,
        200
    ],
    "onError": "continueErrorOutput"
}

nodes.append(gemma3_node)

# Merge Node before Decision
merge_node = {
    "parameters": {
        "mode": "combine",
        "combinationMode": "multiplex"
    },
    "name": "Merge AI",
    "type": "n8n-nodes-base.merge",
    "typeVersion": 2,
    "position": [
        950,
        300
    ]
}
nodes.append(merge_node)

# Update Correlation Engine
for n in nodes:
    if n['name'] == 'Confidence/Severity Decision':
        n['position'] = [1100, 300]
        n['parameters']['jsCode'] = """for (let i=0; i<$input.all().length; i++) {
  const item = $input.all()[i];
  
  let gemmaResult = {};
  let llavaResult = {};
  let rawGemma = '';
  let rawLlava = '';
  
  try {
    const threatItem = $items("Threat Analysis (Base)")[i];
    const normalizedItem = $items("Normalize Incident")[i];
    const webhookItem = $items("Webhook (Receive Incident)")[i];
    item.json.threat = threatItem.json.threat;
    item.json.normalized = normalizedItem.json.normalized;
    item.json.body = webhookItem.json.body || webhookItem.json;
  } catch(e) {}

  // Parse Gemma3
  try {
    const gemmaItem = $items("Text Analysis (Gemma3)")[i];
    if (gemmaItem && gemmaItem.json && gemmaItem.json.response) {
      rawGemma = gemmaItem.json.response;
      const match = rawGemma.match(/\\{.*\\}/s);
      if (match) gemmaResult = JSON.parse(match[0]);
    }
  } catch(e) {}

  // Parse LLaVA
  try {
    const llavaItem = $items("Vision Analysis (LLaVA)")[i];
    if (llavaItem && llavaItem.json && llavaItem.json.response) {
      rawLlava = llavaItem.json.response;
      const match = rawLlava.match(/\\{.*\\}/s);
      if (match) llavaResult = JSON.parse(match[0]);
    }
  } catch(e) {}

  console.log('[LLAVA_VISION_COMPLETE] responseReceived=' + !!llavaResult.category);

  // Correlation Engine
  let finalCategory = item.json.threat ? item.json.threat.baseCategory : 'UNKNOWN';
  let finalSeverity = item.json.threat ? item.json.threat.baseSeverity : 'LOW';
  let finalConfidence = item.json.threat ? item.json.threat.baseConfidence : 0.5;
  let signals = item.json.body.signals || [];
  
  const aiCategories = [];
  if (gemmaResult.category) aiCategories.push(gemmaResult.category);
  if (llavaResult.category) aiCategories.push(llavaResult.category);
  
  let aiReason = '';
  if (gemmaResult.reason) aiReason += 'Text AI: ' + gemmaResult.reason + ' ';
  if (llavaResult.reason) aiReason += 'Vision AI: ' + llavaResult.reason;

  if (gemmaResult.severity === 'HIGH' || llavaResult.severity === 'HIGH' || gemmaResult.severity === 'CRITICAL' || llavaResult.severity === 'CRITICAL') {
      finalSeverity = 'HIGH';
      if (llavaResult.category && llavaResult.category !== 'SAFE') {
         finalCategory = llavaResult.category;
      } else if (gemmaResult.category && gemmaResult.category !== 'SAFE') {
         finalCategory = gemmaResult.category;
      }
      finalConfidence = Math.min(1.0, finalConfidence + 0.3);
  }

  // Ensure AI doesn't erase strong FAST PATH signals
  if (item.json.threat && item.json.threat.baseSeverity === 'HIGH') {
      finalSeverity = 'HIGH'; // Restore
  }

  item.json.decision = {
    finalCategory,
    finalSeverity,
    finalConfidence,
    aiReason: aiReason || 'AI Analysis Skipped/Offline',
    aiAssessment: { gemma: gemmaResult, llava: llavaResult }
  };
  item.json.workflowStatus = 'RUNNING';
  item.json.aiAnalysisStatus = (gemmaResult.category || llavaResult.category) ? 'COMPLETED' : 'UNAVAILABLE';
}
return $input.all();"""

# Update Connections
conns = wf['connections']
if 'AI Analysis (Ollama)' in conns:
    del conns['AI Analysis (Ollama)']

if 'Threat Analysis (Base)' in conns:
    conns['Threat Analysis (Base)'] = {
        "main": [
            [
                {
                    "node": "Text Analysis (Gemma3)",
                    "type": "main",
                    "index": 0
                }
            ],
            [
                {
                    "node": "Vision Analysis (LLaVA)",
                    "type": "main",
                    "index": 0
                }
            ]
        ]
    }

conns['Text Analysis (Gemma3)'] = {
    "main": [
        [
            {
                "node": "Merge AI",
                "type": "main",
                "index": 0
            }
        ]
    ]
}

conns['Vision Analysis (LLaVA)'] = {
    "main": [
        [
            {
                "node": "Merge AI",
                "type": "main",
                "index": 0
            }
        ]
    ]
}

conns['Merge AI'] = {
    "main": [
        [
            {
                "node": "Confidence/Severity Decision",
                "type": "main",
                "index": 0
            }
        ]
    ]
}

with open('n8n/workflows/cyberguard_workflow.json', 'w', encoding='utf-8') as f:
    json.dump(wf, f, indent=2)
