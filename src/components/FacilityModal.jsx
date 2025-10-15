import React, { useEffect } from "react";

const styles = `
.modal-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;z-index:1000}
.modal-backdrop.open{display:flex}
.modal{width:min(520px,94vw);background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.25);overflow:hidden}
.modal header{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #eee}
.modal h2{font:600 18px/1.3 system-ui,sans-serif;margin:0}
.modal button.close{border:0;background:transparent;font-size:20px;cursor:pointer}
.modal .content{padding:16px;font:14px/1.6 system-ui,sans-serif}
.kv{display:grid;grid-template-columns:150px 1fr;gap:6px 12px}
.kv .key{color:#555}
.tag{display:inline-block;padding:2px 8px;margin:2px 6px 0 0;border-radius:999px;border:1px solid #ddd;font-size:12px;background:#fafafa}
`;

export default function FacilityModal({ open, onClose, facility }) {
  useEffect(() => {
    const id = "facility-modal-styles";
    if (!document.getElementById(id)) {
      const s = document.createElement("style");
      s.id = id; s.textContent = styles; document.head.appendChild(s);
    }
    const onEsc = (e) => { if (e.key === "Escape" && open) onClose(); };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  const services = Array.isArray(facility?.services) ? facility.services : [];

  return (
    <div
      className={`modal-backdrop ${open ? "open" : ""}`}
      aria-hidden={open ? "false" : "true"}
      onClick={(e)=>{ if(e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="facilityTitle">
        <header>
          <h2 id="facilityTitle">{facility?.name || "Facility"}</h2>
          <button className="close" aria-label="Close" onClick={onClose}>×</button>
        </header>
        <div className="content">
          <div className="kv">
            <div className="key">Clinic name:</div><div>{facility?.name || "Unknown"}</div>
            <div className="key">Facility category:</div><div>{facility?.category || "Unknown"}</div>
            <div className="key">Services provided:</div>
            <div>{services.length ? services.map(s => <span key={s} className="tag">{s}</span>) : "Unknown"}</div>
            <div className="key">Location:</div><div>{facility?.location || "Unknown"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
