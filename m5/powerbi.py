"""Build a portable Power BI project with a local, embedded M5 snapshot."""
import base64, csv, json, zlib, shutil
from pathlib import Path

root=Path(__file__).resolve().parents[1]
out=root/'powerbi'
report=out/'M5.Report'
model=out/'M5.SemanticModel'
definition=report/'definition'
base='https://developer.microsoft.com/json-schemas/fabric/item/'

def write(path,content):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(content,indent=2)+'\n')
def file(kind,ver,**kwargs):
    return {'$schema':base+'report/definition/'+kind+'/'+ver+'/schema.json',**kwargs}

write(out/'M5.pbip',dict(version='1.0',artifacts=[dict(report=dict(path=report.name))],settings=dict(enableAutoRecovery=True)))
write(report/'definition.pbir',{'$schema':base+'report/definitionProperties/2.0.0/schema.json','version':'4.0','datasetReference':{'byPath':{'path':'../'+model.name}}})
write(model/'definition.pbism',{'$schema':base+'semanticModel/definitionProperties/1.0.0/schema.json','version':'4.0','settings':{}})
write(definition/'version.json',file('versionMetadata','1.0.0',version='2.0.0'))
write(definition/'report.json',file('report','2.0.0',themeCollection={}))
pages=['a1234567890123456789','b1234567890123456789']
write(definition/'pages/pages.json',file('pagesMetadata','1.0.0',pageOrder=pages,activePageName=pages[0]))
tables=[]
def table(name,rows,fields,metrics):
    payload=base64.b64encode(zlib.compress(json.dumps(rows).encode())[2:-4]).decode()
    expr='Json.Document(Binary.Decompress(Binary.FromText("'+payload+'", BinaryEncoding.Base64), Compression.Deflate))'
    schema=', '.join(k+' = '+('text' if k in fields else 'number') for k in rows[0])
    source='Table.FromRecords('+expr+', type table ['+schema+'])'
    cols=[dict(name=k,dataType='string' if k in fields else 'double',sourceColumn=k) for k in rows[0]]
    measures=[dict(name=k,expression=v,formatString='0.00%' if '%' in k else '#,0.00') for k,v in metrics.items()]
    tables.append(dict(name=name,columns=cols,measures=measures,partitions=[dict(name=name,mode='import',source=dict(type='m',expression=source))]))
weekly=[]
for r in csv.DictReader((root/'docs/weekly.csv').open()):
    if r['Phase']!='Test':continue
    a=float(r['Actual'])
    weekly.append(dict(Store=r['Store'],Item=r['Item'],Week=r['Week'],Units=a,XGB=float(r['XGBoost']),LGB=float(r['LightGBM']),Baseline=float(r['Last week'])))
metrics={'Actual sales':'SUM(Sales[Units])','LightGBM forecast':'SUM(Sales[LGB])','XGBoost forecast':'SUM(Sales[XGB])'}
for label,c in [('LightGBM','LGB'),('XGBoost','XGB'),('Naive','Baseline')]:
    metrics[label+' WAPE %']='DIVIDE(SUMX(Sales, ABS(Sales['+c+'] - Sales[Units])), [Actual sales])'
metrics['LightGBM MAE']='AVERAGEX(Sales, ABS(Sales[LGB] - Sales[Units]))'
table('Sales',weekly,['Store','Item','Week'],metrics)
plan=[dict(Store=r['Store'],Item=r['Item'],Demand=float(r['Forecast']),Buffer=int(r['Safety'])) for r in csv.DictReader((root/'docs/policy.csv').open()) if r['Penalty']=='9']
table('Plan',plan,['Store','Item'],{'Next week':'SUM(Plan[Demand])','Safety stock':'SUM(Plan[Buffer])','Target units':'SUMX(Plan, ROUNDUP(Plan[Demand], 0) + Plan[Buffer])'})
write(model/'model.bim',dict(compatibilityLevel=1600,model=dict(culture='en-US',defaultPowerBIDataSourceVersion='powerBI_V3',tables=tables)))
for page,entity in enumerate(['Sales','Plan']):
    directory=definition/'pages'/pages[page]
    label=['Forecast accuracy | 25 Apr – 22 May 2016','Inventory | 23 May 2016 | 9:1 penalty'][page]
    write(directory/'page.json',file('page','2.0.0',name=pages[page],displayName=label,displayOption='FitToPage',height=720,width=1280))
    def visual(i,kind,x,y,w,h,**roles):
        vid=f'{page+1:02}{i:018}'
        def field(k):
            typ='Column' if k in ('Week','Store','Item') else 'Measure'
            return dict(field={typ:dict(Expression=dict(SourceRef=dict(Entity=entity)),Property=k)},queryRef=entity+'.'+k)
        state={key:dict(projections=[field(v) for v in values]) for key,values in roles.items()}
        obj=dict(visualType=kind,query=dict(queryState=state))
        write(directory/'visuals'/vid/'visual.json',file('visualContainer','2.1.0',name=vid,position=dict(x=x,y=y,width=w,height=h,z=i,tabOrder=i),visual=obj))
    visual(1,'slicer',10,10,190,340,Values=['Item'])
    visual(2,'slicer',10,360,190,350,Values=['Store'])
    if page==0:
        visual(3,'lineChart',220,10,1050,310,Category=['Week'],Y=['Actual sales','LightGBM forecast','XGBoost forecast'])
        visual(4,'clusteredColumnChart',220,330,1050,380,Category=['Store'],Y=['LightGBM WAPE %','XGBoost WAPE %','Naive WAPE %'])
    else:
        visual(3,'columnChart',220,10,1050,310,Category=['Store'],Y=['Next week','Safety stock'])
        visual(4,'tableEx',220,330,1050,380,Values=['Store','Item','Next week','Safety stock','Target units'])
shutil.make_archive(str(root/'docs/M5-PowerBI'),'zip',out)
