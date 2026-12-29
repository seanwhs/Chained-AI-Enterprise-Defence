"""Tests for the synthetic telemetry generator: determinism, schema, scenario invariants.

All data in these tests is synthetic. Nothing here tests or enables real access.
"""
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "services" / "telemetry-generator"))

import pytest
from generate import DEFAULT_SEED, Generator

ISO_TS = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$")


@pytest.fixture(scope="module")
def events():
    return Generator(DEFAULT_SEED).generate()


def by_type(events, etype):
    return [e for e in events if e["event_type"] == etype]


def test_deterministic_output():
    a = Generator(DEFAULT_SEED).generate()
    b = Generator(DEFAULT_SEED).generate()
    assert json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)


def test_all_event_types_present(events):
    types = {e["event_type"] for e in events}
    assert types == {f"TELEM-{i:03d}" for i in range(1, 15)}


def test_common_fields_and_iso_timestamps(events):
    for e in events:
        assert ISO_TS.match(e["ts"]), e
        assert re.match(r"^evt-[0-9a-f-]{36}$", e["event_id"])
        assert "correlation_id" in e


def test_tscen001_signature_anomaly_accepted(events):
    anomalies = [e for e in by_type(events, "TELEM-001") if e.get("signature_valid") is False]
    assert len(anomalies) >= 2
    assert all(e["result"] == "anomaly" for e in anomalies)


def test_tscen002_workflow_clone_rename(events):
    actions = [(e["action"], e["approved"]) for e in by_type(events, "TELEM-003")]
    assert ("clone", False) in actions and ("rename", False) in actions


def test_tscen003_nested_execution_and_egress(events):
    assert any(e["nested_execution"] for e in by_type(events, "TELEM-005"))
    denied = [e for e in by_type(events, "TELEM-006") if not e["allowed"]]
    assert len(denied) >= 3 and any(e["allowed"] for e in by_type(events, "TELEM-006"))


def test_tscen004_unauthenticated_mcp_and_long_ttl(events):
    mcp = [e for e in by_type(events, "TELEM-008") if e.get("agent_identity") is None]
    assert len(mcp) >= 2 and all(not e["authorized"] for e in mcp)
    issuance = [e for e in by_type(events, "TELEM-009") if e["issuer_auth"] == "None"]
    assert issuance and issuance[0]["ttl_seconds"] == 86400


def test_tscen005_session_bulk_read_746(events):
    bulk = [e for e in by_type(events, "TELEM-007") if e["command"] == "keys" and e["items"] == 746]
    assert bulk and bulk[0]["authenticated"] is False


def test_tscen006_cross_warehouse_reuse(events):
    uses = [e for e in by_type(events, "TELEM-010") if e["login_name"] == "mcp_adw_daily"]
    hosts = {e["client_host"] for e in uses}
    servers = {e["server"] for e in uses}
    assert len(hosts) >= 4 and len(servers) >= 4


def test_tscen007_recon_chain_correlated(events):
    corr_ids = set()
    for e in events:
        if e.get("path") == "/api/openapi.json" or e.get("query_class") == "openquery" or e.get("spec_fetch"):
            corr_ids.add(e["correlation_id"])
    assert len(corr_ids) == 1  # one shared correlation id ties the chain together


def test_tscen008_unverified_customer_reads(events):
    reads = [e for e in by_type(events, "TELEM-013") if e.get("principal") is None]
    assert reads and all(e["application_name"] == "MMAB2B" for e in reads)
    assert sum(e["records_returned"] for e in reads) > 2500


def test_baseline_business_hours(events):
    saml_ok = [e for e in by_type(events, "TELEM-001") if e.get("signature_valid") and e.get("result") == "success"]
    assert saml_ok and all(8 <= int(e["ts"][11:13]) <= 19 for e in saml_ok)
