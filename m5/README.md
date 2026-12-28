# FMCG Demand Forecasting and Inventory Optimization using the M5 dataset

[Inventory demo](https://i-suhas.github.io/portfolio/inventory/) · [Full dashboard](https://i-suhas.github.io/portfolio/inventory/analysis.html) · [Power BI Desktop project](../docs/M5-PowerBI.zip) · [Power BI instructions](../powerbi/README.md)

## Reproduce

Use Python 3.12 on Linux x86-64 with OpenMP. From the repository root, run

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r m5/requirements.txt
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 python m5/train.py /tmp/m5.zip
python m5/check.py
python m5/powerbi.py
python -m http.server 8000 --directory docs
```

The training script downloads the [Nixtla mirror](https://github.com/Nixtla/m5-forecasts/tree/main/datasets) if the archive is absent and verifies its digest. Credit to Walmart and the [M5 competition](https://www.kaggle.com/competitions/m5-forecasting-accuracy). Only a small weekly extract and derived predictions are published. This is a store-SKU benchmark, not a competition leaderboard submission.

## Design

- From sales_train_evaluation.csv, rank FOODS items by total sales in days 1368–1731, before validation. Keep the five largest across all ten stores. High-volume selection limits generalization to slow sellers.
- Aggregate days 3–1941 into 277 Monday–Sunday weeks (96,950 daily store-item observations). Predict weekly units sold, a proxy for demand. Features use 1/2/4/52-week lags, 4/13-week means, 8-week volatility, store and product indicators, month, event count and state SNAP days known ahead of time.
- Fit pooled XGBoost and LightGBM regressors with fixed settings. Refit weekly with expanding training history. Evaluate 26 one-week validation folds from October 26, 2015, then four rolling test weeks from April 25 through May 22, 2016. Previous observations enter training only after their week ends. Forecast May 23–29 from history through May 22. This is a historical replay.
- Choose LightGBM by lowest validation WAPE. For each series, minimize mean excess + penalty × shortfall over nonnegative integer buffers against 26 validation residuals. Check both integers around the empirical cost quantile. Penalties of 1, 2, 4, 9 and 19 represent scenarios, not observed costs. Quantiles do not guarantee service levels. The planner assumes instantaneous same-state transfers, no transit costs and stock proportional to the preceding week's sales. It greedily fills the biggest same-product gaps first. No actual inventory or execution data is available.

## Forecast error

| Model | Validation WAPE | Test WAPE | MAE | RMSE | Signed bias |
|---|---:|---:|---:|---:|---:|
| LightGBM | 17.16% | 12.19% | 29.80 | 40.26 | +1.82 |
| XGBoost | 17.32% | 11.87% | 29.02 | 38.20 | +1.28 |
| Last week | 19.56% | 13.79% | 33.71 | 47.32 | +1.01 |

The final 200 observations total 48,873 units. For LightGBM, MAPE is 16.01% and pooled R² is 0.938. WAPE weights high-volume rows more heavily than MAPE. Pooled R² also reflects differences between series. Errors use unaggregated weekly store-item rows and predictions rounded to two decimals. Four test weeks are insufficient to claim sustained gains.

The report and web app use LightGBM for planning. If new input data changes the validation winner, revise their labels and planning model before publishing.
