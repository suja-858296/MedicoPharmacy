# VeridianRx — Pharmacy Management System (MERN Stack · JSX Format)

A complete **MERN Stack** (**MongoDB + Express + React Vite JSX + Node.js**) pharmacy management application cleanly separated into standalone **`backend/`** and **`frontend/`** directories using plain JavaScript (`.js`) and JSX (`.jsx`).

## Project Structure

```text
├── backend/                     # Node.js + Express + MongoDB (Mongoose) API
│   ├── config/db.js             # MongoDB connection + fallback preview seed store
│   ├── controllers/             # Validated REST controllers for all 13 pharmacy modules
│   ├── data/seedData.js         # Initial clinical pharmacy dataset
│   ├── middleware/auth.js       # HMAC-SHA256 Bearer token auth & RBAC middleware
│   ├── models/PharmacyModels.js # Mongoose schemas (veridianrx_* collections)
│   ├── routes/pharmacyRoutes.js # Express router (/api/*)
│   ├── utils/pharmacyLogic.js   # FEFO sorting, drug interaction checker, POS & analytics
│   ├── .env.example             # PORT, MONGODB_URI, CORS_ORIGIN
│   ├── package.json
│   └── server.js                # Express API entry point
└── frontend/                    # React + Vite + Tailwind CSS (.jsx / .js)
    ├── index.html
    ├── package.json
    ├── vite.config.js           # Vite dev server with /api proxy to Express backend
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── components/          # 11 modular .jsx views (POS, Inventory, Rx, Billing, etc.)
        ├── services/api.js      # HTTP client talking to Express /api/* with Bearer tokens
        └── utils/formatting.js
```

## Running Separately (Standard MERN Stack)

### 1. Start the Backend (Express + MongoDB)
```bash
cd backend
cp .env.example .env
# Edit .env with your MONGODB_URI (MongoDB Atlas or local MongoDB)
npm install
npm run dev
```
The API runs on `http://localhost:5000`.

### 2. Start the Frontend (React + Vite JSX)
```bash
cd frontend
npm install
npm run dev
```
The React app runs on `http://localhost:5173` and automatically proxies `/api` requests to `http://localhost:5000`.

## Running Backend Unit Tests
```bash
cd backend
npm test
```
