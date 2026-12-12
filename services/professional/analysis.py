"""Small, explicitly described analytical models with bounded input and runtime."""
import math
import random
import sqlite3
import statistics as stats
from collections import Counter

from .models import Analysis, Query


def numeric(value):
    try:
        n=float(value)
        return n if math.isfinite(n) and abs(n) <= 1e100 else None
    except (TypeError, ValueError):
        return None


def analyze(data: Analysis):
    if not data.rows or not data.rows[0]:
        raise ValueError("Provide a header row and at least one observation.")
    header,*body=data.rows
    if not body:
        raise ValueError("The dataset has a header and no observations.")
    def value(row,index):
        return row[index].strip() if index<len(row) else ""
    columns=[]
    for i,name in enumerate(header):
        values=[value(r,i) for r in body]
        nums=[v for s in values if (v:=numeric(s)) is not None]
        info={"name":name,"missing":values.count(""),"distinct":len(set(values)-{""}),"numeric":len(nums)}
        if nums:
            info.update(min=min(nums),max=max(nums),mean=stats.mean(nums),median=stats.median(nums),
                        sample_sd=stats.stdev(nums) if len(nums)>1 else None)
        columns.append(info)
    result={"observation_count":len(body),"columns":columns,"method":data.method}
    if data.method=="summary":
        return result
    if max(data.x,data.y)>=len(header):
        raise ValueError("Choose two columns present in the header.")
    pairs=[]
    for row in body:
        x=numeric(value(row,data.x))
        y=value(row,data.y) if data.method=="classification" else numeric(value(row,data.y))
        if x is not None and y is not None and y!="":
            pairs.append((x,y))
    if len(pairs)<4:
        raise ValueError("At least four complete observations are required.")
    result.update(retained=len(pairs),omitted=len(body)-len(pairs))
    if data.method=="clusters":
        if len(set(pairs)) < data.groups:
            raise ValueError("The number of distinct points must reach the requested cluster count.")
        means=[stats.mean(column) for column in zip(*pairs)]
        scales=[stats.pstdev(column) or 1 for column in zip(*pairs)]
        points=[tuple((v-m)/s for v,m,s in zip(pair,means,scales)) for pair in pairs]
        centers=random.Random(42).sample(sorted(set(points)), data.groups)
        for iteration in range(50):
            labels=[min(range(data.groups),key=lambda j:math.dist(point,centers[j])) for point in points]
            groups=[[pt for pt,label in zip(points,labels) if label==i] for i in range(data.groups)]
            updated=[tuple(map(stats.mean,zip(*group))) if group else old for group,old in zip(groups,centers)]
            if centers==updated: break
            centers=updated
        result.update(centers=[[v*s+m for v,s,m in zip(pt,scales,means)] for pt in centers],
                      counts=[labels.count(i) for i in range(data.groups)],iterations=iteration+1,
                      note="K-means on standardized coordinates. Fixed seed 42. Up to 50 iterations.")
        return result
    random.Random(42).shuffle(pairs)
    test_n=max(1,len(pairs)//4)
    test,train=pairs[:test_n],pairs[test_n:]
    result.update(train=len(train),test=len(test),note="Deterministic shuffled holdout (seed 42). Complete rows only.")
    if data.method=="regression":
        xs,ys=zip(*train)
        if min(xs)==max(xs):
            raise ValueError("The training split needs at least two distinct predictor values.")
        slope,intercept=stats.linear_regression(xs,ys)
        predictions=[slope*x+intercept for x,_ in test]
        errors=[p-y for p,(_,y) in zip(predictions,test)]
        denom=sum((y-stats.mean(y0 for _,y0 in test))**2 for _,y in test)
        measures=[slope,intercept,stats.mean(map(abs,errors))]
        if not all(math.isfinite(v) for v in measures): raise ValueError("Numeric values exceed the supported range.")
        result.update(slope=slope,intercept=intercept,mae=measures[-1],
                      r2=1-sum(e*e for e in errors)/denom if denom else None,
                      correlation=stats.correlation(xs,ys) if min(ys)!=max(ys) else None)
    else:
        matrix={}
        correct=0
        for x,y in test:
            nearest=sorted(train,key=lambda pair:abs(pair[0]-x))[:3]
            pred=Counter(label for _,label in nearest).most_common(1)[0][0]
            bucket=matrix.setdefault(y,{})
            bucket[pred]=bucket.get(pred,0)+1
            correct+=pred==y
        result.update(accuracy=correct/len(test),confusion=matrix,
                      classifier="3-nearest neighbors, one numeric predictor. Confusion rows are observed labels.")
    return result


SQL_FUNCTIONS=set("abs avg ceil ceiling char coalesce concat count date datetime floor format glob group_concat hex ifnull instr julianday length like lower ltrim max min nullif printf replace round rtrim strftime substr substring sum time total trim typeof unicode unixepoch upper".split())
# Arbitrary formatting and aggregation can allocate before a progress callback fires.
SQL_FUNCTIONS-= {"format","printf","group_concat","concat","hex"}


def query(data:Query):
    if not data.rows or not data.rows[0]:
        raise ValueError("Load a dataset with a header row first.")
    conn=sqlite3.connect(":memory:")
    try:
        names=[]
        for i,col in enumerate(data.rows[0],1):
            name=col.strip()[:100] or f"column_{i}"
            base=name
            suffix=1
            while name.lower() in [n.lower() for n in names]:
                suffix+=1
                name=f"{base}_{suffix}"
            names.append(name)
        quoted=[ '"' + name.replace('"','""') + '"' for name in names]
        conn.execute("CREATE TABLE data ("+",".join(quoted)+")")
        def coerce(v):
            n=numeric(v)
            return n if n is not None else (v if v else None)
        conn.executemany("INSERT INTO data VALUES ("+",".join("?" for _ in names)+")",
                         [[coerce(row[j]) if j<len(row) else None for j in range(len(names))] for row in data.rows[1:]])
        conn.setlimit(sqlite3.SQLITE_LIMIT_LENGTH,65536)
        conn.setlimit(sqlite3.SQLITE_LIMIT_EXPR_DEPTH,60)
        conn.setlimit(sqlite3.SQLITE_LIMIT_COLUMN,128)
        conn.setlimit(sqlite3.SQLITE_LIMIT_COMPOUND_SELECT,8)
        allowed={sqlite3.SQLITE_SELECT,sqlite3.SQLITE_READ}
        def authorize(action,first,second,db,source):
            permitted=(action in allowed or (action==sqlite3.SQLITE_FUNCTION and (second or "").lower() in SQL_FUNCTIONS))
            if action==sqlite3.SQLITE_READ and first!="data":
                permitted=False
            return sqlite3.SQLITE_OK if permitted else sqlite3.SQLITE_DENY
        conn.set_authorizer(authorize)
        calls=0
        def budget():
            nonlocal calls
            calls+=1
            return calls>250
        conn.set_progress_handler(budget,1000)
        cur=conn.execute(data.sql)
        if not cur.description:
            raise ValueError("Enter a SELECT query.")
        rows=cur.fetchmany(501)
        return {"headers":[desc[0] for desc in cur.description],"rows":rows[:500],"truncated":len(rows)>500,"table_columns":names}
    finally:
        conn.close()
