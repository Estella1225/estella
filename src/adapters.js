
export function normalizeFacilityProps(raw) {
  const p = raw || {};
  return {
    id:       p.id || p.facility_id || p.uuid || '',
    name:     p.name || p.clinic_name || p.title || '—',
    category: (p.category || p.facility_category || p.level || 'unknown').toLowerCase(),
    services: Array.isArray(p.services)
      ? p.services
      : (p.service_list || p.services_provided || '')
          .toString()
          .split(/[|,;]\s*/).filter(Boolean),
    location: p.location || p.address || p.admin_name || '—'
  };
}
