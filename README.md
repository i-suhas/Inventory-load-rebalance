# FMCG Demand Forecasting and Inventory Optimization using the M5 dataset

[Open dashboard](https://i-suhas.github.io/portfolio/inventory/) · [Training, results and validation](m5/README.md) · [Power BI project](https://i-suhas.github.io/portfolio/inventory/M5-PowerBI.zip) · [Original simulator](https://i-suhas.github.io/portfolio/inventory/simulator/)

Compare XGBoost and LightGBM against a last-week baseline on real Walmart M5 food sales. Explore weekly forecast errors for five products and ten stores, set the shortage penalty and simulate stock transfers. The live dashboard runs on GitHub Pages from a published snapshot.

Serve locally with `python -m http.server 8000 --directory docs`. For independent Pages hosting, select main and /docs in Settings → Pages. The portfolio deployment uses a separate copy of docs/ under inventory/.

## Original Netlify application

The full-stack application below runs separately from the M5 dashboard.

## Key Technologies

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TanStack Start, TanStack Router, Recharts |
| Backend | TanStack Server Functions, Netlify Functions |
| Database | Netlify Database (Postgres) via Drizzle ORM |
| AI Forecasting | Anthropic Claude (Haiku) via Netlify AI Gateway |
| Styling | Tailwind CSS v4 |
| Deployment | Netlify |

## Features

- **Dual-model ensemble forecasting**: XGBoost-style tabular features + TFT (AI) = weighted ensemble (40/60)
- **Risk heatmap**: Per-product, per-warehouse risk scoring (CRITICAL / HIGH / MEDIUM / LOW)
- **Transfer map**: Visual SVG flow diagram of inter-warehouse stock movements
- **AI recommendations**: Automated Transfer, Procure, or Emergency Replenishment actions
- **Live dashboard**: 5 KPI cards, tabbed views, one-click AI pipeline execution

## Running Locally

```bash
npm install
netlify dev --port 8889
```

The app will be available at http://localhost:8889.

On first run, click **Seed Data** to populate the database, then **Run Forecasts** and **Get Recommendations** to see the full AI pipeline in action.

## Python Training Workspace

Separate Python model training assets are available in `ml/`. They include a sample inventory dataset, an XGBoost demand model, a compact TFT-style PyTorch sequence model, FAISS vector search, optimization-oriented recommendation logic, and explainability output.

```bash
cd ml
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python train_inventory_models.py --dataset data/inventory_training_sample.csv
```

The training script writes reviewable model artifacts and `training_report.json` under `ml/artifacts/`.

## Database Schema

Tables: `sales`, `inventory`, `returns`, `transfers`, `forecasts`, `recommendations`
