const fs = require('fs');
const path = require('path');

const wfPath = path.join(__dirname, '../n8n/workflows/cyberguard_workflow.json');
const wf = JSON.parse(fs.readFileSync(wfPath, 'utf8'));

wf.nodes.forEach(node => {
  if (node.type === 'n8n-nodes-base.code') {
    if (node.name === 'Validate Incident') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  const body = item.json.body || item.json;
  if (!body || !body.url || !body.incidentId) {
    throw new Error('Invalid Payload: Missing url or incidentId');
  }
}
return $input.all();`;
    } else if (node.name === 'Normalize Incident') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  const body = item.json.body || item.json;
  item.json.normalized = {
    domain: new URL(body.url).hostname,
    title: body.pageTitle || 'Unknown',
    text: (body.pageText || '').substring(0, 1000)
  };
}
return $input.all();`;
    } else if (node.name === 'Threat Analysis (Base)') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  const body = item.json.body || item.json;
  item.json.threat = {
    baseCategory: body.category || 'UNKNOWN',
    baseSeverity: body.severity || 'LOW',
    baseConfidence: body.confidence || 0.5
  };
}
return $input.all();`;
    } else if (node.name === 'Confidence/Severity Decision') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  let aiResult = {};
  let aiAvailable = false;
  try {
    if (item.json && item.json.response) {
      aiResult = JSON.parse(item.json.response);
      aiAvailable = true;
    }
  } catch(e) {}

  item.json.decision = {
    finalCategory: aiResult.category || item.json.threat.baseCategory,
    finalSeverity: aiResult.severity || item.json.threat.baseSeverity,
    finalConfidence: aiResult.confidence || item.json.threat.baseConfidence,
    aiReason: aiAvailable ? (aiResult.reason || 'AI Analyzed') : 'AI Analysis Skipped/Offline'
  };
  item.json.workflowStatus = 'RUNNING';
}
return $input.all();`;
    } else if (node.name === 'Reporting Channel Router (Phishing)') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  item.json.reportingChannel = {
    name: 'National Cyber Crime Reporting Portal / I4C',
    officialUrl: 'https://www.cybercrime.gov.in/',
    submissionMode: 'ASSISTED'
  };
}
return $input.all();`;
    } else if (node.name === 'Reporting Channel Router (Fraud)') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  item.json.reportingChannel = {
    name: 'RBI Sachet',
    officialUrl: 'https://sachet.rbi.org.in/',
    submissionMode: 'MANUAL'
  };
}
return $input.all();`;
    } else if (node.name === 'Reporting Channel Router (Default)') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  item.json.reportingChannel = {
    name: 'Sanchar Saathi / Chakshu',
    officialUrl: 'https://sancharsaathi.gov.in/',
    submissionMode: 'SIMULATED_DEMO'
  };
}
return $input.all();`;
    } else if (node.name === 'Evidence Handling') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  const body = item.json.body || item.json;
  item.json.evidencePackage = {
    screenshotHash: body.screenshotHash || 'N/A',
    timestamp: new Date().toISOString(),
    collectedUrl: body.url,
    storagePath: body.evidenceStoragePath || 'N/A'
  };
}
return $input.all();`;
    } else if (node.name === 'Complaint Generation') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  const body = item.json.body || item.json;
  let cStatus = 'PENDING';
  let extRef = null;

  if (item.json.reportingChannel.submissionMode === 'SIMULATED_DEMO') {
    cStatus = 'SIMULATED';
    extRef = 'SIM-' + Math.random().toString(36).substr(2, 6).toUpperCase();
  } else if (item.json.reportingChannel.submissionMode === 'ASSISTED' || item.json.reportingChannel.submissionMode === 'WEB_FORM') {
    cStatus = 'ASSISTED';
  } else if (item.json.reportingChannel.submissionMode === 'DIRECT_API') {
    cStatus = 'PENDING';
  }

  item.json.complaint = {
    externalReference: extRef,
    status: cStatus,
    payload: {
      incidentId: body.incidentId,
      url: body.url,
      domain: item.json.normalized.domain,
      category: item.json.decision.finalCategory,
      severity: item.json.decision.finalSeverity,
      confidence: item.json.decision.finalConfidence,
      description: item.json.decision.aiReason,
      evidenceHash: item.json.evidencePackage.screenshotHash,
      evidenceStoragePath: item.json.evidencePackage.storagePath || 'N/A',
      capturedAt: item.json.evidencePackage.timestamp,
      reportingChannel: item.json.reportingChannel.name,
      reportingPortalUrl: item.json.reportingChannel.officialUrl,
      submissionMode: item.json.reportingChannel.submissionMode,
      recommendedAction: 'Review and report',
      aiAnalysis: item.json.decision.aiReason
    }
  };
  item.json.workflowStatus = 'COMPLETED';
}
return $input.all();`;
    } else if (node.name === 'Persistence Formatting') {
      node.parameters.jsCode = `for (const item of $input.all()) {
  const body = item.json.body || item.json;
  item.json.callbackPayload = {
    incidentId: body.incidentId,
    workflowStatus: item.json.workflowStatus,
    category: item.json.decision.finalCategory,
    severity: item.json.decision.finalSeverity,
    confidence: item.json.decision.finalConfidence,
    reportingChannel: item.json.reportingChannel,
    submissionMode: item.json.reportingChannel.submissionMode,
    complaintStatus: item.json.complaint.status,
    externalReference: item.json.complaint.externalReference,
    evidenceHash: item.json.evidencePackage.screenshotHash,
    aiAnalysisStatus: item.json.decision.aiReason === 'AI Analysis Skipped/Offline' ? 'FAILED' : 'COMPLETED',
    errors: null
  };
}
return $input.all();`;
    }
  }
});

fs.writeFileSync(wfPath, JSON.stringify(wf, null, 2));
console.log('Successfully updated all Code nodes.');
