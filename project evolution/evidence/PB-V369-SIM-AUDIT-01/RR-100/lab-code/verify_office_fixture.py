"""Integration probe for the *simulator*, not Portfolio Builder acceptance."""
import hashlib
import http.cookiejar
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.request

lab=pathlib.Path(os.environ["PB_LAB"])
out=lab/"output"/"RR-095"
out.mkdir(exist_ok=True,parents=True)
root=pathlib.Path(__file__).resolve().parents[3]
fixture=json.loads((root/"project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json").read_bytes())["office"]
state=lab/"data"/"office-fixture"
mode=state/"mode.json"
mode.unlink(missing_ok=True)
origin="http://127.0.0.1:"+os.environ["PB_OFFICE_PORT"]
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
output=[]
def request(path,body=None,status=200,raw=False):
    data=None if body is None else json.dumps(body).encode()
    headers={} if data is None else {"Content-Type":"application/json","Origin":origin}
    try:
        rsp=opener.open(urllib.request.Request(origin+path,data,headers),timeout=4)
    except urllib.error.HTTPError as error:
        rsp=error
    with rsp:
        code=rsp.status; buf=rsp.read(); mime=rsp.headers.get_content_type()
    assert code==status,(path,code,status)
    return (buf,mime) if raw else json.loads(buf)

def check(label,actual,expected):
    assert actual==expected,(label,actual,expected)
    output.append(dict(check=label,observed=actual,expected=expected,status="PASS"))

def leaf(field,operator,value):
    return dict(field=field,operator=operator,value=value)

def projects(body):
    return request("/api/v1/portfolio/query/projects",body)

def query_ids(body):
    return [r["id"] for r in projects(body)["items"]]

with (out/"mock-http.ndjson").open("w") as log:
    p=subprocess.Popen([sys.executable,str(pathlib.Path(__file__).with_name("office_fixture.py"))],stdout=log,stderr=log)
    try:
        for i in range(50):
            try:
                request("/api/v1/auth/me",status=401); break
            except urllib.error.URLError:
                if p.poll() is not None: raise RuntimeError("Simulator exited")
                time.sleep(.04)
        else:
            raise RuntimeError("Simulator not reachable")
        auth=json.loads((state/"secrets.json").read_bytes())
        request("/api/v1/auth/login",dict(username=auth["username"],password="synthetic-wrong",surface="desktop"),401)
        identity=request("/api/v1/auth/login",dict(**auth,surface="desktop"))
        check("desktop_identity_and_cookie_auth",request("/api/v1/auth/me"),identity)
        s=request("/api/v1/portfolio/query/projects/schema")
        check("modern_related",s["supportsRelated"],True)
        check("limits",[s[k] for k in ("maxDepth","maxNodes","maxValues","maxPageSize","maxPage")],[4,40,20,200,10000])
        oracle=fixture["oracle"]; flag=leaf("useInPortfolio","eq",True); five=leaf("hotelStars","eq",5); three=leaf("hotelStars","eq",3); mashhad=leaf("cityId","eq",1)
        for k,flt in [("eligible_ids",flag),("five_star_ids",five),("three_star_ids",three),("mashhad_ids",mashhad),
            ("mashhad_five_star_ids",dict(logic="and",children=[mashhad,five])),("three_or_five_ids",dict(logic="or",children=[three,five]))]:
            check(k,query_ids(dict(page=1,pageSize=50,sort="id",filter=dict(logic="and",children=[flag,flt]))),oracle[k])
        rp=dict(filter=leaf("id","eq",2001)); rc=dict(filter=leaf("id","eq",3001))
        for logic,ids in [("and",[1001]),("or",[1001,1002,1003])]:
            result=projects(dict(filter=flag,related=dict(logic=logic,persons=rp,companies=rc,includeRows=True)))["items"]
            check("related_"+logic,[r["id"] for r in result],ids)
            check("current_person_only_"+logic,[(x["party"]["id"],x["roles"]) for x in result[0]["relatedPersons"]],[(2001,["designer"])])
        mode.write_text(json.dumps({"extended":True}))
        receipts=[projects(dict(filter=flag,page=i,pageSize=50)) for i in (1,2,3)]
        check("pagination_flags",[r["hasMore"] for r in receipts],[True,True,False])
        check("pagination_ids",[x["id"] for r in receipts for x in r["items"]],oracle["eligible_ids"]+list(range(1101,1176)))
        mode.write_text(json.dumps({"legacy":True}))
        s=request("/api/v1/portfolio/query/projects/schema?includeOptions=false")
        check("legacy_field_omission",{"supportsRelated":"supportsRelated" in s,"description":"description" in [x["name"] for x in s["fields"]]},
              {"supportsRelated":False,"description":False})
        check("legacy_profile_id",request("/api/v1/portfolio/profiles")[0]["id"],"1")
        mode.unlink()
        metas=request("/api/v1/projects/1001/images")["items"]
        check("image_roles",[x["role"] for x in metas],["large","small","square","rectangle"])
        digests=[]
        for i,m in enumerate(metas,1):
            buf,mime=request(f"/api/v1/projects/1001/images/files/{m['managedFileId']}",raw=True)
            check("image_type_size_signature_"+m["role"],[mime,len(buf),buf[:8].hex()],["image/png",m["sizeBytes"],"89504e470d0a1a0a"])
            digests.append(hashlib.sha256(buf).hexdigest())
        check("distinct_image_sha256_count",len(set(digests)),4)
        request("/api/v1/projects/1002/images/files/10011",status=404)
        mode.write_text(json.dumps({"missingImage":True,"imageFault":"short"}))
        check("missing_role",[x["role"] for x in request("/api/v1/projects/1001/images")["items"]],["small","square","rectangle"])
        short,mime=request("/api/v1/projects/1001/images/files/10012",raw=True)
        check("size_fault",len(short),metas[1]["sizeBytes"]-1)
        mode.write_text(json.dumps({"faultRoute":"/api/v1/base/systems","faultStatus":503}))
        request("/api/v1/base/systems",status=503)
        mode.unlink()
        check("auth_forbidden_unlisted_writes",request("/api/v1/base/systems",{"ignored":True},status=404),{"notFound":True})
        (out/"results.json").write_text(json.dumps(dict(scope="synthetic mock HTTP only",results=output,sha256_images=digests,count=len(output)),ensure_ascii=False,indent=2)+"\n")
        print(f"PASS {len(output)} mock-only oracle checks, plus asserted 401/404/503 statuses")
    finally:
        mode.unlink(missing_ok=True)
        p.terminate()
        try:
            p.wait(timeout=3)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
