import threading

import pytest

from dyor import analyze_cache


@pytest.fixture(autouse=True)
def _tmp_cache(tmp_path, monkeypatch):
    monkeypatch.setattr(analyze_cache, "_DIR", tmp_path)
    monkeypatch.setattr(analyze_cache, "TTL_S", 3600.0)


def test_key_ignores_case_and_spacing_but_not_options():
    k = analyze_cache.key_for("  Aave ", "class", True, True)
    assert k == analyze_cache.key_for("aave", "class", True, True)
    assert k != analyze_cache.key_for("aave", "stored", True, True)
    assert k != analyze_cache.key_for("aave", "class", True, False)


def test_put_under_several_keys_and_expiry(monkeypatch):
    analyze_cache.put(["a", "b"], {"score": 1})
    assert analyze_cache.get("a") == {"score": 1} and analyze_cache.get("b") == {"score": 1}
    monkeypatch.setattr(analyze_cache, "TTL_S", -1.0)
    assert analyze_cache.get("a") is None


def test_single_flight_computes_once_for_a_burst():
    calls = []
    gate = threading.Event()

    def compute():
        calls.append(1)
        gate.wait(2)
        body = {"ok": True}
        analyze_cache.put(["k"], body)
        return body

    out = []
    threads = [threading.Thread(target=lambda: out.append(analyze_cache.single_flight("k", compute))) for _ in range(5)]
    for t in threads:
        t.start()
    gate.set()
    for t in threads:
        t.join(5)
    assert len(calls) == 1
    assert sorted(c for _, c in out) == [False, True, True, True, True]


def test_an_uncacheable_result_is_not_stored():
    body, cached = analyze_cache.single_flight("x", lambda: None)
    assert body is None and cached is False
    assert analyze_cache.get("x") is None
