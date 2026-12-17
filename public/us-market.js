(() => {
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const dateFmt = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  const fmtDate = value => dateFmt.format(new Date(`${value}T12:00:00Z`));
  const sma = (values, period) => values.length < period ? null : values.slice(-period).reduce((sum, value) => sum + value, 0) / period;
  const rsi = values => {
    if (values.length < 15) return null;
    let gains = 0, losses = 0;
    for (let i = values.length - 14; i < values.length; i++) {
      const delta = values[i] - values[i - 1];
      if (delta > 0) gains += delta; else losses -= delta;
    }
    if (!losses) return 100;
    return 100 - 100 / (1 + gains / losses);
  };
  const state = (positive, negative, unavailable = false) => unavailable
    ? { label: '資料不足', cls: 'signal-neutral' }
    : positive ? { label: '偏多', cls: 'signal-long' }
      : negative ? { label: '偏空', cls: 'signal-short' }
        : { label: '中性', cls: 'signal-neutral' };
  const signalCard = (label, result, detail) => `<div class="signal-card"><small>${label}</small><span class="signal-state ${result.cls}">${result.label}</span><div class="us-meta">${detail}</div></div>`;

  function svgChart(points, title, levels = []) {
    const width = 1000, height = 330, left = 62, right = 120, top = 18, bottom = 32;
    const values = points.map(point => point.close);
    let min = Math.min(...values), max = Math.max(...values);
    if (levels.length) {
      min = Math.min(min, ...levels.map(level => level.value));
      max = Math.max(max, ...levels.map(level => level.value));
    }
    const padding = (max - min || 1) * 0.08;
    min -= padding; max += padding;
    const x = index => left + index * (width - left - right) / Math.max(1, points.length - 1);
    const y = value => top + (max - value) * (height - top - bottom) / (max - min);
    const grid = Array.from({length: 5}, (_, i) => {
      const value = min + (max - min) * (4 - i) / 4;
      const yy = y(value);
      return `<line x1="${left}" y1="${yy}" x2="${width-right}" y2="${yy}" stroke="#292e33"/><text x="${left-8}" y="${yy+4}" text-anchor="end">${nf.format(value)}</text>`;
    }).join('');
    const path = points.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.close).toFixed(1)}`).join(' ');
    const pivotLines = levels.map(level => `<line x1="${left}" y1="${y(level.value)}" x2="${width-right}" y2="${y(level.value)}" stroke="${level.value <= values.at(-1) ? '#5bc98a' : '#f1c75b'}" stroke-dasharray="7 5" stroke-width="1.5"/><text x="${width-right+8}" y="${y(level.value)+4}">${nf.format(level.value)}</text>`).join('');
    const dateIndexes = [0, Math.floor((points.length - 1) / 3), Math.floor((points.length - 1) * 2 / 3), points.length - 1];
    const ticks = dateIndexes.map(index => `<text x="${x(index)}" y="${height-7}" text-anchor="middle">${fmtDate(points[index].date)}</text>`).join('');
    return `<svg class="us-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}日線圖">${grid}${pivotLines}<path d="${path}" fill="none" stroke="#79a9ff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(points.length-1)}" cy="${y(values.at(-1))}" r="4" fill="#c5dcff"/>${ticks}</svg>`;
  }

  function renderIndex(key, entry, pivots) {
    const points = entry.points || [];
    const closes = points.map(point => point.close);
    if (closes.length < 20) return '<div class="us-card">指數資料暫時不足，請稍後重整。</div>';
    const close = closes.at(-1), ma20 = sma(closes, 20), ma50 = sma(closes, 50), ma200 = sma(closes, 200), momentum = rsi(closes);
    const ma20state = state(close > ma20, close < ma20);
    const ma50state = state(close > ma50, close < ma50, ma50 == null);
    const ma200state = state(close > ma200, close < ma200, ma200 == null);
    const rsistate = state(momentum >= 55, momentum <= 45, momentum == null);
    const isSpx = key === 'spx';
    const levels = isSpx ? pivots.levels : [];
    const chartName = isSpx ? 'S&P 500' : 'Nasdaq-100 (NDX)';
    const legend = isSpx ? `<div class="pivot-legend">${pivots.levels.map(level => `<span class="pivot-chip">${level.term} CTA Pivot · ${nf.format(level.value)}</span>`).join('')}</div>` : '';
    const ctaSignals = isSpx ? `<div class="signal-title">Goldman CTA 趨勢觸發（依公開引用價位）</div><div class="signal-grid">${pivots.levels.map(level => {
      const above = close >= level.value;
      const result = state(above, !above);
      return signalCard(`${level.term} CTA Pivot`, result, `指數 ${above ? '高於' : '低於'} ${nf.format(level.value)}`);
    }).join('')}</div>` : '';
    const tech = `<div class="signal-title">${chartName}技術訊號</div><div class="signal-grid">${signalCard('收盤 vs 20 日均線',ma20state,`收盤 ${nf.format(close)} · MA20 ${nf.format(ma20)}`)}${signalCard('收盤 vs 50 日均線',ma50state,ma50 ? `MA50 ${nf.format(ma50)}` : '尚無足夠資料')}${signalCard('收盤 vs 200 日均線',ma200state,ma200 ? `MA200 ${nf.format(ma200)}` : '尚無足夠資料')}${signalCard('RSI(14) 動能',rsistate,momentum == null ? '尚無足夠資料' : `RSI ${momentum.toFixed(1)} · >55 偏多 / <45 偏空`)}</div>`;
    return `<article class="us-card"><h2>${chartName}</h2><div class="us-meta">${fmtDate(entry.updatedAt)} 收盤 · ${nf.format(close)} · 約 1 年日線</div>${svgChart(points,chartName,levels)}${legend}${ctaSignals}${tech}</article>`;
  }

  window.initUSMarket = async function() {
    const panel = document.getElementById('us-panel');
    if (!panel || panel.dataset.loaded) return;
    panel.dataset.loaded = 'loading';
    try {
      const [marketResponse, pivotResponse] = await Promise.all([fetch('/api/us-indices'),fetch('/cta-pivots.json')]);
      if (!marketResponse.ok || !pivotResponse.ok) throw new Error('資料來源暫時無法連線');
      const market = await marketResponse.json(), pivots = await pivotResponse.json();
      if (!market.ok || !market.indices?.spx || !market.indices?.ndx) throw new Error('美股指數資料尚未就緒');
      panel.innerHTML = `<div class="us-grid">${renderIndex('spx',market.indices.spx,pivots)}${renderIndex('ndx',market.indices.ndx,pivots)}</div><p class="us-source">指數日線：Yahoo Finance（收盤資料，非即時報價；資料更新日見各圖）。S&P CTA 點位：RankAlpha 引述的公開流傳 Goldman CTA map，資料標示日期 ${pivots.date}；這不是 Goldman 官方即時資料流，請以新發布的研究資料更新。<br>均線訊號依收盤價與 20／50／200 日簡單均線；RSI(14) 高於 55 顯示偏多、低於 45 顯示偏空，其餘中性。訊號只呈現規則結果，不代表投資建議。<br><a href="${pivots.sourceUrl}" target="_blank" rel="noopener noreferrer">查看 CTA 點位參考來源</a></p>`;
      panel.dataset.loaded = 'true';
    } catch (error) {
      panel.innerHTML = `<div class="us-card">美股資料載入失敗：${String(error.message || error)}。請稍後重整。</div>`;
      panel.dataset.loaded = 'error';
    }
  };
})();

