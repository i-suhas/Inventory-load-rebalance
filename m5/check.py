"""Check the published forecast snapshot, including policy optimality."""
from pathlib import Path
import pandas as pd
import numpy as np

root=Path(__file__).resolve().parents[1]/'docs'
df=pd.read_csv(root/'weekly.csv')
plan=pd.read_csv(root/'policy.csv')
keys=['Item','Store']
assert len(df)==1550 and not df.duplicated(keys+['Week']).any()
assert len(plan)==250 and not plan.duplicated(keys+['Penalty']).any()
val,test,future=[df[df.Phase==stage] for stage in ('Validation','Test','Forecast')]
assert len(val)==1300 and len(test)==200 and len(future)==50
assert val.Week.max()<test.Week.min()<future.Week.min() and test.Week.max()<future.Week.min()
assert future.Actual.isna().all()
assert (df['Last week']==df.groupby(keys).Actual.shift()).sum()==1500
models=['XGBoost','LightGBM','Last week']
def wape(data):
    return data[models].sub(data.Actual,axis=0).abs().sum()/data.Actual.sum()
assert wape(val).idxmin()=='LightGBM'
print(wape(test))
for (item,store),group in val.groupby(keys):
    residual=(group.Actual-group.LightGBM).to_numpy()
    rows=plan[(plan.Item==item)&(plan.Store==store)]
    assert len(rows)==5 and rows.Safety.is_monotonic_increasing
    assert (rows.Forecast==future[(future.Item==item)&(future.Store==store)].LightGBM.item()).all()
    diff=np.arange(max(0,int(np.ceil(residual.max())))+1)[:,None]-residual
    for row in rows.itertuples():
        cost=(np.maximum(diff,0)+row.Penalty*np.maximum(-diff,0)).sum(axis=1)
        assert np.isclose(cost[row.Safety],cost.min())
print('All 250 policies minimize validation cost.')
