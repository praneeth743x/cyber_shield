export * from "./ncrpRoutes";
export * from "./reportabilityEngine";
export * from "./ncrpAutomator";

import type { Category, ReportingChannel } from "@cyberguard/shared";

export const REPORTING_CHANNELS: ReportingChannel[] = [
  {
    name: "National Cyber Crime Reporting Portal / I4C",
    officialUrl: "https://www.cybercrime.gov.in/",
    description: "Official Indian National Cyber Crime Reporting Portal managed by I4C MHA",
    supportedCategories: ["PHISHING", "MALWARE", "ONLINE_SCAM", "FINANCIAL_FRAUD", "INAPPROPRIATE_CONTENT", "OTHER_CYBERCRIME"],
    submissionMode: "ASSISTED",
    isAutomatable: true,
    requiresAuthentication: true
  },
  {
    name: "Sanchar Saathi / Chakshu",
    officialUrl: "https://sancharsaathi.gov.in/",
    description: "Department of Telecommunications portal for reporting suspected fraud & spam communications",
    supportedCategories: ["PHISHING", "ONLINE_SCAM", "UNAUTHORIZED_REDIRECT"],
    submissionMode: "ASSISTED",
    isAutomatable: true,
    requiresAuthentication: true
  },
  {
    name: "RBI Sachet",
    officialUrl: "https://sachet.rbi.org.in/",
    description: "Reserve Bank of India portal for reporting illegal deposit taking & financial scams",
    supportedCategories: ["FINANCIAL_FRAUD", "ONLINE_SCAM"],
    submissionMode: "MANUAL",
    isAutomatable: false,
    requiresAuthentication: true
  }
];

export function getChannelsForCategory(category: Category): ReportingChannel[] {
  return REPORTING_CHANNELS.filter(ch => ch.supportedCategories.includes(category));
}

export function selectPrimaryReportingChannel(category: Category): ReportingChannel {
  const matching = getChannelsForCategory(category);
  if (matching.length > 0) {
    return matching[0];
  }
  return REPORTING_CHANNELS[0];
}
