# TBO-forward — Travel Inventory & Capital Allocation Platform

**TBO Forward (`tbo-forward`)** is a B2B travel inventory optimization and procurement decision-support platform designed to help wholesalers plan room-block and flight-allotment pre-buys, evaluate supplier contracts, and allocate capital across hotels, flights, destinations, and travel periods under demand uncertainty and hard budget limits.

---

## Key Capabilities

- **Demand Forecasting & Tobit Uncensoring:** Combines historical bookings, post-sellout search recovery (Tobit uncensoring), booking-pacing trends, and external event/weather signal adjustments (`server/app/engine/forecaster.py`).
- **Look-to-Book (L2B) Regime Classifier:** Separates `TRUE_SUPPLY_SHORTAGE` from `PRICE_FRICTION_MIRAGE` (high search traffic, low conversion) to prevent capital waste and trigger supplier rate audits.
- **Stochastic 2-Stage MILP Optimizer:** Allocates integer unit blocks across hotels and flights under hard budget caps, supplier `min_lot_size` constraints, destination/period concentration ceilings, and corridor coupling using `scipy.optimize.milp`, alongside LP dual shadow prices (`server/app/engine/milp_solver.py`).
- **Newsvendor Wash-Clause Simulator:** Compares hard-block discounts vs. flexible wash-return contracts using the Newsvendor Critical Fractile over a discretized Normal demand distribution (`server/app/engine/wash_simulator.py`).
- **Operational Command Dashboard:** Real-time policy sliders, exact max budget input, supplier cost shift stress-testing, travel-period filtering, slide-over SKU inspector, CSV inventory upload, Purchase Order CSV export, and Supplier Extranet JSON payload generation (`client/`).

---

## Project Structure

```text
tbo-forward/
├── run.bat                      # Windows 1-click launcher (server + client)
├── server/                      # FastAPI + SciPy optimization backend
│   ├── main.py                  # FastAPI app entrypoint & router registration
│   ├── requirements.txt         # Python dependencies
│   ├── test_solver.py           # 10-suite optimization & edge-case test harness
│   └── app/
│       ├── schemas.py           # Pydantic v2 models & domain enums
│       ├── data/
│       │   └── inventory_store.py
│       ├── engine/
│       │   ├── forecaster.py
│       │   ├── milp_solver.py
│       │   └── wash_simulator.py
│       └── routers/
│           ├── health.py
│           ├── inventory.py
│           └── optimization.py
└── client/                      # React + TypeScript + Vite + Tailwind CSS UI
    ├── package.json
    ├── vite.config.ts           # Proxies /api -> http://127.0.0.1:8000
    └── src/
        ├── App.tsx
        ├── types.ts
        └── main.tsx
```

---

## Quick Start

### Prerequisites
- Python 3.10+ (`pip install -r server/requirements.txt`)
- Node.js 18+ (`npm install` inside `client/`)

### Option 1: Windows One-Click Launch
```cmd
run.bat
```

### Option 2: Run Server & Client Separately

1. **Terminal 1 — Server (`server/` on port `8000`):**
   ```powershell
   cd server
   python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
   ```

2. **Terminal 2 — Client (`client/` on port `5173`):**
   ```powershell
   cd client
   npm run dev
   ```

3. **Access:**
   - Web Dashboard: `http://localhost:5173`
   - FastAPI Swagger Docs: `http://localhost:8000/docs`
   - Health Check: `http://localhost:8000/api/v1/health`

---

## Testing & Verification

```powershell
# Backend test suite
python server/test_solver.py

# Frontend lint & production build
cd client
npm run lint
npm run build
```

---

## Core API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service status and active dataset info |
| `GET` | `/api/v1/inventory` | List active inventory SKUs |
| `GET` | `/api/v1/inventory/template-csv` | Download CSV upload template |
| `POST` | `/api/v1/inventory/upload-csv` | Upload custom SKU CSV dataset |
| `POST` | `/api/v1/inventory/reset` | Reset to benchmark Q4–Q1 dataset |
| `POST` | `/api/v1/optimize` | Run stochastic MILP portfolio optimization |
| `POST` | `/api/v1/simulate-wash-clause` | Run Newsvendor contract A vs. B simulation |
| `POST` | `/api/v1/supplier-integration/payload` | Generate structured PO / RFQ / stop-sale JSON |

---

## Authors
Abhinava K & Kavyansh Patel
