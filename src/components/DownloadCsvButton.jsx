import React, { useMemo, useState } from "react";
import { COUNTRY_OPTIONS, findCountryByCode } from "../shared/countries";

function slugify(text) {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function DownloadCsvButton({ countryCode }) {
  const [downloading, setDownloading] = useState(false);
  const countryMeta = useMemo(
    () => findCountryByCode(countryCode) || COUNTRY_OPTIONS[0],
    [countryCode]
  );
  const label = countryMeta?.label || countryCode;

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const params = new URLSearchParams({
        country: label,
        format: "csv",
      });
      const response = await fetch(`/api/export?${params.toString()}`, {
        method: "GET",
        headers: { Accept: "text/csv" },
      });
      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `facilities_${slugify(label)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      window.alert("CSV download failed. Please try again later.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button type="button" onClick={handleDownload} disabled={downloading}>
      {downloading ? "Preparing download..." : `Download CSV (${label})`}
    </button>
  );
}
