import { extractLocation, locate } from "../src/lib/engine/normalize";
import { pickEventLocation } from "../src/lib/engine/store";
import { entityLocation, sourceLocation } from "../src/lib/engine/geo";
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

const hq = (x: string) => entityLocation(x)?.country ?? null;
check("G11. A US company named in the story is placed in the US, not the publisher's country", hq("Anthropic capped IPO deal teams at four bankers and sought six-month bars on working for OpenAI") === "United States of America");
check("G12. Indian company maps to India; Chinese lab to China", hq("Infosys wins deal") === "India" && hq("Moonshot launches Kimi K3") === "China");
check("G13. Earliest-named company wins", hq("DeepSeek undercuts OpenAI on price") === "China");
check("G14. Company headquarters never affects clustering", fp({ place: "x", country: "United States of America", lat: 0, lng: 0, basis: "entity" }).country === null);
check("G15. A real place in the text still outranks the company", txt("Anthropic opens an office in Tokyo") === "Japan");

check("G16. A passing country mention in the summary does not outrank the company the headline is about", locate("Anthropic prices its IPO at $83 per share", "The AI giant, valued at $1.5 trillion, competes with rivals in China.")?.country === "United States of America");
check("G17. A place in the headline still wins", locate("Anthropic opens Tokyo office", "")?.country === "Japan");
const L = (country: string, basis: string) => ({ place: country, country, lat: 0, lng: 0, basis }) as never;
check("G18. An event sits where most of its coverage says, not where one outlier does", pickEventLocation([L("China", "text"), L("United States of America", "entity"), L("United States of America", "entity")])?.country === "United States of America");
check("G19. Approximate publisher locations count for little in the vote", pickEventLocation([L("India", "source"), L("India", "source"), L("United States of America", "entity")])?.country === "United States of America");

console.log(`\ngeography: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
