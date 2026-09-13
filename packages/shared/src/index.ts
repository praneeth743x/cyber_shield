import { z } from "zod";
export const categories = ["PHISHING","MALWARE","ONLINE_SCAM","FINANCIAL_FRAUD","BETTING_GAMBLING","UNAUTHORIZED_REDIRECT","INAPPROPRIATE_CONTENT","OTHER_CYBERCRIME"] as const;
export const severities = ["LOW","MEDIUM","HIGH","CRITICAL"] as const;
export type Category = typeof categories[number]; export type Severity = typeof severities[number];
export const incidentInput = z.object({url:z.string().url().max(2048),pageTitle:z.string().max(300).default(""),pageText:z.string().max(20000).default(""),redirectCount:z.number().int().min(0).max(50).default(0),screenshot:z.string().max(8_000_000).optional()});
export type DetectionResult={isSuspicious:boolean;category:Category;confidence:number;severity:Severity;reasons:string[];indicators:string[];recommendedAction:"MONITOR"|"WARN"|"REPORT"};
