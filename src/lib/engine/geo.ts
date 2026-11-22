import type { GeoPoint } from "../types";

/**
 * Geography for the globe. Three tiers, each labelled by how the location was determined (GeoPoint.basis):
 *  - "text": a place named in the headline/summary (gazetteer below, countries + capitals + major cities)
 *  - "institution": the publisher's own location, configured per feed
 *  - "source": the closest country we can defend when the story names no place: the publisher's home country, from its
 *    web domain, then its name, then the provider it came through. Always shown as approximate in the UI.
 * Country names match the world-atlas names the globe uses.
 */
type C = [names: string[], place: string, country: string, lat: number, lng: number, tld?: string[]];

export const COUNTRY_TABLE: C[] = [
  [["United States", "U.S.", "USA", "Wall Street", "Nasdaq"], "Washington, D.C.", "United States of America", 38.9, -77.04, ["us", "gov", "edu", "mil"]],
  [["United Kingdom", "UK", "U.K.", "Britain", "British", "England", "Scotland", "sterling", "FTSE"], "London", "United Kingdom", 51.51, -0.13, ["uk"]],
  [["Canada", "Canadian"], "Ottawa", "Canada", 45.42, -75.7, ["ca"]],
  [["Mexico", "Mexican"], "Mexico City", "Mexico", 19.43, -99.13, ["mx"]],
  [["Brazil", "Brazilian"], "Brasília", "Brazil", -15.79, -47.88, ["br"]],
  [["Argentina"], "Buenos Aires", "Argentina", -34.6, -58.38, ["ar"]],
  [["Chile"], "Santiago", "Chile", -33.45, -70.67, ["cl"]],
  [["Colombia"], "Bogotá", "Colombia", 4.71, -74.07, ["co"]],
  [["Peru"], "Lima", "Peru", -12.05, -77.04, ["pe"]],
  [["Germany", "German"], "Berlin", "Germany", 52.52, 13.4, ["de"]],
  [["France", "French"], "Paris", "France", 48.86, 2.35, ["fr"]],
  [["Italy", "Italian"], "Rome", "Italy", 41.9, 12.5, ["it"]],
  [["Spain", "Spanish"], "Madrid", "Spain", 40.42, -3.7, ["es"]],
  [["Portugal"], "Lisbon", "Portugal", 38.72, -9.14, ["pt"]],
  [["Netherlands", "Dutch"], "Amsterdam", "Netherlands", 52.37, 4.9, ["nl"]],
  [["Belgium"], "Brussels", "Belgium", 50.85, 4.35, ["be"]],
  [["Switzerland", "Swiss"], "Bern", "Switzerland", 46.95, 7.45, ["ch"]],
  [["Austria"], "Vienna", "Austria", 48.21, 16.37, ["at"]],
  [["Ireland", "Irish"], "Dublin", "Ireland", 53.35, -6.26, ["ie"]],
  [["Sweden", "Swedish"], "Stockholm", "Sweden", 59.33, 18.07, ["se"]],
  [["Norway"], "Oslo", "Norway", 59.91, 10.75, ["no"]],
  [["Denmark", "Danish"], "Copenhagen", "Denmark", 55.68, 12.57, ["dk"]],
  [["Finland", "Finnish"], "Helsinki", "Finland", 60.17, 24.94, ["fi"]],
  [["Poland", "Polish"], "Warsaw", "Poland", 52.23, 21.01, ["pl"]],
  [["Czech Republic", "Czechia"], "Prague", "Czechia", 50.08, 14.44, ["cz"]],
  [["Greece", "Greek"], "Athens", "Greece", 37.98, 23.73, ["gr"]],
  [["Hungary"], "Budapest", "Hungary", 47.5, 19.04, ["hu"]],
  [["Romania"], "Bucharest", "Romania", 44.43, 26.1, ["ro"]],
  [["Malta"], "Valletta", "Malta", 35.9, 14.51, ["mt"]],
  [["Estonia"], "Tallinn", "Estonia", 59.44, 24.75, ["ee"]],
  [["Ukraine", "Ukrainian"], "Kyiv", "Ukraine", 50.45, 30.52, ["ua"]],
  [["Russia", "Russian", "Kremlin", "Moscow"], "Moscow", "Russia", 55.76, 37.62, ["ru"]],
  [["Turkey", "Türkiye", "Turkish"], "Ankara", "Turkey", 39.93, 32.86, ["tr"]],
  [["Israel", "Israeli"], "Jerusalem", "Israel", 31.77, 35.21, ["il"]],
  [["Saudi Arabia", "Saudi", "Riyadh"], "Riyadh", "Saudi Arabia", 24.71, 46.68, ["sa"]],
  [["United Arab Emirates", "UAE", "Dubai", "Abu Dhabi"], "Abu Dhabi", "United Arab Emirates", 24.45, 54.38, ["ae"]],
  [["Qatar"], "Doha", "Qatar", 25.29, 51.53],
  [["Iran", "Iranian", "Tehran"], "Tehran", "Iran", 35.69, 51.39, ["ir"]],
  [["Iraq"], "Baghdad", "Iraq", 33.31, 44.37],
  [["Egypt", "Egyptian"], "Cairo", "Egypt", 30.04, 31.24, ["eg"]],
  [["Nigeria", "Nigerian"], "Abuja", "Nigeria", 9.08, 7.4, ["ng"]],
  [["Kenya", "Kenyan"], "Nairobi", "Kenya", -1.29, 36.82, ["ke"]],
  [["South Africa"], "Pretoria", "South Africa", -25.75, 28.19, ["za"]],
  [["Ghana"], "Accra", "Ghana", 5.6, -0.19, ["gh"]],
  [["Ethiopia"], "Addis Ababa", "Ethiopia", 9.03, 38.74],
  [["Morocco"], "Rabat", "Morocco", 34.02, -6.84, ["ma"]],
  [["India", "Indian", "New Delhi", "Delhi", "rupee", "rupees", "Sensex", "Nifty", "RBI"], "New Delhi", "India", 28.61, 77.21, ["in"]],
  [["Pakistan", "Pakistani"], "Islamabad", "Pakistan", 33.69, 73.05, ["pk"]],
  [["Bangladesh"], "Dhaka", "Bangladesh", 23.81, 90.41, ["bd"]],
  [["Sri Lanka"], "Colombo", "Sri Lanka", 6.93, 79.86, ["lk"]],
  [["Nepal"], "Kathmandu", "Nepal", 27.72, 85.32, ["np"]],
  [["China", "Chinese", "Beijing", "yuan", "renminbi"], "Beijing", "China", 39.9, 116.4, ["cn", "hk"]],
  [["Hong Kong"], "Hong Kong", "China", 22.32, 114.17],
  [["Taiwan", "Taipei", "TSMC"], "Taipei", "Taiwan", 25.03, 121.57, ["tw"]],
  [["Japan", "Japanese", "Tokyo", "yen", "Nikkei"], "Tokyo", "Japan", 35.68, 139.69, ["jp"]],
  [["South Korea", "Korean", "Seoul"], "Seoul", "South Korea", 37.57, 126.98, ["kr"]],
  [["Singapore"], "Singapore", "Singapore", 1.35, 103.82, ["sg"]],
  [["Malaysia", "Malaysian"], "Kuala Lumpur", "Malaysia", 3.14, 101.69, ["my"]],
  [["Indonesia", "Indonesian"], "Jakarta", "Indonesia", -6.21, 106.85, ["id"]],
  [["Thailand", "Thai"], "Bangkok", "Thailand", 13.76, 100.5, ["th"]],
  [["Vietnam", "Vietnamese"], "Hanoi", "Vietnam", 21.03, 105.85, ["vn"]],
  [["Philippines", "Filipino"], "Manila", "Philippines", 14.6, 120.98, ["ph"]],
  [["Australia", "Australian"], "Canberra", "Australia", -35.28, 149.13, ["au"]],
  [["New Zealand"], "Wellington", "New Zealand", -41.29, 174.78, ["nz"]],
];

// Companies and bodies whose headquarters is a fair proxy for where the story is "about" when no place is named.
// Matched on whole words; fictional NexusFlow rivals are deliberately absent (no real location).
const ENTITIES: [names: string[], country: string][] = [
  [["Anthropic", "OpenAI", "xAI", "Google", "Alphabet", "DeepMind", "Microsoft", "Meta", "Nvidia", "Amazon", "AWS", "Apple", "Tesla", "Salesforce", "Zendesk", "Intercom", "ServiceNow", "Oracle", "IBM", "Intel", "AMD", "Databricks", "Snowflake", "Perplexity", "Thinking Machines", "Scale AI", "Hugging Face", "Cohere", "Stripe", "Uber", "Netflix", "Palantir", "Coinbase", "Goldman Sachs", "JPMorgan", "Morgan Stanley", "SEC", "FTC", "Fed", "Federal Reserve", "Pentagon"], "United States of America"],
  [["Mistral", "Airbus", "LVMH"], "France"],
  [["DeepSeek", "Alibaba", "Moonshot", "Kimi", "Baidu", "Tencent", "ByteDance", "Huawei", "Zhipu", "MiniMax", "Qwen", "Xiaomi"], "China"],
  [["Samsung", "Naver", "Kakao", "SK Hynix"], "South Korea"],
  [["Sony", "SoftBank", "Toyota", "Rakuten"], "Japan"],
  [["Infosys", "TCS", "Tata", "Wipro", "Reliance", "Flipkart", "Zoho", "Paytm", "Zomato", "Swiggy", "Ola", "Freshworks", "Sarvam", "Krutrim", "HDFC", "ICICI"], "India"],
  [["SAP", "Siemens", "BMW", "Deutsche Bank", "Aleph Alpha"], "Germany"],
  [["ASML"], "Netherlands"],
  [["Spotify", "Klarna", "Ericsson"], "Sweden"],
  [["DeepL"], "Germany"],
  [["Shopify"], "Canada"],
  [["Grab", "Sea Limited"], "Singapore"],
  [["TSMC", "Foxconn"], "Taiwan"],
  [["Barclays", "HSBC", "Arm", "Revolut", "Wise", "Isomorphic"], "United Kingdom"],
];
export const ENTITY_PLACES = ENTITIES.map(([names, country]) => ({
  re: new RegExp(`\\b(${names.map((n) => n.replace(/[.]/g, "\\.")).join("|")})\\b`),
  country,
}));
/** Earliest-named company's home country, as a location the UI labels "company headquarters". */
export function entityLocation(text: string): GeoPoint | null {
  let best: { idx: number; country: string } | null = null;
  for (const e of ENTITY_PLACES) { const m = e.re.exec(text); if (m && (best === null || m.index < best.idx)) best = { idx: m.index, country: e.country }; }
  const row = best && BY_COUNTRY.get(best.country);
  return row ? g(row, "entity") : null;
}

const g = (c: C, basis: GeoPoint["basis"]): GeoPoint => ({ place: c[1], country: c[2], lat: c[3], lng: c[4], basis });
export const US_CAPITAL = COUNTRY_TABLE[0];
const BY_COUNTRY = new Map(COUNTRY_TABLE.map((c) => [c[2], c]));
const BY_TLD = new Map<string, C>(COUNTRY_TABLE.flatMap((c) => (c[5] ?? []).map((t) => [t, c] as [string, C])));

/** Gazetteer rows for place names found in text (appended to the city-level list in normalize.ts). */
export const COUNTRY_PLACES = COUNTRY_TABLE.map((c) => ({ re: new RegExp(`\\b(${c[0].map((n) => n.replace(/[.]/g, "\\.")).join("|")})\\b`, "i"), geo: g(c, "text") }));

// Publishers whose home country is not evident from their domain (.com, .org, aggregator links).
const PUBLISHERS: [RegExp, string][] = [
  [/economic times|\bet\b.*(tech|cio)|inc42|moneycontrol|livemint|\bmint\b|hindustan times|the hindu|business standard|ndtv|yourstory|medianama|entrackr|analytics india/i, "India"],
  [/\bbbc\b|guardian|financial times|\bft\b|the register|sky news|telegraph|the economist|wired uk|computer weekly/i, "United Kingdom"],
  [/south china morning|scmp|caixin|xinhua|sina|36kr/i, "China"],
  [/nikkei|nhk|japan times|kyodo/i, "Japan"],
  [/handelsblatt|der spiegel|heise|süddeutsche|dw\b|deutsche welle/i, "Germany"],
  [/le monde|les echos|france 24|euractiv/i, "France"],
  [/straits times|channel news asia|\bcna\b|tech in asia|e27/i, "Singapore"],
  [/abc news \(australia\)|sydney morning|afr\.com|australian financial/i, "Australia"],
  [/times of israel|jerusalem post|haaretz|calcalist|globes/i, "Israel"],
  [/al jazeera|gulf news|the national|arabian business/i, "United Arab Emirates"],
  [/techcabal|techpoint|disrupt africa/i, "Nigeria"],
  [/korea herald|korea times|yonhap/i, "South Korea"],
];
const CONNECTORS: Record<string, string> = { guardian: "United Kingdom", federalregister: "United States of America", sec: "United States of America", hackernews: "United States of America", arxiv: "United States of America" };

/** Closest defensible country for a story that names no place. Always basis "source": the UI labels it approximate. */
export function sourceLocation(url: string | undefined, publisher: string | undefined, connector: string | undefined): GeoPoint {
  let host = "";
  try { host = new URL(url ?? "").hostname.toLowerCase().replace(/^www\./, ""); } catch { /* aggregator or malformed link */ }
  const tld = host.split(".").pop() ?? "";
  const byHost = host && !/(^|\.)(news\.google\.com|google\.com|bing\.com)$/.test(host) && tld.length === 2 ? BY_TLD.get(tld) : undefined;
  if (byHost) return g(byHost, "source");
  const pub = PUBLISHERS.find(([re]) => re.test(publisher ?? ""));
  if (pub && BY_COUNTRY.has(pub[1])) return g(BY_COUNTRY.get(pub[1])!, "source");
  const conn = connector ? CONNECTORS[connector] : undefined;
  if (conn && BY_COUNTRY.has(conn)) return g(BY_COUNTRY.get(conn)!, "source");
  return g(US_CAPITAL, "source"); // most global technology and business news originates in the US
}
