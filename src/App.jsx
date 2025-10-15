import React, { useMemo, useState } from "react";
import FacilityMap from "./components/FacilityMap";
import CountryPicker from "./components/CountryPicker";
import DownloadCsvButton from "./components/DownloadCsvButton";
import { COUNTRY_OPTIONS, findCountryByCode } from "./shared/countries";

export default function App() {
  const [countryCode, setCountryCode] = useState("KHM");
  const countryMeta = useMemo(
    () => findCountryByCode(countryCode) || COUNTRY_OPTIONS[0],
    [countryCode]
  );
  const countryName = countryMeta?.label || countryCode;

  return (
    <div style={{ padding: "12px 16px" }}>
      <h2 style={{ textAlign: "center", margin: "12px 0" }}>
        IAPB Vision Atlas - Interactive Map
      </h2>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "12px",
        }}
      >
        <CountryPicker value={countryCode} onChange={setCountryCode} />
        <DownloadCsvButton countryCode={countryCode} />
      </div>
      <FacilityMap countryCode={countryCode} key={countryName} />
    </div>
  );
}
