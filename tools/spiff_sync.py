"""Turns the Wisco spiff log into the one line of SQL that loads spiff pay for the rep pages.
   python3 tools/spiff_sync.py MONTHS_FILE ROWS_FILE LEDGER_FILE

The three files are the log's collections, one JSON document per line, read only. This script audits them and prints
either HOLD with the reasons (exit 1, load nothing) or the SQL to run. The database checks everything again
(spiff_private.load_pay): an inexact copy, a rep gone, or a big jump is held and the last good numbers stay.
Spiff amounts are private: never commit the files, the output or any figure from them."""
import datetime, hashlib, json, os, re, sys
from decimal import Decimal, ROUND_HALF_UP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MONEY = Decimal("0.01")


def read(path):
    return [json.loads(line) for line in open(path, encoding="utf-8") if line.strip().startswith("{") and '"data"' in line]


def num(x):
    if isinstance(x, bool) or not isinstance(x, (int, float, type(None))):
        raise ValueError(f"not a number: {x!r}")
    return Decimal(str(x or 0))


def build(months, rows, ledger, page):
    bad, pay = [], {}
    year = int(re.search(r"(\d{4})\s*$", page["generated"])[1])
    docs = {int(d["id"][5:7]): d["data"] for d in months if d["id"][:4] == str(year)}
    sales = {(r["rep_id"], r["month"]): num(r["net_sales"]) for r in page["monthly"]}
    loaded = [d["colin"]["date"] for d in docs.values() if (d.get("colin") or {}).get("date")]
    through = max(loaded) if loaded else None
    if not docs or not through:
        return ["the log has no months for " + str(year)], None
    stamp = datetime.datetime.strptime(re.search(r"[A-Z][a-z]+ \d+, \d{4}", page["generated"])[0], "%B %d, %Y").date().isoformat()

    def add(rep, month, earned, paid):
        if re.fullmatch(r"W\d{3}", rep or ""):
            cell = pay.setdefault(rep, {}).setdefault(month, [Decimal(0), Decimal(0)])
            cell[0] += earned
            cell[1] += paid
        elif earned or paid:
            bad.append(f"spiff money in month {month} has no rep number")

    for what, group in (("rows", rows), ("ledger", ledger)):
        have = {int(d["id"][5:7]) for d in group if d["id"][:4] == str(year)}
        if have != set(docs):
            bad.append(f"the {what} and the months do not cover the same months")
    for d in rows:
        if d["id"][:4] != str(year):
            continue
        m = int(d["id"][5:7])
        for rep, r in d["data"]["items"].items():
            if r.get("gone"):
                continue
            if r["w"] != rep or int(r["m"][5:7]) != m:
                bad.append(f"{rep} month {m}: the row is filed under the wrong rep or month")
            if r["mode"] == "pct":  # whole dollars, halves away from zero, the same as the log shows
                raw = num(docs[m]["ship"].get(rep)) * num(r["pct"]) / 100
                earned = raw.quantize(Decimal(1), ROUND_HALF_UP)
            elif r["mode"] == "amt":
                earned = num(r["amt"]).quantize(MONEY, ROUND_HALF_UP)
            else:
                bad.append(f"{rep} month {m}: unknown kind of deal")
                continue
            if earned or r["paid"]:
                add(rep, m, earned, num(r["paid"]))
    for d in ledger:
        if d["id"][:4] != str(year):
            continue
        for x in d["data"]["items"].values():
            if x.get("gone"):
                continue
            if x["cat"] == "cash":
                add(x["w"], int(d["id"][5:7]), num(x["amt"]), num(x["amt"]) if x["paid"] else Decimal(0))
            elif x["cat"] not in ("bill", "food"):
                bad.append(f"month {d['id'][5:7]}: a ledger line of a kind this script does not know")
    # Percent deals are paid on shipped sales, so the log's sales must be the rep pages' sales. The open month can
    # differ only while the log and the pages are loaded through different days.
    last = max(docs)
    for m, d in docs.items():
        if m == last and d["colin"].get("date") != stamp:
            continue
        for rep in set(d["ship"]) | {r for r, k in sales if k == m}:
            if abs(num(d["ship"].get(rep)) - sales.get((rep, m), 0)) > MONEY:
                bad.append(f"{rep} month {m}: shipped in the log is not what the rep page has")
    out = {rep: {str(m): [float(v) if v % 1 else int(v) for v in cell] for m, cell in sorted(ms.items())} for rep, ms in sorted(pay.items())}
    if any(r not in page["roster"] for r in out):
        bad.append("a rep with spiffs is not on the roster")
    total = lambda i: sum((c[i] for ms in pay.values() for c in ms.values()), Decimal(0))
    plain = lambda v: float(v) if v % 1 else int(v)
    return bad, {"year": year, "through": through, "earned": plain(total(0)), "paid": plain(total(1)), "reps": out}


if __name__ == "__main__":
    text = open(os.path.join(ROOT, "rep.html"), encoding="utf-8").read()
    page = json.JSONDecoder().raw_decode(text[text.index("{", text.index('id="__dbw"')):])[0]
    problems, data = build(*map(read, sys.argv[1:4]), page)
    if problems:
        print("HOLD\n" + "\n".join(problems))
        sys.exit(1)
    body = json.dumps(data, separators=(",", ":"))
    print(f"select spiff_private.load_pay($spiff${body}$spiff$, '{hashlib.sha256(body.encode()).hexdigest()}');")
