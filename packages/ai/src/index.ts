import { aiAnalysisSchema, type AIAnalysisResult, type Category, type Severity } from "@cyberguard/shared";

export interface AIAnalysisRequest {
  url: string;
  domain: string;
  pageTitle: string;
  pageText: string;
  redirectCount?: number;
  detectionCategory?: Category;
  detectionSeverity?: Severity;
}

export interface AIAnalysisResponse {
  status: "COMPLETED" | "UNAVAILABLE" | "FAILED";
  result?: AIAnalysisResult;
  error?: string;
}

export async function analyzeWithOllama(request: AIAnalysisRequest): Promise<AIAnalysisResponse> {
  const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
  const modelName = process.env.OLLAMA_MODEL || "gemma3:4b";

  const prompt = `You are CyberGuard Security AI Analyzer.
Analyze the following web page content for security threats (Phishing, Malware, Scams, Fraud, Gambling, Unauthorized Redirects, Inappropriate Content).

Page URL: ${request.url}
Domain: ${request.domain}
Page Title: ${request.pageTitle}
Redirects: ${request.redirectCount ?? 0}
Page Content Preview: ${request.pageText.slice(0, 1500)}

Respond strictly in valid JSON matching this exact structure:
{
  "isSuspicious": boolean,
  "category": "PHISHING" | "MALWARE" | "ONLINE_SCAM" | "FINANCIAL_FRAUD" | "BETTING_GAMBLING" | "UNAUTHORIZED_REDIRECT" | "INAPPROPRIATE_CONTENT" | "OTHER_CYBERCRIME",
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "confidence": number between 0.0 and 1.0,
  "reason": "Detailed concise explanation of detected indicators",
  "indicators": ["indicator1", "indicator2"],
  "recommendedAction": "MONITOR" | "WARN" | "REPORT"
}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000); // 6s timeout

    const response = await fetch(`${ollamaBaseUrl}/api/generate`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "Bypass-Tunnel-Reminder": "true"
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: modelName,
        prompt,
        stream: false,
        format: "json"
      })
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return {
        status: "UNAVAILABLE",
        error: `Ollama endpoint returned HTTP ${response.status}`
      };
    }

    const data = await response.json();
    const rawText = data.response;
    const parsedJson = JSON.parse(rawText);
    const validatedResult = aiAnalysisSchema.parse(parsedJson);

    return {
      status: "COMPLETED",
      result: validatedResult
    };
  } catch (err: any) {
    return {
      status: "UNAVAILABLE",
      error: err.name === "AbortError" ? "Ollama request timed out" : (err.message || "Ollama server unreachable")
    };
  }
}
