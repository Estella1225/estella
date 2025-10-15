## Vision Atlas Facility Map – Quick Start

This project delivers a React/Vite front end and an Express export service for the Vision Atlas interactive eye‑care map. The map can fall back to sample facilities while the real `/api/facilities` endpoint is under development, and it already supports CSV downloads per country.

### Prerequisites
- Node.js 18+
- (Optional) PostgreSQL with a `facilities` table populated by the scraping pipeline

### Install
```bash
npm install
```

### Run
Start the export API (defaults to port `5174`):
```bash
npm run api
```

In a second terminal, launch the front end (Vite dev server on `5173`):
```bash
npm run dev
```

Visit http://localhost:5173 to interact with the map. Use the country selector to choose a dataset and click “Download CSV” to pull the required fields (`Clinic name`, `Facility category`, `Services provided`, `Location`, `Last updated date`).

