from dyor.universe import is_derivative, market_cap_targets


def test_derivatives_are_skipped():
    assert is_derivative({"id": "wrapped-bitcoin", "name": "Wrapped Bitcoin"})
    assert is_derivative({"id": "staked-ether", "name": "Lido Staked Ether"})
    assert is_derivative({"id": "binance-peg-dogecoin", "name": "Binance-Peg Dogecoin"})
    assert not is_derivative({"id": "bitcoin", "name": "Bitcoin"})
    assert not is_derivative({"id": "pepe", "name": "Pepe"})


def test_market_cap_targets_dedupe_and_match():
    rows = [{"id": "bitcoin", "name": "Bitcoin"}, {"id": "aave", "name": "Aave"},
            {"id": "wrapped-bitcoin", "name": "Wrapped Bitcoin"}, {"id": "pepe", "name": "Pepe"},
            {"id": "pepe", "name": "Pepe"}]
    protocols = [{"gecko_id": "aave", "slug": "aave", "category": "Lending", "tvl": 1e10}]
    out = market_cap_targets(rows, protocols, exclude={"bitcoin"})
    assert [t.gecko_id for t in out] == ["aave", "pepe"]
    assert out[0].defillama_slug == "aave" and out[1].defillama_slug is None
