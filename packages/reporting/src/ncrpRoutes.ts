import type { Category } from "@cyberguard/shared";

export interface NCRPRouteConfig {
  category: Category;
  ncrpCategoryName: string;
  ncrpSubCategoryDefault: string;
  portalUrl: string;
  emergencyHelpline?: string;
  description: string;
}

export const NCRP_ROUTE_POLICY: Record<string, NCRPRouteConfig> = {
  PHISHING: {
    category: "PHISHING",
    ncrpCategoryName: "Other Cyber Crime",
    ncrpSubCategoryDefault: "Website / URL / Social Media Suspect",
    portalUrl: "https://cybercrime.gov.in/",
    description: "Credential theft, fake banking portals, deceptive login pages"
  },
  FINANCIAL_FRAUD: {
    category: "FINANCIAL_FRAUD",
    ncrpCategoryName: "Financial Fraud",
    ncrpSubCategoryDefault: "Online Banking / UPI / Credit Card Fraud",
    portalUrl: "https://cybercrime.gov.in/",
    emergencyHelpline: "1930",
    description: "Unauthorized financial transactions, investment scams, deceptive payment gateways"
  },
  MALWARE: {
    category: "MALWARE",
    ncrpCategoryName: "Other Cyber Crime",
    ncrpSubCategoryDefault: "Ransomware / Malware / Hacking",
    portalUrl: "https://cybercrime.gov.in/",
    description: "Drive-by downloads, malicious executables, ransomware distribution"
  },
  ONLINE_SCAM: {
    category: "ONLINE_SCAM",
    ncrpCategoryName: "Other Cyber Crime",
    ncrpSubCategoryDefault: "E-Commerce / Lottery / Job Scam",
    portalUrl: "https://cybercrime.gov.in/",
    description: "Fake shopping portals, prize/lottery scams, bogus job offers"
  },
  UNAUTHORIZED_REDIRECT: {
    category: "UNAUTHORIZED_REDIRECT",
    ncrpCategoryName: "Report Suspect",
    ncrpSubCategoryDefault: "Suspect Website / App URL",
    portalUrl: "https://cybercrime.gov.in/",
    description: "Forced navigation hijack, malicious popups, covert domain redirects"
  },
  INAPPROPRIATE_CONTENT: {
    category: "INAPPROPRIATE_CONTENT",
    ncrpCategoryName: "Other Cyber Crime",
    ncrpSubCategoryDefault: "Unlawful Content / Explicit Material",
    portalUrl: "https://cybercrime.gov.in/",
    description: "Non-consensual explicit content or severely illegal media"
  },
  OTHER_CYBERCRIME: {
    category: "OTHER_CYBERCRIME",
    ncrpCategoryName: "Other Cyber Crime",
    ncrpSubCategoryDefault: "Cyber Bullying / Identity Theft / Other",
    portalUrl: "https://cybercrime.gov.in/",
    description: "General cybercrime incidents not falling into specific categories"
  }
};

export function getNCRPRouteForCategory(category: Category | "UNKNOWN"): NCRPRouteConfig {
  if (category === "UNKNOWN" || !NCRP_ROUTE_POLICY[category]) {
    return NCRP_ROUTE_POLICY["OTHER_CYBERCRIME"];
  }
  return NCRP_ROUTE_POLICY[category];
}
