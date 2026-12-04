"""Generate an atomic USD market snapshot from CoinGecko Pro."""
import json
import math
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

API = "https://pro-api.coingecko.com/api/v3"
OUTPUT = Path(__file__).with_name("markets.json")

# Solana addresses and decimals checked against CoinGecko /coins/{id}
# detail_platforms.solana. Use the canonical wrapped SOL mint for swap routing.
ASSETS = {
    "solana": ("So11111111111111111111111111111111111111112", 9, "Network infrastructure", "Crypto"),
    "render-token": ("rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", 8, "Compute infrastructure", "Crypto"),
    "jupiter-exchange-solana": ("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", 6, "Decentralized finance", "Crypto"),
    "jito-governance-token": ("jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", 9, "Liquid staking", "Crypto"),
    "raydium": ("4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", 6, "Decentralized finance", "Crypto"),
    "drift-protocol": ("DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7", 6, "Decentralized finance", "Crypto"),
    "marinade": ("MNDEFzGvMt87ueuHvVU9VcTqsAP5b3fTGPsHuuPA5ey", 9, "Liquid staking", "Crypto"),
    "nvidia-xstock": ("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", 8, "Technology equities", "Tokenized equity"),
    "apple-xstock": ("XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", 8, "Technology equities", "Tokenized equity"),
}

def fetch(path, **params):
    request = Request(f"{API}{path}?{urlencode(params)}", headers={
        "x-cg-pro-api-key": os.environ["COINGECKO_API_KEY"],
        "Accept": "application/json",
    })
    with urlopen(request, timeout=45) as response:
        return json.load(response)


def positive(value):
    return isinstance(value, (int, float)) and math.isfinite(value) and value > 0


def build_row(quote):
    coin_id = quote["id"]
    mint, decimals, sector, asset_class = ASSETS[coin_id]
    if not positive(quote.get("current_price")) or not quote.get("last_updated"):
        raise ValueError(f"Missing current price or timestamp for {coin_id}")
    history = fetch(f"/coins/{coin_id}/market_chart", vs_currency="usd", days=91, interval="daily")
    # Keep only the actual UTC midnight observations. The API appends an
    # intraday quote which otherwise overwrites the comparable daily observation.
    observations = {}
    for timestamp, price in history["prices"]:
        moment = datetime.fromtimestamp(timestamp / 1000, timezone.utc)
        if moment.hour == moment.minute == moment.second == 0 and positive(price):
            observations[moment.date().isoformat()] = price
    if len(observations) < 2:
        raise ValueError(f"Insufficient daily price history for {coin_id}")
    fields = ("id", "symbol", "name", "current_price", "total_volume", "last_updated")
    is_equity = asset_class == "Tokenized equity"
    return {
        **{field: quote[field] for field in fields},
        "mint": mint, "decimals": decimals, "asset_class": asset_class,
        "sector": sector, "executable": not is_equity,
        "eligibility_url": "https://xstocks.com/" if is_equity else None,
        "history": sorted(observations.items()),
    }


def main():
    quotes = fetch("/coins/markets", vs_currency="usd", ids=",".join(ASSETS), order="market_cap_desc")
    if {q["id"] for q in quotes} != set(ASSETS):
        raise ValueError("Incomplete market response; retaining previous snapshot")
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(build_row, quotes))
    pending = OUTPUT.with_suffix(".tmp")
    pending.write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    pending.replace(OUTPUT)


if __name__ == "__main__":
    main()
