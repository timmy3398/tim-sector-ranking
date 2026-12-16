# FinLab data integration

## Current project baseline

- The site is served by a Cloudflare Worker (`src/worker.js`) with static assets under `public/`.
- `scripts/build-snapshot.mjs` builds the historical sector turnover rankings from TWSE and TPEx daily data.
- `scripts/build-quarterly-bias.py` already uses FinMind for quarterly indicators. FinLab now supplies a separate daily close, turnover and institutional-flow snapshot.
- Intraday quotes currently come from the TWSE MIS endpoint in the Worker. The recovery guide targets an approximately five-minute refresh cadence.
- GitHub Actions writes generated snapshots back to `main`. Integration work stays on `feature/finlab-data-layer` until reviewed.

## Agreed data-source direction

Use the user's existing FinLab subscription as the preferred source for historical prices, turnover, institutional flows, margin data, revenue and financial data when the subscribed catalog provides the required fields. Keep the current intraday quote source until a separately verified source meets the site's five-minute requirement. Do not send a FinLab credential to the browser or commit it to the repository.

FinLab's current Python docs describe `data.get()` as returning date-by-stock tables and recommend catalog discovery with `data.search()` / `data.describe()`. For intraday data, the documented `tw_minute:<stock>` dataset contains one-minute OHLCV bars published after market close. Requests need explicit start and end dates, cover at most 31 calendar days, and are returned as long-form tables. This is useful for historical intraday analysis, but it is not a live five-minute quote feed. See `scripts/probe-finlab-minute.py` for a read-only account probe; it reports the final published bar for a specified trading date without changing site data.

## Implementation sequence

1. Confirmed VIP access with `scripts/probe-finlab-minute.py`; the minute dataset is published after market and is not a live feed.
2. Confirmed current daily fields: `price:收盤價`, `price:成交金額`, `institutional_investors_trading_summary:外陸資買賣超股數(不含外資自營商)`, and `institutional_investors_trading_summary:投信買賣超股數`.
3. Added `scripts/build-finlab-snapshot.py`, which publishes only normalized mapped-stock data and refuses stale or low-coverage snapshots.
4. Added a daily GitHub Actions workflow at 23:15 Asia/Taipei and a website panel for post-market foreign and investment-trust flows. Keep MIS as the live quote path.
5. Before the workflow can run, add the three FinLab environment values as encrypted GitHub Actions secrets: `FINLAB_REFRESH_TOKEN`, `FINLAB_SESSION_ID`, and `FINLAB_API_KEY`. Do not put their values in source or chat.
6. The current local branch is a review build. Do not push or deploy until the user has reviewed the changes and configured those secrets.

## Credential handling

Use FinLab's current supported headless authentication values as GitHub Actions secrets, or a local ignored environment file for local work. Never put credentials in source files, committed workflow literals, browser JavaScript, generated JSON, logs, or this document. The installed client accepted `FINLAB_REFRESH_TOKEN`, `FINLAB_SESSION_ID`, and `FINLAB_API_KEY` during the read-only VIP data probe.

## References

- [FinLab data API and catalog discovery](https://studio.finlab.finance/docs/reference/data)
- [FinLab data download guide](https://studio.finlab.finance/docs/details/get_data)
- [FinLab after-market tick and minute data](https://studio.finlab.finance/docs/details/intraday)
- [FinLab data flow and cache behavior](https://studio.finlab.finance/en/docs/architecture/data_flow)
