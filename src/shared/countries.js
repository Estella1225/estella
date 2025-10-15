export const COUNTRY_OPTIONS = [
  { code: "KHM", label: "Cambodia" },
  { code: "BGD", label: "Bangladesh" },
  { code: "ETH", label: "Ethiopia" },
  { code: "KEN", label: "Kenya" },
  { code: "NGA", label: "Nigeria" },
];

export function findCountryByCode(code) {
  if (!code) return undefined;
  const norm = code.toString().trim().toUpperCase();
  return COUNTRY_OPTIONS.find((country) => country.code === norm);
}

export function findCountryByLabel(label) {
  if (!label) return undefined;
  const norm = label.toString().trim().toLowerCase();
  return COUNTRY_OPTIONS.find(
    (country) => country.label.toLowerCase() === norm
  );
}
