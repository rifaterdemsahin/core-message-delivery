"""Static site + feedback + per-section comments. Standard library only.

Storage: Azure Blob Storage when AZURE_BLOB_URL + AZURE_BLOB_SAS are set
(container URL + container SAS), otherwise JSON files under $DATA_DIR.

POST /api/feedback            -> save a feedback document
GET  /api/feedback?key=K      -> list feedback (K must equal $FEEDBACK_READ_KEY)
POST /api/comments            -> {page, thread, name, text}; saves one comment
GET  /api/comments?page=P     -> {backend, threads: {thread: [comments]}}
"""
import hmac, json, os, re, secrets, threading, time, urllib.error, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, quote

ROOT = os.path.dirname(os.path.abspath(__file__)) + "/public"
DATA = os.environ.get("DATA_DIR", "/data")
READ_KEY = os.environ.get("FEEDBACK_READ_KEY", "")
BLOB_URL = os.environ.get("AZURE_BLOB_URL", "").rstrip("/")
BLOB_SAS = os.environ.get("AZURE_BLOB_SAS", "").lstrip("?")
AZURE = bool(BLOB_URL and BLOB_SAS)
MAX_BODY = 64 * 1024
PAGES = {"index", "why", "short", "beats", "arguments", "comebacks", "origin", "ideas", "pillar", "mine"}
THREAD_RE = re.compile(r"^[a-z0-9][a-z0-9:_-]{0,79}$")
LOCK = threading.Lock()
CACHE = {}  # page -> (expires, threads)
CACHE_TTL = 20


# ---------------- storage ----------------
def _blob(path, method="GET", body=None, query=""):
    url = f"{BLOB_URL}/{quote(path)}?{query + '&' if query else ''}{BLOB_SAS}" if path else f"{BLOB_URL}?{query}&{BLOB_SAS}"
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header("x-ms-version", "2021-08-06")
    if method == "PUT":
        req.add_header("x-ms-blob-type", "BlockBlob")
        req.add_header("Content-Type", "application/json; charset=utf-8")
    with urllib.request.urlopen(req, timeout=15) as r:
        return r.read()


def put_json(path, obj):
    raw = json.dumps(obj, ensure_ascii=False).encode()
    if AZURE:
        _blob(path, "PUT", raw)
    else:
        full = os.path.join(DATA, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with LOCK, open(full, "wb") as f:
            f.write(raw)


def list_json(prefix):
    """Return all JSON docs whose path starts with prefix."""
    if AZURE:
        names, marker = [], ""
        while True:
            q = f"restype=container&comp=list&prefix={quote(prefix)}" + (f"&marker={quote(marker)}" if marker else "")
            root = ET.fromstring(_blob("", query=q))
            names += [n.text for n in root.iter("Name")]
            marker = (root.findtext("NextMarker") or "").strip()
            if not marker:
                break
        with ThreadPoolExecutor(8) as ex:
            out = list(ex.map(lambda n: json.loads(_blob(n)), names))
        return out
    base = os.path.join(DATA, prefix)
    out = []
    for dirpath, _, files in os.walk(base):
        for fn in files:
            if fn.endswith(".json"):
                with open(os.path.join(dirpath, fn), encoding="utf-8") as f:
                    out.append(json.load(f))
    return out


def new_id():
    return time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + "-" + secrets.token_hex(4)


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# ---------------- HTTP ----------------
class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".md": "text/plain; charset=utf-8", ".tsv": "text/plain; charset=utf-8",
                      ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                      ".css": "text/css; charset=utf-8"}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            raise ValueError("body too large or empty")
        data = json.loads(self.rfile.read(n))
        if not isinstance(data, dict):
            raise ValueError("expected an object")
        return data

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            data = self._body()
        except Exception as e:
            return self._json(400, {"error": str(e) or "invalid json"})
        try:
            if path == "/api/feedback":
                rid = new_id()
                put_json(f"feedback/{rid}.json", {"id": rid, "ts": now(), "feedback": data})
                return self._json(200, {"ok": True, "id": rid, "backend": "azure" if AZURE else "volume"})
            if path == "/api/comments":
                page, thread = str(data.get("page", "")), str(data.get("thread", ""))
                text = str(data.get("text", "")).strip()[:3000]
                name = str(data.get("name", "")).strip()[:80]
                if page not in PAGES or not THREAD_RE.match(thread) or not text:
                    return self._json(400, {"error": "need a valid page, thread and text"})
                c = {"id": new_id(), "ts": now(), "page": page, "thread": thread, "name": name, "text": text}
                put_json(f"comments/{page}/{thread}/{c['id']}.json", c)
                CACHE.pop(page, None)
                return self._json(200, {"ok": True, "comment": c, "backend": "azure" if AZURE else "volume"})
        except urllib.error.HTTPError as e:
            return self._json(502, {"error": f"storage error {e.code}"})
        except Exception as e:
            return self._json(500, {"error": "storage unavailable"})
        return self._json(404, {"error": "not found"})

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == "/api/feedback":
            key = (q.get("key") or [""])[0]
            if not READ_KEY or not hmac.compare_digest(key, READ_KEY):
                return self._json(401, {"error": "unauthorized"})
            rows = sorted(list_json("feedback/"), key=lambda r: r.get("ts", ""))
            # legacy JSONL from before blob storage
            legacy = os.path.join(DATA, "feedback.jsonl")
            if os.path.exists(legacy):
                with open(legacy, encoding="utf-8") as f:
                    rows = [json.loads(l) for l in f if l.strip()] + rows
            return self._json(200, {"count": len(rows), "backend": "azure" if AZURE else "volume", "items": rows})
        if u.path == "/api/comments":
            page = (q.get("page") or [""])[0]
            if page not in PAGES:
                return self._json(400, {"error": "unknown page"})
            hit = CACHE.get(page)
            if hit and hit[0] > time.time():
                threads = hit[1]
            else:
                try:
                    threads = {}
                    for c in sorted(list_json(f"comments/{page}/"), key=lambda c: c.get("ts", "")):
                        threads.setdefault(c["thread"], []).append(c)
                except Exception:
                    return self._json(502, {"error": "storage unavailable"})
                CACHE[page] = (time.time() + CACHE_TTL, threads)
            return self._json(200, {"backend": "azure" if AZURE else "volume", "threads": threads})
        if u.path == "/healthz":
            return self._json(200, {"ok": True, "backend": "azure" if AZURE else "volume"})
        return super().do_GET()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"listening on :{port} storage={'azure' if AZURE else 'volume'}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
