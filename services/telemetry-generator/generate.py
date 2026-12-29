"""Synthetic telemetry generator for the SOC investigation lab.

Produces an entirely synthetic, deterministic event stream covering a normal
baseline plus the eight investigation scenarios defined in the canonical
registry (TSCEN-001..008). All identities, hosts, addresses, and credentials
are fabricated for education. Nothing here describes or enables real access.

Usage:
    python3 generate.py --out content/telemetry/soc-lab.ndjson
    python3 generate.py --format json --scenario TSCEN-004
"""
from __future__ import annotations

import argparse
import json
import random
import sqlite3
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

DEFAULT_SEED = 20261229
BASE_DAY = datetime(2026, 12, 14, 0, 0, 0, tzinfo=timezone.utc)  # Monday

USERS = [
    "jtan.example", "mchen.example", "priya.n.example", "aokafor.example",
    "s.varga.example", "lmoreno.example", "dkeen.example", "h.yildiz.example",
    "archive-sync.example", "rpatel.example", "kolsen.example", "fngata.example",
]
ADMINS = ["dkeen.example", "s.varga.example"]
APP_HOSTS = ["app-01.corp.example", "app-02.corp.example", "svc-sessions.corp.example"]
WAREHOUSES = ["wh-a.sql.example", "wh-b.sql.example", "wh-c.sql.example", "wh-d.sql.example"]
OFFICE_RANGES = ["198.51.100.10", "198.51.100.24", "198.51.100.51"]
ATTACKER_RANGE = "203.0.113.73"  # synthetic external range
INTERNAL_DATA = "10.20.5.11"
MIDDLEWARE = "middleware.corp.example"


def event_id(rng: random.Random) -> str:
    return f"evt-{uuid.UUID(int=rng.getrandbits(128), version=4)}"


def ts(minute_offset: int, second: int = 0) -> str:
    return (BASE_DAY + timedelta(minutes=minute_offset, seconds=second)).isoformat()


class Generator:
    def __init__(self, seed: int = DEFAULT_SEED):
        self.rng = random.Random(seed)
        self.events: list[dict] = []
        self._corr = 0

    def correlation_id(self, prefix: str) -> str:
        self._corr += 1
        return f"corr-{prefix}-{self._corr:04d}"

    def emit(self, etype: str, minute: int, second: int = 0, **fields) -> dict:
        ev = {"event_type": etype, "event_id": event_id(self.rng), "ts": ts(minute, second)}
        ev.update(fields)
        self.events.append(ev)
        return ev

    # ---------- baseline (normal) activity ----------
    def baseline(self) -> None:
        r = self.rng
        for day_start in (480,):  # Monday 08:00 onward (minutes)
            for i in range(120):
                user = r.choice(USERS[:8])
                minute = day_start + r.randint(0, 660)
                corr = self.correlation_id("authn")
                self.emit("TELEM-001", minute, r.randint(0, 59),
                          correlation_id=corr, user=user,
                          assertion_id=f"asr-{r.randint(100000, 999999)}",
                          signature_valid=True, audience="app.corp.example",
                          recipient="https://app.corp.example/saml/acs",
                          result="success", source_ip=r.choice(OFFICE_RANGES))
        for i in range(40):
            self.emit("TELEM-002", 480 + r.randint(0, 660), r.randint(0, 59),
                      correlation_id=self.correlation_id("adm"),
                      user=r.choice(ADMINS), action=r.choice(["login", "config_read"]),
                      target=r.choice(["wf-fx-rate", "cfg-notifications", "cfg-reports"]),
                      )
        for i in range(30):
            self.emit("TELEM-003", 480 + r.randint(0, 660), r.randint(0, 59),
                      correlation_id=self.correlation_id("wf"),
                      actor="svc-deploy.example", action="execute",
                      workflow_before="", workflow_after="wf-nightly-settlement v12", approved=True)
        for i in range(60):
            self.emit("TELEM-004", 480 + r.randint(0, 660), r.randint(0, 59),
                      correlation_id=self.correlation_id("gw"),
                      client_ip=r.choice(OFFICE_RANGES), method="GET",
                      path=r.choice(["/api/v1/rates", "/api/v1/accounts/summary", "/healthz"]),
                      status=r.choice([200, 200, 200, 404]), authenticated=True)
        for i in range(25):
            self.emit("TELEM-005", 480 + r.randint(0, 600), r.randint(0, 59),
                      correlation_id=self.correlation_id("sbx"),
                      sandbox_id=f"sbx-{r.randint(1000, 1999)}",
                      workload_identity="sbx-runner", process="python3 main.py",
                      nested_execution=False, exit_code=0)
            self.emit("TELEM-006", 480 + r.randint(0, 600), r.randint(0, 59),
                      correlation_id="corr-sbx-shared", sandbox_id="sbx-shared",
                      destination="pypi-mirror.corp.example:443", allowed=True,
                      bytes_out=r.randint(2000, 90000))
        for i in range(35):
            self.emit("TELEM-007", 480 + r.randint(0, 660), r.randint(0, 59),
                      correlation_id=self.correlation_id("cache"),
                      client_ip=r.choice(APP_HOSTS), command=r.choice(["get", "set"]),
                      key_pattern=r.choice(["sess:a1b2", "sess:9f3c", "cfg:locale"]),
                      items=1, authenticated=True)
        for wh, host in zip(WAREHOUSES, ["etl-01.corp.example", "etl-01.corp.example", "etl-02.corp.example", "bi-01.corp.example"]):
            for i in range(6):
                self.emit("TELEM-010", 480 + r.randint(0, 660), r.randint(0, 59),
                          correlation_id=self.correlation_id("db"),
                          login_name="etl_rw", server=wh, client_host=host, result="success")
        for i in range(20):
            self.emit("TELEM-012", 480 + r.randint(0, 660), r.randint(0, 59),
                      correlation_id=self.correlation_id("mid"),
                      application_name="MMAB2B", authenticated=True,
                      operation="order.status", spec_fetch=False)
            self.emit("TELEM-013", 480 + r.randint(0, 660), r.randint(0, 59),
                      correlation_id="corr-mid-shared", application_name="MMAB2B",
                      principal="spiffe://partner/mmab2b", record_class="customer",
                      records_returned=r.randint(1, 40), purpose="order-lookup")

    # ---------- scenario anomalies (the "attack night") ----------
    def tscen_001_identity(self) -> None:
        corr = self.correlation_id("s1")
        # 03:12 — dormant account, two assertions failing signature checks, legacy SP accepts them
        for n, aud in enumerate(["legacy-portal.corp.example", "legacy-portal.corp.example"]):
            self.emit("TELEM-001", 192 + n, 12 + n * 7,
                      correlation_id=corr, user="archive-sync.example",
                      assertion_id=f"asr-forged-{n + 1}",
                      signature_valid=False, audience=aud,
                      recipient="https://legacy-portal.corp.example/saml/acs",
                      result="anomaly", source_ip=ATTACKER_RANGE)
        self.emit("TELEM-002", 195, 30, correlation_id=corr,
                  user="archive-sync.example", action="login",
                  target="admin-ui", )
        self.emit("TELEM-014", 196, 0, correlation_id=corr, rule="DETECT-001",
                  severity="critical", summary="Two assertions failed signature validation and produced sessions")

    def tscen_002_workflow(self) -> None:
        corr = self.correlation_id("s2")
        self.emit("TELEM-003", 220, 0, correlation_id=corr,
                  actor="archive-sync.example", action="clone",
                  workflow_before="wf-nightly-settlement v12",
                  workflow_after="wf-nightly-settlement-copy v12", approved=False)
        self.emit("TELEM-003", 221, 0, correlation_id=corr,
                  actor="archive-sync.example", action="rename",
                  workflow_before="wf-nightly-settlement-copy v12",
                  workflow_after="wf-settlement-maint v12", approved=False)
        for n in range(3):
            self.emit("TELEM-003", 230 + n * 60, 0, correlation_id=corr,
                      actor="archive-sync.example", action="execute",
                      workflow_before="", workflow_after="wf-settlement-maint v12", approved=False)
        self.emit("TELEM-014", 222, 0, correlation_id=corr, rule="DETECT-003",
                  severity="high", summary="Production workflow cloned and renamed without approval")

    def tscen_003_sandbox(self) -> None:
        corr = self.correlation_id("s3")
        self.emit("TELEM-005", 245, 0, correlation_id=corr,
                  sandbox_id="sbx-4471", workload_identity="sbx-runner",
                  process="python3 main.py -> /bin/sh (nested)", nested_execution=True, exit_code=0)
        for n in range(3):
            self.emit("TELEM-006", 246 + n, 0, correlation_id=corr,
                      sandbox_id="sbx-4471", destination=f"{INTERNAL_DATA}:1433",
                      allowed=False, bytes_out=0)
        self.emit("TELEM-006", 250, 0, correlation_id=corr,
                  sandbox_id="sbx-4471", destination=f"{INTERNAL_DATA}:1433",
                  allowed=True, bytes_out=1_934_112)  # allowlist misconfiguration lets one through
        self.emit("TELEM-014", 251, 0, correlation_id=corr, rule="DETECT-005",
                  severity="critical", summary="Nested execution in sandbox plus egress retry to data zone")

    def tscen_004_mcp(self) -> None:
        corr = self.correlation_id("s4")
        self.emit("TELEM-008", 260, 0, correlation_id=corr,
                  agent_identity=None, tool="warehouse.query",
                  arguments_summary="SELECT name FROM sys.servers", authorized=False,
                  session_id="mcp-sess-unbound")
        self.emit("TELEM-008", 261, 0, correlation_id=corr,
                  agent_identity=None, tool="warehouse.exec",
                  arguments_summary="OPENQUERY wh-b (redacted)", authorized=False,
                  session_id="mcp-sess-unbound")
        self.emit("TELEM-009", 262, 0, correlation_id=corr,
                  credential_name="MCP_ADW_daily", audience="*", scope="db_datareader+db_writer",
                  ttl_seconds=86400, issuer_auth="None")
        self.emit("TELEM-010", 263, 0, correlation_id=corr,
                  login_name="mcp_adw_daily", server="wh-a.sql.example",
                  client_host="sbx-4471.sandbox.example", result="success")
        self.emit("TELEM-014", 264, 0, correlation_id=corr, rule="DETECT-008",
                  severity="critical", summary="Unauthenticated MCP tool use and 24h credential issuance")

    def tscen_005_sessions(self) -> None:
        corr = self.correlation_id("s5")
        self.emit("TELEM-007", 275, 0, correlation_id=corr,
                  client_ip=ATTACKER_RANGE, command="keys", key_pattern="sess:*",
                  items=746, authenticated=False)  # scenario figure: 746 active JWTs
        self.emit("TELEM-001", 290, 0, correlation_id=corr,
                  user="jtan.example", assertion_id="asr-replayed-746-13",
                  signature_valid=True, audience="legacy-portal.corp.example",
                  recipient="https://legacy-portal.corp.example/saml/acs",
                  result="anomaly", source_ip=ATTACKER_RANGE)  # replayed token use
        for n in range(14):
            self.emit("TELEM-002", 292 + n, 0, correlation_id=corr,
                      user="archive-sync.example", action="config_read",
                      target=f"cfg-mcp/MCP_ADW_daily#{n:02d}")
        self.emit("TELEM-014", 306, 0, correlation_id=corr, rule="DETECT-006",
                  severity="critical", summary="Bulk session-key read from cache (746 items, unauthenticated)")
        self.emit("TELEM-014", 307, 0, correlation_id=corr, rule="DETECT-007",
                  severity="high", summary="Administrative session read 14 configuration objects")

    def tscen_006_database(self) -> None:
        corr = self.correlation_id("s6")
        hosts = ["sbx-4471.sandbox.example", "app-01.corp.example", "bi-01.corp.example", ATTACKER_RANGE]
        for n, (wh, host) in enumerate(zip(WAREHOUSES, hosts)):
            self.emit("TELEM-010", 300 + n * 5, 0, correlation_id=corr,
                      login_name="mcp_adw_daily", server=wh, client_host=host, result="success")
        self.emit("TELEM-014", 321, 0, correlation_id=corr, rule="DETECT-009",
                  severity="critical", summary="Warehouse credential used from four hosts across four warehouses")

    def tscen_007_recon(self) -> None:
        corr = self.correlation_id("s7")
        self.emit("TELEM-004", 315, 0, correlation_id=corr,
                  client_ip=ATTACKER_RANGE, method="GET", path="/api/openapi.json",
                  status=200, authenticated=False)
        self.emit("TELEM-011", 330, 0, correlation_id=corr,
                  server="wh-a.sql.example", login_name="mcp_adw_daily",
                  query_class="metadata", linked_server="", tables="sys.servers")
        for wh in WAREHOUSES[1:]:
            self.emit("TELEM-011", 331 + WAREHOUSES.index(wh), 0, correlation_id=corr,
                      server="wh-a.sql.example", login_name="mcp_adw_daily",
                      query_class="openquery", linked_server=wh, tables="dbo.fz_params")
        self.emit("TELEM-012", 340, 0, correlation_id=corr,
                  application_name=None, authenticated=False,
                  operation="GET /bsp/specification", spec_fetch=True)
        self.emit("TELEM-007", 345, 0, correlation_id=corr,
                  client_ip=ATTACKER_RANGE, command="scan", key_pattern="topo:*",
                  items=88, authenticated=False)
        self.emit("TELEM-014", 350, 0, correlation_id=corr, rule="DETECT-013",
                  severity="high", summary="Unauthenticated access to internal search from external range")

    def tscen_008_sensitive(self) -> None:
        corr = self.correlation_id("s8")
        for n in range(5):
            self.emit("TELEM-013", 340 + n * 2, 0, correlation_id=corr,
                      application_name="MMAB2B", principal=None,
                      record_class=["customer", "pcode"][n % 2],
                      records_returned=[812, 640, 590, 725, 433][n], purpose="unspecified")
        self.emit("TELEM-014", 351, 0, correlation_id=corr, rule="DETECT-012",
                  severity="critical",
                  summary="Customer/pcode records returned with no verified principal (declared app: MMAB2B)")

    def generate(self) -> list[dict]:
        self.baseline()
        self.tscen_001_identity()
        self.tscen_002_workflow()
        self.tscen_003_sandbox()
        self.tscen_004_mcp()
        self.tscen_005_sessions()
        self.tscen_006_database()
        self.tscen_007_recon()
        self.tscen_008_sensitive()
        self.events.sort(key=lambda e: e["ts"])
        return self.events


def write_ndjson(events: list[dict], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for ev in events:
            fh.write(json.dumps(ev, ensure_ascii=False) + "\n")


def write_sqlite(events: list[dict], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()
    conn = sqlite3.connect(path)
    cols = sorted({k for ev in events for k in ev})
    conn.execute("CREATE TABLE events (event_type TEXT, event_id TEXT, ts TEXT, payload JSON)")
    for ev in events:
        conn.execute("INSERT INTO events VALUES (?,?,?,?)",
                     (ev.get("event_type"), ev.get("event_id"), ev.get("ts"), json.dumps(ev)))
    conn.execute("CREATE INDEX idx_events_ts ON events (ts)")
    conn.execute("CREATE INDEX idx_events_type ON events (event_type)")
    conn.commit()
    conn.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate synthetic SOC telemetry (defensive lab only)")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--out", type=Path, help="output NDJSON path")
    parser.add_argument("--sqlite-out", type=Path, help="output SQLite path")
    parser.add_argument("--format", choices=["ndjson", "json"], default="ndjson")
    args = parser.parse_args(argv)

    events = Generator(args.seed).generate()
    if args.out:
        write_ndjson(events, args.out)
    if args.sqlite_out:
        write_sqlite(events, args.sqlite_out)
    if not args.out and not args.sqlite_out:
        for ev in events:
            print(json.dumps(ev, ensure_ascii=False))
    counts: dict[str, int] = {}
    for ev in events:
        counts[ev["event_type"]] = counts.get(ev["event_type"], 0) + 1
    print(f"Generated {len(events)} synthetic events: {json.dumps(counts, sort_keys=True)}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
