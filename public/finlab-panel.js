(() => {
  const root = document.getElementById('finlab-panel');
  if (!root) return;

  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const fmtLots = value => value == null
    ? '—'
    : (value > 0 ? '+' : '') + value.toLocaleString('zh-TW', { maximumFractionDigits: 1 }) + ' 張';
  const cls = value => value > 0 ? 'finlab-up' : value < 0 ? 'finlab-down' : '';
  const prettyDate = value => value && value.length === 8
    ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : value || '—';

  function showUnavailable() {
    root.innerHTML = '<b>FinLab 法人籌碼</b><div class="finlab-note">資料同步暫時不可用，現有盤中報價不受影響。</div>';
  }

  function render(mapping, snapshot) {
    if (!snapshot?.stocks || !snapshot.date) return showUnavailable();
    const sectors = Object.entries(mapping).map(([name, members]) => {
      let foreign = 0, trust = 0, foreignCount = 0, trustCount = 0;
      const codes = [...new Set(members.map(String))];
      for (const code of codes) {
        const stock = snapshot.stocks[code];
        if (!stock) continue;
        if (Number.isFinite(stock.foreign_net_shares)) {
          foreign += stock.foreign_net_shares / 1000;
          foreignCount++;
        }
        if (Number.isFinite(stock.trust_net_shares)) {
          trust += stock.trust_net_shares / 1000;
          trustCount++;
        }
      }
      return {
        name,
        foreign: foreignCount ? foreign : null,
        trust: trustCount ? trust : null,
        foreignCount,
        trustCount,
        count: codes.length,
      };
    });

    const ranked = sectors
      .filter(row => row.foreign != null || row.trust != null)
      .sort((a, b) => (b.foreign ?? -Infinity) - (a.foreign ?? -Infinity));
    const allRows = ranked.map(row => `<tr>
      <td>${esc(row.name)}</td>
      <td class="${cls(row.foreign)}">${fmtLots(row.foreign)}</td>
      <td class="${cls(row.trust)}">${fmtLots(row.trust)}</td>
      <td>${row.foreignCount}/${row.count}</td>
    </tr>`).join('');
    const topRows = ranked.filter(row => row.foreign != null).slice(0, 5).map(row => `<tr>
      <td>${esc(row.name)}</td>
      <td class="${cls(row.foreign)}">${fmtLots(row.foreign)}</td>
      <td class="${cls(row.trust)}">${fmtLots(row.trust)}</td>
    </tr>`).join('');
    const coverage = snapshot.coverage || {};

    root.innerHTML = `<style>
      #finlab-panel .finlab-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}
      #finlab-panel .finlab-note{font-size:11px;color:#9299a2;margin:5px 0 8px}
      #finlab-panel table{width:100%;min-width:0;border-collapse:collapse;font-size:12px}
      #finlab-panel th,#finlab-panel td{padding:5px 8px;border-bottom:1px solid #303438;text-align:right;white-space:nowrap}
      #finlab-panel th:first-child,#finlab-panel td:first-child{text-align:left}
      #finlab-panel th{color:#9299a2;font-weight:500}
      #finlab-panel .finlab-up{color:#ef5350}
      #finlab-panel .finlab-down{color:#35a765}
      #finlab-panel details{margin-top:8px}
      #finlab-panel summary{cursor:pointer;color:#b8bec5;font-size:12px}
      #finlab-panel .finlab-all{max-height:220px;overflow:auto;margin-top:6px}
    </style>
    <div class="finlab-head"><b>FinLab 法人籌碼</b><span class="muted">資料日 ${prettyDate(snapshot.date)} · 盤後資料</span></div>
    <div class="finlab-note">外陸資（不含外資自營商）與投信買賣超，單位為張；覆蓋 ${coverage.chips ?? '—'}/${coverage.mappedStocks ?? '—'} 檔。${esc(snapshot.attribution || '財經資料來源：FinLab')}</div>
    <table><thead><tr><th>族群</th><th>外陸資淨買賣</th><th>投信淨買賣</th></tr></thead><tbody>${topRows || '<tr><td colspan="3">目前沒有可顯示的籌碼資料</td></tr>'}</tbody></table>
    <details><summary>查看全部族群（法人資料覆蓋檔數）</summary><div class="finlab-all"><table><thead><tr><th>族群</th><th>外陸資淨買賣</th><th>投信淨買賣</th><th>外陸資涵蓋</th></tr></thead><tbody>${allRows}</tbody></table></div></details>`;
  }

  Promise.all([
    fetch('/mapping.json?v=20').then(response => response.ok ? response.json() : Promise.reject()),
    fetch('/finlab-snapshot.json?v=1').then(response => response.ok ? response.json() : Promise.reject()),
  ]).then(([mapping, snapshot]) => render(mapping, snapshot)).catch(showUnavailable);
})();
