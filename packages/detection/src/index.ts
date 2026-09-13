import type { Category, DetectionResult } from "@cyberguard/shared";
const rules: Array<{category:Category; terms:string[]; score:number; indicators:string[]}> = [
 {category:"PHISHING",terms:["demo-phish","verify your account","password","sign in","credential"],score:0.9,indicators:["credential collection","brand impersonation signal"]},
 {category:"MALWARE",terms:["demo-malware","download .exe","install extension","trojan"],score:0.91,indicators:["dangerous download language"]},
 {category:"ONLINE_SCAM",terms:["demo-scam","limited offer","urgent payment","gift card"],score:0.86,indicators:["urgent payment language"]},
 {category:"FINANCIAL_FRAUD",terms:["guaranteed returns","double your money","demo-invest"],score:0.88,indicators:["unrealistic investment claim"]},
 {category:"BETTING_GAMBLING",terms:["demo-bet","bet now","casino","jackpot"],score:0.87,indicators:["gambling promotion"]},
 {category:"INAPPROPRIATE_CONTENT",terms:["demo-adult","adult content","18+"],score:0.86,indicators:["age-restricted content signal"]}
];
export function detect(input:{url:string;pageTitle?:string;pageText?:string;redirectCount?:number}):DetectionResult { const hay=`${input.url} ${input.pageTitle??""} ${input.pageText??""}`.toLowerCase(); let hit=rules.find(r=>r.terms.some(t=>hay.includes(t))); if (!hit && (input.redirectCount??0)>=3) hit={category:"UNAUTHORIZED_REDIRECT",terms:[],score:0.86,indicators:["multiple redirects"]}; if(!hit) return {isSuspicious:false,category:"OTHER_CYBERCRIME",confidence:0.1,severity:"LOW",reasons:["No deterministic high-risk signals found"],indicators:[],recommendedAction:"MONITOR"}; const severity=hit.score>=.9?"HIGH":"MEDIUM"; return {isSuspicious:true,category:hit.category,confidence:hit.score,severity,reasons:[`Deterministic ${hit.category.toLowerCase().replaceAll("_"," ")} signals were detected`],indicators:hit.indicators,recommendedAction:hit.score>=.85?"REPORT":"WARN"}; }
