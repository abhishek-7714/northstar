/** Country -> business region used for filtering and affected-market arcs. */
const MAP: Record<string, string> = {
  "United States of America": "North America", Canada: "North America", Mexico: "North America",
  Germany: "Europe", France: "Europe", Belgium: "Europe", "United Kingdom": "Europe", Switzerland: "Europe", Italy: "Europe", Spain: "Europe",
  Netherlands: "Europe", Ireland: "Europe", Sweden: "Europe", Norway: "Europe", Poland: "Europe", Austria: "Europe", Denmark: "Europe", Finland: "Europe",
  India: "India",
  Singapore: "Asia Pacific", Japan: "Asia Pacific", China: "Asia Pacific", Australia: "Asia Pacific", "South Korea": "Asia Pacific", Indonesia: "Asia Pacific",
  Brazil: "Latin America", Argentina: "Latin America", Chile: "Latin America", Colombia: "Latin America",
};
export const regionOf = (country: string) => MAP[country] ?? "Other";
