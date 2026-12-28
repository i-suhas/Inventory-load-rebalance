'use strict';
const el = id => document.getElementById(id);
const sum = (rows,fn) => rows.reduce((a,r)=>a+fn(r),0);
const fmt = n => n.toLocaleString('en-US',{maximumFractionDigits:1});
const pct = n => (n*100).toFixed(2)+'%';
const models=['LightGBM','XGBoost','Last week'];
const load = async path=>{
  const response=await fetch(path);
  if(!response.ok) throw Error(path);
  const [head,...body]=(await response.text()).trim().split(/\r?\n/).map(s=>s.split(','));
  return body.map(row=>Object.fromEntries(head.map((k,i)=>[k,i<2 || k==='Week'||k==='Phase'?row[i]:Number(row[i])])));
};
function errors(rows,model){
  const diff=r=>r[model]-r.Actual;
  const total=sum(rows,r=>Math.abs(diff(r)));
  return {wape:total/sum(rows,r=>r.Actual),mae:total/rows.length,bias:sum(rows,diff)/rows.length,
    rmse:Math.sqrt(sum(rows,r=>diff(r)**2)/rows.length)};
}
function graph(points){
  const n=+el('week').value, width=el('chart').clientWidth;
  const max=Math.ceil(Math.max(...points.flatMap(p=>[p.actual,p.pred]))/4)*4;
  const x=i=>54+(width-66)*i/30,y=v=>208-182*v/max;
  const path=key=>points.slice(0,key==='actual'?30:31).map((p,i)=>(i?'L':'M')+x(i)+' '+y(p[key])).join(' ');
  const p=points[n];
  el('chart').innerHTML=`<svg viewBox="0 0 ${width} 230" role="img" aria-label="Weekly actual sales and forecasts. Inspect values with the slider below.">
  <rect x="${x(25.5)}" y="14" height="194" width="${x(29.5)-x(25.5)}" fill="#33466266"/>
  ${[0,1,2,3,4].map(i=>`<path d="M52 ${y(max*i/4)}H${width-10}" stroke="#2b394d"/><text x="46" text-anchor="end" y="${y(max*i/4)+4}" font-size="12" fill="#aabbd1">${fmt(max*i/4)}</text>`).join('')}
  <path d="${path('actual')}" stroke="#72e5bf" stroke-width="2.6" fill="none"/>
  <path d="${path('pred')}" stroke="#ffc187" stroke-width="2.2" stroke-dasharray="5 4" fill="none"/>
  <path d="M${x(n)} 12V208" stroke="#97acbf"/>
  ${n<30?`<circle cx="${x(n)}" cy="${y(p.actual)}" r="4" fill="#72e5bf"/>`:''}
  <circle cx="${x(n)}" cy="${y(p.pred)}" r="4" fill="#ffc187"/></svg>`;
  el('readout').innerHTML=`${p.week} · ${p.phase} &nbsp; <b>Actual ${n===30?'pending':fmt(p.actual)}</b> &nbsp; <i>Forecast ${fmt(p.pred)}</i>`;
  el('week').setAttribute('aria-valuetext',el('readout').innerText);
}
function network(rows,match){
  const factor=Math.min(300,Math.max(0,+el('cover').value))/100;
  const positions=rows.map(r=>({...r,net:Math.round(r.previous*factor)-Math.ceil(r.Forecast)-r.Safety}));
  const routes=[];
  let buy=0;
  for(const to of positions.filter(r=>r.net<0).sort((a,b)=>a.net-b.net)){
    const donors=positions.filter(r=>r.Item===to.Item&&r.Store.slice(0,2)===to.Store.slice(0,2)&&r.net>0);
    for(const from of donors.sort((a,b)=>b.net-a.net)){
      const qty=Math.min(-to.net,from.net);
      from.net-=qty;to.net+=qty;
      if(match(from)||match(to)) routes.push([to.Item,from.Store+' → '+to.Store,qty]);
      if(!to.net) break;
    }
    if(match(to)) buy-=to.net;
  }
  el('routes').innerHTML=`<b>${routes.length} matching transfers</b> · ${fmt(buy)} units to buy for selected stores
  <div>${routes.map(([sku,route,n])=>`<div class="route"><span>${sku}</span>${route}<b>${n} units</b></div>`).join('')}</div>`;
}
async function start(){
  const [data,policy]=await Promise.all([load('weekly.csv'),load('policy.csv')]);
  for(const [id,key] of [['item','Item'],['store','Store']]){
    for(const value of new Set(data.map(r=>r[key]))) el(id).add(new Option(value,value));
  }
  const dates=[...new Set(data.map(r=>r.Week))];
  const key=r=>r.Item+r.Store;
  const last=new Map(data.filter(r=>r.Week===dates[29]).map(r=>[key(r),r.Actual]));
  policy.forEach(r=>r.previous=last.get(key(r)));
  let points;
  function draw(){
    const match=r=>!el('store').value||r.Store===el('store').value;
    const item=r=>!el('item').value||r.Item===el('item').value;
    const subset=data.filter(r=>item(r)&&match(r));
    const test=subset.filter(r=>r.Phase==='Test'), val=subset.filter(r=>r.Phase==='Validation');
    const model=el('model').value;
    points=dates.map(week=>{
      const rows=subset.filter(r=>r.Week===week);
      return {week,phase:rows[0].Phase,actual:sum(rows,r=>r.Actual),pred:sum(rows,r=>r[model])};
    });
    const e=errors(test,model);
    el('stats').innerHTML=[['Test WAPE',pct(e.wape)],['Test MAE · units',fmt(e.mae)],['Test RMSE · units',fmt(e.rmse)],['Mean bias · units',(e.bias>0?'+':'')+fmt(e.bias)]].map(([l,v])=>`<div><span>${l}</span><strong>${v}</strong></div>`).join('');
    graph(points);
    el('errors').innerHTML=models.map(m=>{
      const score=errors(test,m);
      return `<tr><td>${m===model?'<b>'+m+'</b>':m}</td><td>${pct(errors(val,m).wape)}</td><td>${pct(score.wape)}</td><td>${fmt(score.mae)}</td></tr>`;
    }).join('');
    el('note').textContent='LightGBM had the lowest validation WAPE across all 50 series. It remains the planning model for every filter.';
    const ratio=+el('penalty').value;
    const all=policy.filter(r=>item(r)&&r.Penalty===ratio),selected=all.filter(match);
    const demand=sum(selected,r=>Math.ceil(r.Forecast)),buffer=sum(selected,r=>r.Safety);
    el('stock').innerHTML=`<span>Forecast + safety stock</span><br><b>${fmt(demand)} + ${fmt(buffer)} = ${fmt(demand+buffer)}</b> units`;
    el('why').textContent='A '+ratio+' to 1 penalty targets the '+Math.round(100*ratio/(1+ratio))+'th percentile of validation errors per store and SKU. Forecasts round up to whole units.';
    network(all,match);
  }
  for(const id of ['model','store','item','penalty','cover']) el(id).oninput=draw;
  el('week').oninput=()=>graph(points);
  window.onresize=()=>graph(points);
  draw();
}
start().catch(error=>{el('stats').textContent='Could not load the sales data. Please reload this site over HTTP or HTTPS.'; console.error(error)});
