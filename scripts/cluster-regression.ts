/**
 * Clustering regression suite. Headlines are real examples from the live feeds (and fixtures for coverage patterns).
 * MERGE cases must be one event; SPLIT cases must stay separate even though they mention the same entity.
 */
import { fingerprint, shouldJoin, pairScore } from "../src/lib/engine/cluster";

type A = { h: string; pub: string; at: string; s?: string };
const fp = (a: A) => fingerprint({ headline: a.h, summary: a.s ?? null, published_at: a.at, location_json: null, publisher: a.pub });
const results: { ok: boolean; name: string; detail: string }[] = [];
function expect(name: string, event: A[], candidate: A, want: "merge" | "split") {
  const r = shouldJoin(fp(candidate), event.map(fp));
  const ok = (want === "merge") === r.join;
  results.push({ ok, name, detail: `want ${want}, score ${r.score.toFixed(2)} → ${r.join ? "merge" : "split"}${ok ? "" : "  (" + pairScore(fp(candidate), fp(event[0])).reason + ")"}` });
}
const ET = "The Economic Times";
const rupee1: A = { h: "Rupee strengthens 17 paise to 93.15 against US dollar in early trade", pub: ET, at: "2026-11-20T04:54:00Z", s: "The rupee gained on Friday." };
const rupee2: A = { h: "Rupee rises past 93 vs USD as portfolio inflows, bear retreat fuel rally", pub: ET, at: "2026-11-20T05:08:00Z", s: "The Indian rupee broke the 93 per dollar barrier." };
const rupee3: A = { h: "Rupee climbs past 93/USD as investors seek shelter in Indian stocks, shorts unwind", pub: ET, at: "2026-11-20T10:45:00Z" };

// ---- MUST MERGE: same underlying development ----
expect("MERGE rupee 17 paise to 93.15 + rupee past 93 (the reported bug)", [rupee1], rupee2, "merge");
expect("MERGE third rupee report joins the rupee event", [rupee1, rupee2], rupee3, "merge");
expect("MERGE same rupee move reported by a different publisher", [rupee1], { h: "Rupee gains 17 paise, trades at 93.15 versus dollar", pub: "Mint", at: "2026-11-20T06:30:00Z" }, "merge");
expect("MERGE a flat-day rupee report with no figure joins the rupee event", [rupee1], { h: "Rupee ends largely unchanged", pub: "Business Standard", at: "2026-11-20T11:00:00Z" }, "merge");
expect("MERGE rupee close at a different level from another outlet", [rupee1, rupee2], { h: "Rupee today: Indian currency closes at 7-month high of Rs 92.62 against US dollar", pub: "IBTimes India", at: "2026-11-20T12:00:00Z" }, "merge");
expect("MERGE a rupee rally headline quoting no price", [rupee1], { h: "Foreign money lifts rupee, narrows FPI outflow for the year", pub: "Mint", at: "2026-11-20T09:00:00Z" }, "merge");
expect("SPLIT a currency-converter page never joins the news", [rupee1], { h: "Convert 1 USDC (USD Coin) to INR (Indian Rupee)", pub: "Bybit", at: "2026-11-20T05:00:00Z" }, "split");
expect("SPLIT another country's rupee is a different currency", [rupee1], { h: "Sri Lanka rupee at 332.75/85 to US dollar spot, bond yields spike", pub: "Economy Next", at: "2026-11-20T05:00:00Z" }, "split");
expect("SPLIT sector-impact analysis of the rupee is its own story", [rupee1], { h: "Sharp rupee appreciation may cut IT firms' FY27 earnings by up to 13%", pub: "Mint", at: "2026-11-20T08:00:00Z" }, "split");
expect("MERGE OpenAI price cut: press + primary source, different wording", [{ h: "OpenAI cuts flagship model API prices by 55%", pub: "TechCrunch", at: "2026-11-22T04:00:00Z", s: "API pricing falls to $1.10 per million tokens." }], { h: "OpenAI announces lower API pricing for its flagship model", pub: "OpenAI", at: "2026-11-22T04:10:00Z", s: "Input tokens will cost 55% less." }, "merge");
expect("MERGE near-duplicate headline across publishers", [{ h: "OpenAI cuts API prices by 55%", pub: "Reuters", at: "2026-11-22T04:00:00Z" }], { h: "OpenAI slashes API prices, 55% cheaper for developers", pub: "The Verge", at: "2026-11-22T05:00:00Z" }, "merge");
expect("MERGE Anthropic IPO pricing + trading debut (one storyline)", [{ h: "Anthropic prices its IPO at $83 per share, valuing the AI giant at $1.5 trillion", pub: ET, at: "2026-11-19T01:55:00Z" }], { h: "Anthropic hits Nasdaq exchanges at $111, 33% above IPO price", pub: "TechCrunch", at: "2026-11-19T16:59:00Z" }, "merge");
expect("MERGE Nvidia scandal follow-up from the same outlet", [{ h: "The unfolding Jensen Huang scandal: a timeline", pub: "TechCrunch", at: "2026-11-19T20:18:00Z" }], { h: "The fallout from Nvidia's Jensen Huang scandal continues", pub: "TechCrunch", at: "2026-11-20T14:55:00Z" }, "merge");

expect("MERGE same VMware vCenter zero-day: press + security outlet, different wording", [{ h: "VMware patches vCenter zero-day exploited in attacks since September", pub: "BleepingComputer", at: "2026-11-20T00:26:00Z" }], { h: "China-Linked Hackers Exploit Critical VMware vCenter Zero-Day to Gain Admin Access", pub: "The Hacker News", at: "2026-11-20T09:38:00Z" }, "merge");
expect("MERGE Anthropic retail-investor story joins the Anthropic IPO event", [{ h: "Anthropic prices its IPO at $83 per share, valuing the AI giant at $1.5 trillion", pub: ET, at: "2026-11-19T01:55:00Z" }, { h: "Anthropic hits Nasdaq exchanges at $111, 33% above IPO price", pub: "TechCrunch", at: "2026-11-19T16:59:00Z" }], { h: "100,000+ UK retail investors score Anthropic shares", pub: "Finextra", at: "2026-11-19T15:27:00Z" }, "merge");

expect("MERGE N-able breach reported a day apart by two security outlets", [{ h: "Hackers Breach N-able Cloud Server, Disrupting Email Security Management Across 3 Regions", pub: "The Hacker News", at: "2026-11-19T09:31:00Z", s: "The Mail Assure service was disrupted." }], { h: "N-able says recent security breach led to major service outage", pub: "BleepingComputer", at: "2026-11-20T13:18:00Z", s: "The Mail Assure and SpamExperts services were affected." }, "merge");

// ---- MUST SPLIT: same entity or topic, different event ----
expect("SPLIT rupee a different day at a different level (94.20 vs 93.15)", [rupee1], { h: "Rupee slips 40 paise to 94.20 against US dollar", pub: ET, at: "2026-11-22T05:00:00Z" }, "split");
expect("SPLIT euro move is not the rupee move", [rupee1], { h: "Euro strengthens past 1.10 against US dollar in early trade", pub: ET, at: "2026-11-20T05:00:00Z" }, "split");
expect("SPLIT Anthropic math claim vs Anthropic IPO", [{ h: "Anthropic prices its IPO at $83 per share, valuing the AI giant at $1.5 trillion", pub: ET, at: "2026-11-19T01:55:00Z" }], { h: "Anthropic worker claims to have solved a Holy Grail of math problems with the help of AI", pub: "Mint", at: "2026-11-19T12:00:00Z" }, "split");
expect("SPLIT Portugal's payment request vs Malta's", [{ h: "Commission greenlights Portugal's final payment request for €4.7 billion under NextGenerationEU", pub: "European Commission", at: "2026-11-20T12:30:00Z" }], { h: "Commission partially greenlights Malta's final payment request for €61.7 million under NextGenerationEU", pub: "European Commission", at: "2026-11-20T12:32:00Z" }, "split");
expect("SPLIT two different startups' revenue stories", [{ h: "EV Startup River Mobility's FY26 Revenue Jumps 4.2X To ₹432 Cr", pub: "Inc42", at: "2026-11-21T03:00:00Z" }], { h: "Traya's FY26 Revenue Jumps 73% YoY To ₹585 Cr, Loss Up 23%", pub: "Inc42", at: "2026-11-21T10:12:00Z" }, "split");
expect("SPLIT unrelated AWS product notices from AWS itself", [{ h: "AWS Glue Data Catalog introduces data quality monitoring for catalogs and databases", pub: "Amazon Web Services", at: "2026-11-20T19:00:00Z" }], { h: "AWS Network Firewall introduces automated Internet firewall in public preview", pub: "Amazon Web Services", at: "2026-11-20T22:38:00Z" }, "split");
expect("SPLIT unrelated OpenAI blog posts", [{ h: "The King's Trust and OpenAI launch £1m partnership", pub: "OpenAI", at: "2026-11-16T00:00:00Z" }], { h: "Advancing chip design with OpenAI models", pub: "OpenAI", at: "2026-11-18T00:00:00Z" }, "split");
expect("SPLIT different Google products", [{ h: "The Gemini app is now available on lower-memory Android devices.", pub: "Google", at: "2026-11-18T17:00:00Z" }], { h: "Introducing Tool Retrieval in the Gemini API", pub: "Google", at: "2026-11-19T18:00:00Z" }, "split");
expect("SPLIT OpenAI price cut vs an unrelated OpenAI partnership", [{ h: "OpenAI cuts flagship model API prices by 55%", pub: "TechCrunch", at: "2026-11-22T04:00:00Z", s: "API pricing falls." }], { h: "Le Groupe Figaro and OpenAI partner to bring journalism to ChatGPT", pub: "OpenAI", at: "2026-11-22T04:20:00Z" }, "split");
expect("SPLIT same story shape but 5 days apart", [rupee1], { h: "Rupee rises past 93 vs USD as portfolio inflows fuel rally", pub: ET, at: "2026-11-25T05:08:00Z" }, "split");

expect("SPLIT a different VMware product story (no shared vulnerability)", [{ h: "VMware patches vCenter zero-day exploited in attacks since September", pub: "BleepingComputer", at: "2026-11-20T00:26:00Z" }], { h: "Broadcom reports VMware Cloud Foundation licensing changes for partners", pub: "The Register", at: "2026-11-20T08:00:00Z" }, "split");
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}  — ${r.detail}`);
const bad = results.filter((r) => !r.ok).length;
console.log(`\nclustering regression: ${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
