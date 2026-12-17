(() => {
  const main = document.querySelector('main');
  const header = main?.querySelector('header');
  if (!main || !header) return;

  const css = document.createElement('style');
  css.textContent = `
    .market-tabs{display:flex;gap:8px;margin:12px 0 2px;border-bottom:1px solid #303438}
    .market-tab{border:0;border-bottom:2px solid transparent;background:transparent;color:#9299a2;padding:10px 16px;font:inherit;font-weight:600;font-size:14px;cursor:pointer}
    .market-tab[aria-selected="true"]{color:#f1f3f5;border-bottom-color:#77a9ff}
    .market-panel[hidden]{display:none!important}
    #us-panel{padding-top:12px}
    .us-grid{display:grid;grid-template-columns:1fr;gap:12px}
    .us-card{border:1px solid #303438;background:#111417;border-radius:8px;padding:14px;min-width:0}
    .us-card h2{font-size:17px;margin:0 0 6px}
    .us-meta{color:#8d949b;font-size:12px;margin-bottom:8px}
    .us-chart{width:100%;height:auto;display:block;overflow:visible}
    .us-chart text{font:12px system-ui,sans-serif;fill:#90979f}
    .us-source{font-size:11px;color:#899199;line-height:1.6;margin-top:9px}
    .us-source a{color:#91b7ff}
    .pivot-legend{display:flex;flex-wrap:wrap;gap:8px;margin-top:7px}
    .pivot-chip,.signal-card{border:1px solid #34383d;border-radius:7px;padding:8px 10px;background:#171a1e}
    .pivot-chip{font-size:12px;color:#c8cdd2}
    .signal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
    .signal-card{min-height:70px}
    .signal-card small{display:block;color:#9299a2;margin-bottom:6px}
    .signal-state{font-size:14px;font-weight:700}
    .signal-long{color:#5bc98a}.signal-short{color:#ef7772}.signal-neutral{color:#f1c75b}
    .signal-title{font-size:14px;font-weight:650;margin:12px 0 0}
    .us-loading{color:#9299a2;padding:30px;text-align:center}
    @media(max-width:650px){.market-tab{padding:9px 12px}.us-card{padding:11px}.signal-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  `;
  document.head.append(css);

  const tabbar = document.createElement('div');
  tabbar.className = 'market-tabs';
  tabbar.setAttribute('role', 'tablist');
  tabbar.innerHTML = `
    <button class="market-tab" id="tab-tw" role="tab" aria-selected="true" aria-controls="tw-panel">台股產業</button>
    <button class="market-tab" id="tab-us" role="tab" aria-selected="false" aria-controls="us-panel">美股</button>`;
  const tw = document.createElement('section');
  tw.id = 'tw-panel';
  tw.className = 'market-panel';
  tw.setAttribute('role', 'tabpanel');
  const us = document.createElement('section');
  us.id = 'us-panel';
  us.className = 'market-panel';
  us.setAttribute('role', 'tabpanel');
  us.hidden = true;
  us.innerHTML = '<div class="us-loading">載入美股指數與 CTA 訊號…</div>';

  while (main.children.length > 1) tw.append(main.children[1]);
  main.append(tabbar, tw, us);
  const buttons = [...tabbar.querySelectorAll('[role="tab"]')];
  function select(id) {
    const isUs = id === 'tab-us';
    tw.hidden = isUs;
    us.hidden = !isUs;
    buttons.forEach(button => button.setAttribute('aria-selected', String(button.id === id)));
  }
  buttons.forEach(button => button.addEventListener('click', () => select(button.id)));
  document.addEventListener('keydown', event => {
    if (!buttons.includes(document.activeElement) || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const next = buttons.find(button => button.id !== document.activeElement.id);
    next.focus();
    select(next.id);
  });
  window.initUSMarket?.();
})();

