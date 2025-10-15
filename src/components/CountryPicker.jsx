import React from "react";
import { COUNTRY_OPTIONS } from "../shared/countries";

export default function CountryPicker({ value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "8px 0 12px" }}>
      <label htmlFor="country">Country:</label>
      <select id="country" value={value} onChange={(e)=>onChange(e.target.value)}>
        {COUNTRY_OPTIONS.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
      </select>
    </div>
  );
}
