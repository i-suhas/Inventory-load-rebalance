'use strict';
const byId = id => document.getElementById(id);
const units = n => n + (n === 1 ? ' unit' : ' units');
// Both small files are plain, unquoted CSV exports from m5/train.py.
async function read(file) {
  const response = await fetch(file);
  if (!response.ok) throw Error(file);
  const [head, ...rows] = (await response.text()).trim().split(/\r?\n/).map(line => line.split(','));
  return rows.map(row => Object.fromEntries(head.map((field, i) => [field, row[i]])));
}

function shop(id, number, stock, target) {
  const diff = stock - target;
  byId(id).innerHTML = `
    <svg viewBox="0 0 146 92" aria-hidden="true" class="shop ${diff<0?'short':''}" fill="none" stroke-linejoin="round">
      <path stroke="#435269" stroke-width="2" d="M1 86H145"/>
      <rect x="19" y="25" width="108" height="60" rx="3" fill="#283c4c" stroke="#7592a5"/>
      <path d="M29 42H82V72H29zM90 42H116V85H90z" fill="#142232" stroke="#7994a8" stroke-width="2"/>
      <path stroke="#567389" stroke-width="2" d="M29 57h53M54 42v30M95 62v6"/>
      <path stroke="currentColor" stroke-width="8" stroke-dasharray="10 2" d="M31 51h23m3 0h22M31 66h20${diff>=0?'m6 0h22':''}"/>
      <path d="M22 7H124L134 25H12Z" fill="currentColor"/>
      <path d="M32 25l7-18h17l-3 18m20 0V7h17l3 18m21 0-7-18h17l10 18" fill="#fff" opacity=".55"/>
      ${Array.from({length:6},(_,i)=>'<path d="M'+(12+i*20.33)+' 25h20.33v3a10.17 9 0 0 1-20.33 0z" fill="currentColor" opacity="'+(i%2?'.7':'1')+'"/>').join('')}
    </svg>
    <h3>Store ${number}</h3>
    <div class="counts"><b>${stock}</b> / ${target}</div>
    <small>In stock / target</small>
    <strong class="status ${diff<0?'short':''}">${diff<0?Math.abs(diff)+' short':diff>0?diff+' spare':'Target met'}</strong>`;
}

function plot(history, demand) {
  const sales = history.slice(-5).map(d=>+d.Actual);
  const values = [...sales, demand];
  byId('history').innerHTML = values.map((v,i)=>`
    <div class="column"><b>${v}</b><i style="height:${78*v/Math.max(...values)}px"></i>
    <small>${i===5?'Forecast':new Date(history.slice(-5)[i].Week+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})}</small></div>`).join('');
}

function evaluate(data, last) {
  const test = data.filter(d=>d.Phase==='Test');
  function wape(field) {
    const error = test.reduce((s,d)=>s+Math.abs(+d[field]-d.Actual),0);
    return (100*error/test.reduce((s,d)=>s + +d.Actual,0)).toFixed(2)+'%';
  }
  byId('actual').textContent = last.Actual;
  byId('past').innerHTML = [['Repeat last week','Last week'],['LightGBM','LightGBM'],['XGBoost','XGBoost']].map(([label,key])=>{
    const pred=Math.round(+last[key]);
    return `<div class="line"><span>${label}</span><b>${pred} predicted</b><span>Off by ${Math.abs(pred-last.Actual)}</span></div>`;
  }).join('');
  byId('benchmark').textContent = 'Across four test weeks, repeating last week’s sales gave '+wape('Last week')+' weighted error. LightGBM scored '+wape('LightGBM')+' and XGBoost scored '+wape('XGBoost')+'. We chose LightGBM for planning because it had the lowest error in the earlier 26 weeks.';
  byId('check').hidden = false;
}

async function init() {
  const [sales, policies] = await Promise.all([read('weekly.csv'),read('policy.csv')]);
  const history = store => sales.filter(d=>d.Item==='FOODS_3_252'&&d.Store===store&&d.Phase!=='Forecast');
  const weekly = history('CA_4');
  let penalty = '9', moved = false;
  function position(store) {
    const row = policies.find(d=>d.Item==='FOODS_3_252' && d.Store===store && d.Penalty===penalty);
    const stock = Math.round(+history(store).at(-1).Actual*1.1);
    const forecast = Math.ceil(+row.Forecast), safety = +row.Safety;
    return {stock, forecast, safety, target: forecast+safety};
  }
  const draw = () => {
    const a = position('CA_3'), b = position('CA_4');
    const gap = Math.max(0,b.target-b.stock), send = Math.min(gap, Math.max(0,a.stock-a.target));
    const order = gap-send, qty = moved ? send : 0;
    byId('target').innerHTML = `<div><b>${b.forecast}</b>Forecast</div>+<div><b>${b.safety}</b>Safety stock</div>=<div><b>${b.target}</b>Target</div>`;
    shop('from',3,a.stock-qty,a.target);
    shop('to',4,b.stock+qty,b.target);
    byId('cargo').textContent = moved ? send+' moved' : units(send);
    byId('stores').classList.toggle('moved',moved);
    byId('move').textContent = moved?'↺  Reset transfer':'Move '+units(send)+' to Store 4  →';
    byId('outcome').innerHTML = `<div><b>${moved?(order?'Order just '+units(order):'Both stores meet their targets'):(order?'Share '+units(send)+', buy '+order:'No new order needed')}</b>
      <p>${moved?'Store 3 keeps '+(a.stock-qty-a.target)+' spare. Store 4 '+(order?'still needs '+units(order)+'.':'now has all '+b.target+' units.'):
      'Ordering separately would mean buying '+units(gap)+'. Store 3 can supply '+send+' from its surplus.'}</p></div>
      <div class="compare"><span>New units to buy</span><strong>${gap} <i>→</i> ${order}</strong></div>`;
  };
  document.querySelectorAll('[data-penalty]').forEach(button=>button.onclick=()=>{
    penalty = button.dataset.penalty;
    document.querySelectorAll('[data-penalty]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    moved=false;
    draw();
  });
  byId('move').onclick=()=>{moved=!moved;draw();};
  plot(weekly,position('CA_4').forecast);
  evaluate(sales,weekly.at(-1));
  draw();
  byId('loading').hidden = true;
  byId('scene').hidden = false;
}
init().catch(error=>{
  byId('loading').textContent='Could not load weekly sales. Open the hosted demo or serve this folder over HTTP.';
  console.error(error);
});
