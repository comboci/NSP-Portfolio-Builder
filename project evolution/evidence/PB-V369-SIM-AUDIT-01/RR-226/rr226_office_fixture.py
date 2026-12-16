"""Loopback-only NSPOffice simulator; synthetic records; never start on a real network."""
import copy
import hashlib
import hmac
import json
import os
import pathlib
import re
import secrets
import socket
import struct
import time
import zlib
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

LAB = pathlib.Path(os.environ["PB_LAB"]).resolve()
PORT = int(os.environ["PB_OFFICE_PORT"])
assert (LAB / ".pb-disposable").read_text().strip() == "PB-V369-SIM-AUDIT-01"
assert [p.split(":")[0].strip() for p in pathlib.Path("/proc/net/dev").read_text().splitlines()[2:]] == ["lo"]
assert len(pathlib.Path("/proc/net/route").read_text().splitlines()) == 1
ROOT = pathlib.Path(__file__).resolve().parents[3]
FIXTURE = json.loads((ROOT / "project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json").read_bytes())["office"]
INSTANCE = os.environ.get("PB_OFFICE_FIXTURE_INSTANCE","")
assert re.fullmatch(r"[a-z0-9-]{0,24}",INSTANCE)
FIXTURE_ROOT = LAB / "data" / ("office-fixture"+("-"+INSTANCE if INSTANCE else ""))
FIXTURE_ROOT.mkdir(exist_ok=True)
CREDS = FIXTURE_ROOT / "secrets.json"
if not CREDS.exists():
    with os.fdopen(os.open(CREDS, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as f:
        json.dump({"username": "pb-sim-reader"+("-"+INSTANCE if INSTANCE else ""), "password": secrets.token_urlsafe(27)}, f)
AUTH = json.loads(CREDS.read_bytes())
IDENTITY = {"id": 9002 if INSTANCE else 9001, "username": AUTH["username"], "surface": "desktop", "mustChangePassword": False, "projectPartyMigrationBlocking": False}
TOKEN = secrets.token_urlsafe(32)
MODE = FIXTURE_ROOT / "mode.json"
ORIGIN = f"http://127.0.0.1:{PORT}"
SHARED = "id countryId countryCode country provinceId province cityId city".split()
FIELDS = {"projects": SHARED + "projectCode projectName propertyName portfolioExportName description hotelStars portfolioYear useInPortfolio systemId".split(),
          "persons": SHARED + "displayName legalName website".split(), "companies": SHARED + "displayName legalName website".split()}
MANDATORY = {"id", "projectCode", "projectName", "displayName", "useInPortfolio", "systemId"}
OPTIONAL = {"portfolioExportName", "description", "website"}
INTEGER = {"id", "countryId", "provinceId", "cityId", "hotelStars", "portfolioYear"}
OPS = {"system": ["eq", "in"], "integer": ["eq", "ne", "in", "gt", "gte", "lt", "lte"],
       "boolean": ["eq", "ne"], "text": ["eq", "ne", "in", "contains", "startsWith"]}
PARTIES = {
    "persons": [{"id": 2001, "displayName": "QA Person Alpha"}, {"id": 2002, "displayName": "QA Person Beta"}],
    "companies": [{"id": 3001, "displayName": "QA Company Alpha"}, {"id": 3002, "displayName": "QA Company Beta"}],
}
RELATION = {
    1001: {"persons": [(2001, "designer", True), (2002, "consultant", False)], "companies": [(3001, "supplier", True)]},
    1002: {"persons": [(2001, "designer", True)], "companies": []},
    1003: {"persons": [], "companies": [(3001, "supplier", True)]},
    1004: {"persons": [(2002, "consultant", True)], "companies": [(3002, "supplier", True)]},
}
PROFILES = [{"id": 1, "name": "QA portfolio"}, {"id": 2, "name": "QA empty"}, {"id": 3, "name": "QA one hotel"}]

def png(width, height, rgb):
    def chunk(name, data):
        return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress((b"\0" + bytes(rgb) * width) * height)) + chunk(b"IEND", b""))

IMAGE_ROWS = {}
for pid in (1001, 1002, 1003):
    IMAGE_ROWS[pid] = []
    for i, (role, w, h, color) in enumerate((
        ("large", 640, 420, (205, 27, 38)), ("small", 100, 80, (20, 167, 61)),
        ("square", 128, 128, (39, 73, 208)), ("rectangle", 320, 100, (217, 152, 15))), 1):
        binary = png(w, h, ((color[0]+pid)%256, color[1], color[2]))
        IMAGE_ROWS[pid].append((dict(role=role, managedFileId=pid*10+i, name=f"synthetic-{pid}-{role}.png",
                                      contentType="image/png", sizeBytes=len(binary), width=w, height=h), binary))

def mode():
    return json.loads(MODE.read_bytes()) if MODE.exists() else {}

def field_type(name):
    return "integer" if name in INTEGER else {"useInPortfolio": "boolean", "systemId": "system"}.get(name, "text")

def operators(name):
    t = field_type(name)
    return OPS[t] + (["isNull", "isNotNull"] if name not in MANDATORY and t != "system" else [])

def schema(entity, config, include_options):
    fields = [dict(name=name, type=field_type(name), sortable=name != "systemId",
                   nullable=name not in MANDATORY, operators=operators(name))
              for name in FIELDS[entity] if not config.get("legacy") or name not in OPTIONAL]
    result = dict(version=1, entity=entity, maxDepth=4, maxNodes=40, maxValues=20, maxPageSize=200, maxPage=10000, fields=fields)
    if not config.get("legacy"):
        result["supportsRelated"] = entity == "projects"
        if include_options and entity == "projects":
            result["options"] = {"systemId": {"complete": True, "items": [
                {"value": s["id"], "label": s["name"]} for s in FIXTURE["systems"]]}}
    geography=config.get("geographyChoices")
    if include_options and entity=="projects" and geography in {"complete","partial"}:
        for field in ("country","province","city"):
            values=sorted({r.get(field) for r in FIXTURE["projects"] if isinstance(r.get(field),str) and r[field]})
            if geography=="partial" and field=="city":
                values=[v for v in values if "مشهد" not in v][:1]
            result["options"][field]={"complete":geography=="complete" or field!="city",
                                      "items":[{"value":v,"label":v} for v in values]}
    variant = config.get("schemaFixtureCase") if entity=="projects" else None
    if variant=="duplicate":
        fields.append(dict(fields[0]))
    elif variant=="unknown":
        fields.append(dict(name="futureSyntheticLabel",type="text",sortable=True,nullable=True,operators=["eq"]))
    elif variant=="wrong-known-type":
        next(x for x in fields if x["name"]=="id")["type"]="text"
    elif variant=="too-many-options":
        result["options"]={"systemId":{"complete":True,"items":[{"value":i+1,"label":"Synthetic option "+str(i+1)} for i in range(1001)]}}
    elif variant=="missing-mandatory":
        fields[:]=[f for f in fields if f["name"]!="projectCode"]
    elif variant=="bad-operator":
        next(x for x in fields if x["name"]=="hotelStars")["operators"]=["contains"]
    return result

def rows(entity, config):
    if entity != "projects":
        return copy.deepcopy(PARTIES[entity])
    data = [dict(row) for row in FIXTURE["projects"] if not row["isArchived"] and not row["isPartyOnly"] and not row["mergedIntoProjectId"]]
    if config.get("extended"):
        data += [dict(data[0], id=i, projectName=f"Synthetic extra {i}", projectCode=f"EXT-{i}", propertyName=f"QA EXT {i}")
                 for i in range(1101, 1176)]
    if config.get("logicWitness"):
        first=data[0]
        data += [
            dict(first,id=1201,projectCode="LOGIC-1201",projectName="QA Mashhad Three",city="مشهد",cityId=1,hotelStars=3,useInPortfolio=True),
            dict(first,id=1202,projectCode="LOGIC-1202",projectName="QA Tehran Five",city="تهران",cityId=2,province="تهران",provinceId=2,hotelStars=5,useInPortfolio=True),
            dict(first,id=1203,projectCode="LOGIC-1203",projectName="QA Unmarked Mashhad Five",city="مشهد",cityId=1,hotelStars=5,useInPortfolio=False)]
    for row in data:
        if config.get("legacy"):
            for name in OPTIONAL:
                row.pop(name, None)
        if config.get("missing") and row["id"] == 1001:
            for name in ("city", "cityId", "hotelStars", "portfolioYear", "description", "systemNames", "systemIds"):
                row.pop(name, None)
    return data

def match(node, row, entity, config, depth=1, count=None):
    if node is None:
        return True
    if count is None:
        count = [0]
    count[0] += 1
    if depth > 4 or count[0] > 40 or not isinstance(node, dict):
        raise ValueError("Invalid filter")
    if set(node) == {"logic", "children"}:
        children, logic = node["children"], node["logic"]
        if not isinstance(children, list) or not children or logic not in {"and", "or"}:
            raise ValueError("Invalid filter group")
        results = [match(child, row, entity, config, depth+1, count) for child in children]
        return all(results) if logic == "and" else any(results)
    if not {"field", "operator"} <= node.keys() or node.keys()-{"field", "operator", "value"}:
        raise ValueError("Invalid filter leaf")
    name, op, rhs = node["field"], node["operator"], node.get("value")
    if name not in FIELDS[entity] or (config.get("legacy") and name in OPTIONAL) or op not in operators(name):
        raise ValueError("Unsupported filter")
    lhs = row.get(name)
    if op in {"isNull", "isNotNull"}:
        return (lhs is None) == (op == "isNull")
    typ = field_type(name)
    valid = {"integer": lambda x: type(x) is int, "system": lambda x: type(x) is int and x > 0,
             "boolean": lambda x: type(x) is bool, "text": lambda x: isinstance(x, str) and len(x) <= 300}[typ]
    if op == "in":
        if not isinstance(rhs, list) or not 1 <= len(rhs) <= 20 or not all(valid(x) for x in rhs):
            raise ValueError("Invalid IN values")
    elif not valid(rhs):
        raise ValueError("Invalid filter value")
    if typ == "system":
        members = row.get("systemIds") or []
        return rhs in members if op == "eq" else any(x in members for x in rhs)
    if lhs is None:
        return False
    if typ == "text":
        lhs = lhs.casefold()
        rhs = [x.casefold() for x in rhs] if op == "in" else rhs.casefold()
    return {"eq": lambda: lhs == rhs, "ne": lambda: lhs != rhs, "in": lambda: lhs in rhs, "gt": lambda: lhs > rhs,
            "gte": lambda: lhs >= rhs, "lt": lambda: lhs < rhs, "lte": lambda: lhs <= rhs, "contains": lambda: rhs in lhs,
            "startsWith": lambda: lhs.startswith(rhs)}[op]()

def query(entity, request, config):
    if set(request)-{"filter", "sort", "descending", "page", "pageSize", "related"}:
        raise ValueError("Unknown request property")
    key, desc = request.get("sort", "id"), request.get("descending", False)
    page, size = request.get("page", 1), request.get("pageSize", 50)
    if key not in FIELDS[entity] or key == "systemId" or type(desc) is not bool or type(page) is not int or type(size) is not int or not 1<=page<=10000 or not 1<=size<=200:
        raise ValueError("Invalid sort/pagination")
    relation = request.get("related")
    if relation is not None and (not isinstance(relation, dict) or set(relation)-{"logic", "includeRows", "persons", "companies"} or entity != "projects" or config.get("legacy")):
        raise ValueError("Unsupported related query")
    selectable = rows(entity, config)
    chosen = []
    for row in selectable:
        if not match(request.get("filter"), row, entity, config):
            continue
        if relation is not None:
            predicates = []
            for name, pool in PARTIES.items():
                spec = relation.get(name)
                if spec is None:
                    continue
                if not isinstance(spec, dict) or set(spec)-{"filter"}:
                    raise ValueError("Invalid relation")
                entries = []
                for party_id, role, current in RELATION.get(row["id"], {}).get(name, []):
                    if not current:
                        continue
                    party = next(x for x in pool if x["id"] == party_id)
                    if match(spec.get("filter"), party, name, config):
                        entries.append({"party": party, "roles": [role]})
                predicates.append(bool(entries))
                if relation.get("includeRows"):
                    row["related" + name.capitalize()] = entries
            logic=relation.get("logic","and")
            if logic not in {"and","or"} or not predicates:
                raise ValueError("Invalid related logic")
            if not (all(predicates) if logic == "and" else any(predicates)):
                continue
        chosen.append(row)
    present = sorted([r for r in chosen if r.get(key) is not None], key=lambda r:r["id"])
    present.sort(key=lambda r:r[key].casefold() if isinstance(r[key],str) else r[key], reverse=desc)
    chosen=present+sorted([r for r in chosen if r.get(key) is None],key=lambda r:r["id"])
    offset=(page-1)*size
    items=chosen[offset:offset+size]
    if config.get("duplicate") and len(items)>1:
        items[1]=items[0]
    return dict(version=1, entity=entity, page=page, pageSize=size, hasMore=offset+size<len(chosen), items=items)

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def send(self, status, data, mime="application/json", headers=None):
        body = json.dumps(data, ensure_ascii=False).encode() if mime=="application/json" else data
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(body)))
        for k,v in (headers or {}).items():
            self.send_header(k,v)
        self.end_headers()
        fault=mode()
        matched=fault.get("faultRoute")==urlsplit(self.path).path
        if matched and fault.get("delayBodySeconds"):
            time.sleep(min(float(fault["delayBodySeconds"]),70))
        if matched and fault.get("halfClose"):
            self.wfile.write(body[:max(1,len(body)//3)])
            self.wfile.flush()
            try:self.connection.shutdown(socket.SHUT_RDWR)
            except OSError:pass
            self.close_connection=True
            print(json.dumps({"method":self.command,"route":urlsplit(self.path).path,"fault":"truncated reply"}),flush=True)
            return
        try:
            self.wfile.write(body)
        except (BrokenPipeError,ConnectionResetError):
            pass
        path = urlsplit(self.path).path
        print(json.dumps({"method":self.command,"route":path if re.fullmatch(r"/api/v1/[a-zA-Z0-9/-]+", path) else "unrecognized",
                          "status":status,"bytes":len(body)}, ensure_ascii=False),flush=True)

    def json_body(self):
        if not self.headers.get("Content-Type","").lower().startswith("application/json"):
            raise ValueError("Expected JSON test body")
        enc = self.headers.get("Transfer-Encoding","").lower()
        if enc == "chunked" and self.headers.get("Content-Length") is None:
            data = bytearray()
            while True:
                line = self.rfile.readline(24)
                if not re.fullmatch(rb"[0-9a-fA-F]{1,8}\r\n", line):
                    raise ValueError("Invalid test chunk length")
                size = int(line,16)
                if size == 0:
                    if self.rfile.readline(24) != b"\r\n":
                        raise ValueError("Unexpected test trailer")
                    break
                if len(data)+size > 65536:
                    raise ValueError("Test body over limit")
                chunk = self.rfile.read(size)
                if len(chunk)!=size or self.rfile.read(2)!=b"\r\n":
                    raise ValueError("Incomplete test chunk")
                data.extend(chunk)
        elif not enc:
            size=int(self.headers.get("Content-Length","0"))
            if not 0<size<=65536:
                raise ValueError("Invalid test request body size")
            data=self.rfile.read(size)
        else:
            raise ValueError("Unsupported test request encoding")
        x=json.loads(data)
        if not isinstance(x,dict):
            raise ValueError("Expected object")
        return x

    def route(self):
        parsed=urlsplit(self.path)
        path,qs=parsed.path,parse_qs(parsed.query)
        method=self.command
        config=mode()
        auth_case=config.get("authFixtureCase")
        if path=="/api/v1/auth/login" and method=="POST":
            p=self.json_body()
            if self.headers.get("Origin") != ORIGIN or p.get("surface")!="desktop" or p.get("username")!=AUTH["username"] or not hmac.compare_digest(str(p.get("password","")),AUTH["password"]):
                return self.send(401,{"ok":False})
            principal=IDENTITY if auth_case!="login-different" else dict(IDENTITY,username="pb-sim-different")
            headers={} if auth_case=="missing-cookie" else {"Set-Cookie":f"NSPOffice.Auth={TOKEN}; Path=/; HttpOnly; SameSite=Strict"}
            return self.send(200,principal,headers=headers)
        jar=cookies.SimpleCookie(self.headers.get("Cookie",""))
        if "NSPOffice.Auth" not in jar or not hmac.compare_digest(jar["NSPOffice.Auth"].value,TOKEN):
            return self.send(401,{"ok":False})
        if path=="/api/v1/auth/me" and method=="GET":
            return self.send(200,dict(IDENTITY,id=9002) if auth_case=="me-different" else IDENTITY)
        if config.get("faultRoute")==path:
            if "delaySeconds" in config:
                time.sleep(min(float(config["delaySeconds"]),70))
            if "faultStatus" in config:
                if not config.get("oneFault"):
                    return self.send(int(config["faultStatus"]),{"syntheticFailure":True})
                one=FIXTURE_ROOT/"one-fault-trigger.json"
                try:one.unlink()
                except FileNotFoundError:pass
                else:return self.send(int(config["faultStatus"]),{"syntheticFailure":True})
        if path=="/api/v1/base/systems" and method=="GET":
            return self.send(200,[dict(x,code=x["name"]) for x in FIXTURE["systems"]])
        m=re.fullmatch(r"/api/v1/portfolio/query/(projects|persons|companies)(/schema)?",path)
        if m:
            entity, variant=m.groups()
            if variant and method=="GET":
                return self.send(200,schema(entity,config,qs.get("includeOptions")!=["false"]))
            if not variant and method=="POST" and self.headers.get("Origin")==ORIGIN:
                result=query(entity,self.json_body(),config)
                bad=config.get("responseFixtureCase") if entity=="projects" else None
                if bad=="wrong-page": result["page"]+=1
                elif bad=="wrong-entity": result["entity"]="companies"
                elif bad=="missing-required-projection" and result["items"]: result["items"][0].pop("projectName",None)
                elif bad=="optional-description-missing" and result["items"]: result["items"][0].pop("description",None)
                elif bad=="invalid-boolean" and result["items"]: result["items"][0]["useInPortfolio"]="yes"
                elif bad=="invalid-system-arrays" and result["items"]: result["items"][0]["systemIds"]=[991,992,993,994]
                elif bad=="one-bounded-oversize": result["opaqueSyntheticPadding"]=" "*((4*1024*1024)+128)
                return self.send(200,result)
        if path=="/api/v1/portfolio/profiles" and method=="GET":
            apparent = [dict(x,id=str(x["id"])) if config.get("legacy") else x for x in PROFILES]
            return self.send(200,apparent)
        if path=="/api/v1/portfolio/projects" and method=="GET":
            profile=qs.get("profileId")
            projects=[r for r in rows("projects",config) if r["useInPortfolio"]]
            eligible = projects if profile==["1"] else projects[:1] if profile==["3"] else []
            if config.get("legacy"):
                eligible=[dict(r,id=str(r["id"])) for r in eligible]
            return self.send(200,eligible)
        m=re.fullmatch(r"/api/v1/projects/([1-9][0-9]*)/images(?:/files/([1-9][0-9]*))?",path)
        if m and method=="GET":
            pid,fid=map(lambda x:int(x) if x else None,m.groups())
            typed=IMAGE_ROWS.get(pid,[])
            if config.get("missingImage") or (config.get("missing") and pid==1001):
                typed=[entry for entry in typed if entry[0]["role"]!="large"]
            if not fid:
                items=[dict(meta,managedFileId=str(meta["managedFileId"])) if config.get("legacy") else dict(meta) for meta,_ in typed]
                if config.get("badRole") and items: items[0]["role"]="qa-unknown"
                if config.get("imageMetadataFault") and pid==1001:
                    for entry in items:
                        if entry["role"]!="large": continue
                        if config["imageMetadataFault"]=="ordinary-dimension-mismatch": entry["width"]+=1
                        if config["imageMetadataFault"]=="advertised-size-beyond-limit": entry["sizeBytes"]=10*1024*1024+1
                return self.send(200,{"items":items})

            for meta,bin in typed:
                if fid==meta["managedFileId"]:
                    variant=config.get("imageFault")
                    payload=bin[:-1] if variant=="short" else b"!" + bin[1:] if variant=="signature" else bin
                    if config.get("reassignAfterFile") and meta["role"]=="large":
                        MODE.write_text(json.dumps(dict(config,missingImage=True,reassignAfterFile=False)))
                    return self.send(200,payload,"text/plain" if variant=="type" else meta["contentType"])
        if method=="PUT" and re.fullmatch(r"/api/v1/projects/[1-9][0-9]*/images/(large|small|square|rectangle)",path):
            return self.send(403,{"denied":True})
        return self.send(404,{"notFound":True})

    def do_GET(self):
        try:
            self.route()
        except (ValueError,TypeError,KeyError,cookies.CookieError):
            self.send(400,{"badRequest":True})

    do_POST = do_GET
    do_PUT = do_GET

if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1",PORT),Handler) as server:
        print(json.dumps({"ready":"synthetic-only","host":"127.0.0.1","port":PORT,
                          "imageDigests":{str(k):{m["role"]:hashlib.sha256(b).hexdigest() for m,b in v} for k,v in IMAGE_ROWS.items()}}),flush=True)
        server.serve_forever()
