import { extractLocation } from "../src/lib/engine/normalize";
import { sourceLocation } from "../src/lib/engine/geo";
import { fingerprint } from "../src/lib/engine/cluster";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = "") => { if (ok) pass++; else fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  - " + detail : ""}`); };
const txt = (s: string) => extractLocation(s)?.country ?? null;

check("G1. A country named in the headline is used", txt("Vietnam approves new data centre rules") === "Vietnam");
check("G2. Currency implies the country", txt("Rupee strengthens 17 paise against US dollar") === "India", String(txt("Rupee strengthens 17 paise against US dollar")));
check("G3. Word boundaries: 'Roman' is not Oman", txt("A Roman holiday for an AI model") === null);
check("G4. Earliest mention wins", txt("Kenya and Nigeria sign AI pact") === "Kenya");
const s = (u: string, p: string, c: string) => sourceLocation(u, p, c);
check("G5. Country domain gives the publisher's country", s("https://www.bbc.co.uk/x", "BBC", "rss").country === "United Kingdom");
check("G6. Aggregator link falls back to the publisher name", s("https://news.google.com/rss/articles/x", "Inc42", "googlenews").country === "India");
check("G7. Provider origin is used when nothing else is known", s("https://example.org/x", "Some Blog", "guardian").country === "United Kingdom");
check("G8. Last resort is the US and is flagged approximate", (() => { const l = s("https://techcrunch.com/x", "TechCrunch", "rss"); return l.country === "United States of America" && l.basis === "source"; })());
const fp = (loc: object | null) => fingerprint({ headline: "OpenAI cuts API prices", summary: "", published_at: "2026-01-01T00:00:00Z", location_json: loc ? JSON.stringify(loc) : null });
check("G9. Approximate (publisher-derived) location never affects clustering", fp({ place: "x", country: "India", lat: 0, lng: 0, basis: "source" }).country === null);
check("G10. A place named in coverage still does", fp({ place: "x", country: "India", lat: 0, lng: 0, basis: "text" }).country === "India");

console.log(`\ngeography: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
