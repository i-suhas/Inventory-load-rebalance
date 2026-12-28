# M5 Power BI Desktop report

Extract the entire ZIP. Open M5.pbip in a recent version of Microsoft Power BI Desktop on Windows. Enable Power BI project and enhanced report format (PBIR) support in Preview features if your build requires it. Refresh once to load the embedded rows, then save as PBIX if desired.

- Forecast accuracy compares 200 weekly store-item observations, including all four final test weeks. Use the SKU and store slicers to inspect actuals, forecasts and absolute error rates.
- Inventory shows 50 forecasts for the week starting May 23, 2016, with a simulated 9:1 shortage penalty. Target units equal rounded-up demand plus the safety buffer.
- Each page uses its own table and slicers. No credentials or external data sources are required. To regenerate from the CSVs, run python m5/powerbi.py from the source repo.

The browser app is a separate implementation. The report definition files have been schema checked. Desktop rendering and refresh have not been tested.
