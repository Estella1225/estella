import express from "express";
import cors from "cors";
import { Pool } from "pg";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findCountryByCode, findCountryByLabel } from "../src/shared/countries.js";

const app = express();
app.use(cors());

const PORT = Number(process.env.API_PORT || process.env.PORT || 5174);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");
const SAMPLE_FILE = path.join(DATA_DIR, "sample-facilities.json");

const CSV_HEADERS = [
  { key: "clinic_name", label: "Clinic name" },
  { key: "facility_category", label: "Facility category" },
  { key: "services_provided", label: "Services provided" },
  { key: "location", label: "Location" },
  { key: "last_updated", label: "Last updated date" },
];

const pool = createPool();
let cachedSample = null;

function createPool() {
  if (process.env.DATABASE_URL) {
    return new Pool({ connectionString: process.env.DATABASE_URL });
  }
  const host = process.env.DB_HOSTNAME;
  const database = process.env.DB_NAME;
  const user = process.env.DB_USERNAME;
  const password = process.env.DB_PWD;
  const port = process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined;
  if (host && database && user) {
    return new Pool({ host, database, user, password, port });
  }
  return null;
}

async function fetchFacilitiesFromDb(countryMeta) {
  if (!pool) return [];
  const conditions = [];
  const values = [];
  if (countryMeta.label) {
    conditions.push(`lower(addr_country) = lower($${conditions.length + 1})`);
    values.push(countryMeta.label);
  }
  if (countryMeta.code && countryMeta.code !== countryMeta.label) {
    conditions.push(`lower(addr_country) = lower($${conditions.length + 1})`);
    values.push(countryMeta.code);
  }
  if (!conditions.length) return [];
  const sql = `
    SELECT
      COALESCE(NULLIF(name, ''), 'Unknown Facility') AS name,
      amenity,
      healthcare_speciality,
      medical_specialty,
      addr_housenumber,
      addr_street,
      addr_city,
      addr_postcode,
      addr_country,
      lat,
      lon,
      scraped_at
    FROM facilities
    WHERE ${conditions.join(" OR ")}
    ORDER BY name;
  `;
  try {
    const res = await pool.query(sql, values);
    return res.rows.map((row) => ({
      clinic_name: row.name,
      facility_category: deriveFacilityCategory(row),
      services_provided: deriveServices(row),
      location: deriveLocation(row),
      last_updated: formatTimestamp(row.scraped_at),
    }));
  } catch (err) {
    console.error("Database query failed:", err.message);
    return [];
  }
}

async function loadSampleData() {
  if (cachedSample) return cachedSample;
  try {
    const raw = await fs.readFile(SAMPLE_FILE, "utf8");
    const data = JSON.parse(raw);
    cachedSample = data.countries || [];
    return cachedSample;
  } catch (err) {
    console.error("Sample data unavailable:", err.message);
    cachedSample = [];
    return cachedSample;
  }
}

function splitToList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => item && item.toString().trim())
      .filter(Boolean);
  }
  return value
    .toString()
    .split(/[|,;]\s*/)
    .map((item) => item && item.trim())
    .filter(Boolean);
}

function normalizeServices(value) {
  const list = splitToList(value);
  return list.length ? Array.from(new Set(list)).join("; ") : "None";
}

function deriveServices(row) {
  const combined = [
    ...splitToList(row.healthcare_speciality),
    ...splitToList(row.medical_specialty),
  ];
  return combined.length
    ? Array.from(new Set(combined)).join("; ")
    : "None";
}

function deriveFacilityCategory(row) {
  const specialities = splitToList(row.healthcare_speciality).map((item) =>
    item.toLowerCase()
  );
  if (specialities.some((item) => item.includes("tertiary"))) return "Tertiary";
  if (specialities.some((item) => item.includes("secondary"))) return "Secondary";
  if (specialities.some((item) => item.includes("primary"))) return "Primary";
  const amenity = (row.amenity || "").toLowerCase();
  if (amenity.includes("hospital")) return "Tertiary";
  if (amenity.includes("clinic")) return "Secondary";
  if (amenity.includes("doctor") || amenity.includes("centre")) return "Primary";
  return "Unclassified";
}

function deriveLocation(row) {
  const parts = [
    row.addr_housenumber,
    row.addr_street,
    row.addr_city,
    row.addr_postcode,
    row.addr_country,
  ]
    .map((part) => (part ? part.toString().trim() : ""))
    .filter(Boolean);
  if (parts.length) return parts.join(", ");
  if (row.lat != null && row.lon != null) {
    return `${Number(row.lat).toFixed(4)}, ${Number(row.lon).toFixed(4)}`;
  }
  return "Unknown";
}

function formatTimestamp(value) {
  if (!value) return "Unknown";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function resolveCountryMeta(input) {
  if (!input) return { label: "", code: "" };
  const raw = input.toString().trim();
  const byCode = findCountryByCode(raw);
  if (byCode) {
    return { label: byCode.label, code: byCode.code };
  }
  const byLabel = findCountryByLabel(raw);
  if (byLabel) {
    return { label: byLabel.label, code: byLabel.code };
  }
  return { label: raw, code: raw.toUpperCase() };
}

async function fetchFacilities(countryMeta) {
  const fromDb = await fetchFacilitiesFromDb(countryMeta);
  if (fromDb.length) return fromDb;
  const sample = await loadSampleData();
  const normalizedLabel = countryMeta.label.toLowerCase();
  const normalizedCode = countryMeta.code.toLowerCase();
  const matchAlias = (value) =>
    [value.name, value.code, ...(value.aliases || [])].some(
      (alias) =>
        alias &&
        alias.toString().trim().toLowerCase() === normalizedLabel
    );
  let record = sample.find(matchAlias);
  if (!record && normalizedCode) {
    record = sample.find((entry) =>
      [entry.name, entry.code, ...(entry.aliases || [])].some(
        (alias) =>
          alias &&
          alias.toString().trim().toLowerCase() === normalizedCode
      )
    );
  }
  if (!record) return [];
  return record.facilities.map((facility) => ({
    clinic_name: facility.clinic_name || "Unknown Facility",
    facility_category: facility.facility_category || "Unclassified",
    services_provided: normalizeServices(facility.services_provided),
    location: facility.location || "Unknown",
    last_updated: facility.last_updated || "Unknown",
  }));
}

function recordsToCsv(records) {
  const header = CSV_HEADERS.map((h) => h.label).join(",");
  const lines = records.map((row) =>
    CSV_HEADERS.map((h) => escapeCsvField(row[h.key] ?? "")).join(",")
  );
  return [header, ...lines].join("\n");
}

function escapeCsvField(value) {
  const str = value.toString();
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugify(text) {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/export", async (req, res) => {
  const { country, format = "csv" } = req.query;
  if (!country || !country.toString().trim()) {
    return res.status(400).json({ error: "country query parameter is required" });
  }

  const countryInput = country.toString();
  const countryMeta = resolveCountryMeta(countryInput);
  const facilities = await fetchFacilities(countryMeta);
  if (!facilities.length) {
    return res.status(404).json({ error: "No facilities found for requested country" });
  }

  if (format === "json") {
    return res.json({
      country: countryMeta.label || countryMeta.code || countryInput,
      facilities,
    });
  }

  const filename = `facilities_${slugify(
    countryMeta.label || countryMeta.code || countryInput
  )}.csv`;
  const csv = recordsToCsv(facilities);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(csv);
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.listen(PORT, () => {
  console.log(`Facility export API listening on http://localhost:${PORT}`);
});
