import json, os, pathlib, urllib.request
url = "https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=solana,jito-governance-token,jupiter-exchange-solana,raydium,drift-protocol,marinade&order=market_cap_desc"
request = urllib.request.Request(url, headers={"x-cg-pro-api-key": os.environ["COINGECKO_API_KEY"]})
with urllib.request.urlopen(request, timeout=30) as response:
    rows = json.load(response)
if not rows or not isinstance(rows, list):
    raise ValueError("Missing market data")
fields = ["id", "name", "symbol", "current_price", "last_updated"]
pathlib.Path(__file__).with_name("markets.json").write_text(json.dumps([{k: row[k] for k in fields} for row in rows], indent=2)+"\n")


