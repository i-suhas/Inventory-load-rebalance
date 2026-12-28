'use strict';
const products = [
  ['Mobile Phone',80,[180,1100,1690,1400]],
  ['Laptop',40,[95,620,820,490]],
  ['Tablet',55,[1340,710,310,980]],
  ['Headphones',120,[1600,1780,1370,150]],
  ['Smart Watch',65,[1370,220,930,920]]
];
const $ = id => document.getElementById(id);
const names = 'ABCD';
const format = n => n.toLocaleString('en-US');
function balance([,base,stock],percent){
  const daily = [1.5,1.2,.9,.7].map(m=>Math.round(base*m*percent/100));
  const need = daily.map(n=>n*10);
  const left = stock.slice(), actions=[];
  const budget = stock.map((n,i)=>n>500?Math.max(0,Math.min(n-need[i],Math.floor((n-300)/2))):0);
  const order=[0,1,2,3].sort((a,b)=>stock[a]/daily[a]-stock[b]/daily[b]);
  let moved=0,buy=0;
  for(const to of order){
    const donors=order.filter(i=>budget[i]>0 && left[i]>500).sort((a,b)=>budget[b]-budget[a]).slice(0,2);
    for(const from of donors){
      const qty=Math.min(budget[from],need[to]-left[to]);
      if(qty<=0) break;
      left[from]-=qty;
      budget[from]-=qty;
      left[to]+=qty;
      moved+=qty;
      actions.push([names[from]+' → '+names[to],'Transfer',qty]);
    }
    const gap=need[to]-left[to];
    if(gap>0){
      buy+=gap;
      actions.push(['Warehouse '+names[to],left[to]<7*daily[to]?'Urgent purchase':'Purchase',gap]);
    }
  }
  return {stock,left,daily,actions,moved,buy};
}
function risk(days){
  if(days<7) return ['Critical','#ff907e'];
  if(days<10) return ['High','#ffbe83'];
  if(days<14) return ['Medium','#9ebcff'];
  return ['Low','#73e2bd'];
}
let after=false;
function draw(){
  const percent=Number($('demand').value);
  $('multiplier').value=percent+'%';
  const {stock,left,daily,actions,moved,buy}=balance(products[$('product').selectedIndex],percent);
  $('stats').innerHTML=['Initial shortage','Units to move','Units to buy'].map((s,i)=>
    '<div>'+s+'<b>'+format([moved+buy,moved,buy][i])+'</b></div>').join('');
  $('after').setAttribute('aria-pressed',String(after));
  $('before').setAttribute('aria-pressed',String(!after));
  const limit=Math.max(15,...stock.map((v,i)=>Math.ceil(v/daily[i])));
  $('bars').style.setProperty('--target',1000/limit+'%');
  $('bars').innerHTML=(after?left:stock).map((n,i)=>{
    const days=n/daily[i];
    const [level,color]=risk(days);
    return `<div class="data"><strong>Warehouse ${names[i]}</strong><span>${format(n)} units · ${days.toFixed(1)} days</span><em style="color:${color}">${level}</em></div>
      <div class="track"><i style="background:${color};width:${100*days/limit}%"></i></div>`;
  }).join('');
  $('plan').innerHTML=actions.map(([route,action,qty])=>
    `<div class="transfer ${action==='Transfer'?'':'buy'}"><div><strong>${route}</strong>${action}</div><b>${format(qty)} units</b></div>`
  ).join('')||'<p>Every warehouse has at least ten days of stock. No action needed.</p>';
}
products.forEach(([name])=>$('product').add(new Option(name)));
$('product').onchange=$('demand').oninput=draw;
$('before').onclick=()=>{after=false;draw()};
$('after').onclick=()=>{after=true;draw()};
$('reset').onclick=()=>{$('product').selectedIndex=0;$('demand').value=100;after=false;draw()};
draw();
