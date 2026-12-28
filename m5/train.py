"""Reproduce the store-item weekly benchmark from the M5 evaluation history."""
import hashlib, json, sys, zipfile, urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from xgboost import XGBRegressor

OUT = Path(__file__).resolve().parents[1] / 'docs'
URL = 'https://raw.githubusercontent.com/Nixtla/m5-forecasts/main/datasets/m5.zip'
DIGEST = 'cc704ba15d6802f8262e6ec7d4c6041e4ad6366a94365e8c84f721e450eed774'
path = Path(sys.argv[1] if len(sys.argv)>1 else 'm5.zip')
if not path.exists():
    urllib.request.urlretrieve(URL, path)
if hashlib.sha256(path.read_bytes()).hexdigest()!=DIGEST:
    raise ValueError('Unexpected archive. Check source version.')
with zipfile.ZipFile(path) as z:
    calendar = pd.read_csv(z.open('calendar.csv'))
    sales = pd.read_csv(z.open('sales_train_evaluation.csv'),dtype={f'd_{i}':'int16' for i in range(1,1942)})
assert len(sales)==30490
# Select using only a pre-validation period. Align all weeks Monday-Sunday.
food = sales[sales.cat_id=='FOODS']
selection = food.groupby('item_id')[[f'd_{i}' for i in range(1368,1732)]].sum().sum(axis=1)
top = selection.nlargest(5).index
sample = food[food.item_id.isin(top)].sort_values(['item_id','store_id']).reset_index(drop=True)
y = sample.loc[:,'d_3':'d_1941'].to_numpy().reshape(50,277,7).sum(axis=2).T
dates = calendar.date.iloc[2:1948:7].tolist()
assert len(dates)==278 and dates[247]==calendar.date.iloc[1731]
identity = pd.get_dummies(sample[['store_id','item_id']],dtype=int).values

def features(t):
    week = calendar.iloc[2+t*7:9+t*7]
    snap = [week['snap_'+state].sum() for state in sample.state_id]
    return np.column_stack([identity,y[t-1],y[t-2],y[t-4],y[t-52],
        y[t-4:t].mean(0),y[t-8:t].std(0),y[t-13:t].mean(0),
        snap,np.full(50,week.month.iloc[0]),np.full(50,week.event_name_1.count())])

X = np.stack([features(t) for t in range(52,278)])
predictions=[]
for t in range(247,278):
    opts=dict(n_estimators=100,learning_rate=.06,n_jobs=2,random_state=42)
    models=[XGBRegressor(max_depth=5,**opts),LGBMRegressor(num_leaves=21,verbosity=-1,**opts)]
    train=X[:t-52].reshape(-1,X.shape[-1])
    target=y[52:t].ravel()
    assert len(train)==len(target)
    predictions.append(np.stack([m.fit(train,target).predict(X[t-52]) for m in models]+[y[t-1]]))
pred=np.round(np.maximum(predictions,0),2)
errors=pred[:30]-y[247:,None,:]
names=['XGBoost','LightGBM','Last week']
winner=int(np.abs(errors[:26]).sum(axis=(0,2)).argmin())
rows=[]
for i,s in sample.iterrows():
    for j,date in enumerate(dates[247:]):
        rows.append([s.item_id,s.store_id,date,'Validation' if j<26 else 'Test' if j<30 else 'Forecast',
            int(y[j+247,i]) if j<30 else None,*pred[j,:,i].tolist()])
data=pd.DataFrame(rows,columns=['Item','Store','Week','Phase','Actual',*names])
data['Actual']=data.Actual.astype('Int64')
data.to_csv(OUT/'weekly.csv',index=False)
# Minimize h*positive excess + p*shortfall on validation residuals.
plans=[]
for ratio in [1,2,4,9,19]:
    residual=-errors[:26,winner]
    q=ratio/(ratio+1)
    buffer=np.maximum(0,np.ceil(np.sort(residual,axis=0)[int(np.ceil(26*q))-1]))
    # Compare neighboring integer solutions for fractional predictions.
    candidates=np.stack([np.maximum(0,buffer-1),buffer])
    diff=candidates[:,None,:]-residual
    costs=(np.maximum(diff,0)+ratio*np.maximum(-diff,0)).sum(axis=1)
    buffer=candidates[costs.argmin(0),np.arange(50)].astype(int)
    for i,s in sample.iterrows():
        plans.append([s.item_id,s.store_id,ratio,int(buffer[i]),float(pred[-1,winner,i])])
pd.DataFrame(plans,columns=['Item','Store','Penalty','Safety','Forecast']).to_csv(OUT/'policy.csv',index=False)
print(top.tolist(),dates[247],dates[273],dates[277],names[winner])
for a,b in [(0,26),(26,30)]:
    e=errors[a:b]
    print('MAE, WAPE, RMSE, bias',np.abs(e).mean((0,2)),np.abs(e).sum((0,2))/y[247+a:247+b].sum(),np.sqrt((e**2).mean((0,2))),e.mean((0,2)))
