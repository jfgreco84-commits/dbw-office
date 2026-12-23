"""Checks that the numbers in rep.html, index.html and board.html agree with each other. Run after every data sync:
   python tools/rep_audit.py
Every month must also tie to the WI total in tools/wi_totals.json (JJ's finals, Colin's latest sheet).
Exit code 1 and a list of problems if anything is off. Prints totals only, never order notes."""
import json, re, os, sys
from datetime import date, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYS = ("sales", "cogs", "returns", "collections", "net_sales")


def load(name, anchor):
    text = open(os.path.join(ROOT, name), encoding="utf-8").read()
    start = text.index("{", text.index(anchor))
    return json.JSONDecoder().raw_decode(text[start:])[0]


def derive(D):
    """The same steps the pages run on open (numbers.js), so only real mismatches are reported."""
    for r in D["monthly"]:
        for k in KEYS:
            r[k] = r.get(k) or 0
        gap = round(r["sales"] - r["returns"] - r["collections"] - r["net_sales"], 2)
        if abs(gap) > 0.005 and round(r["returns"] + gap, 2) >= 0:
            r["returns"] = round(r["returns"] + gap, 2)
        r["mu"] = r["sales"] / r["cogs"] if r["cogs"] > 0 else 0
    for rid in set(D["ytd"]) | {r["rep_id"] for r in D["monthly"]}:
        rows = [r for r in D["monthly"] if r["rep_id"] == rid]
        y = D["ytd"].setdefault(rid, {})
        for k in KEYS:
            y[k] = round(sum(r[k] for r in rows), 2)
        y["gross_profit"] = round(y["sales"] - y["cogs"], 2)
        y["mu"] = y["sales"] / y["cogs"] if y["cogs"] > 0 else 0
    D["comm_ytd"] = {}
    for p in D["payroll"]:
        D["comm_ytd"][p["rep_id"]] = round(D["comm_ytd"].get(p["rep_id"], 0) + (p["grand_total"] or 0), 2)
    return D


def audit(rep, gsm, totals, spiffs=None):
    bad = []
    off = lambda a, b, tol=0.02: abs((a or 0) - (b or 0)) > tol
    for r in rep["monthly"]:
        who = f"{r['rep_id']} month {r['month']}"
        if off(r["sales"] - (r["returns"] or 0) - (r["collections"] or 0), r["net_sales"]):
            bad.append(f"{who}: sales - returns - collections is not net sales")
        if r["cogs"] and off(r["sales"] / r["cogs"], r["mu"], 0.001):
            bad.append(f"{who}: markup is not sales / COGS")
    for rid, y in rep["ytd"].items():
        rows = [r for r in rep["monthly"] if r["rep_id"] == rid]
        for k in KEYS:
            if off(sum(r.get(k) or 0 for r in rows), y.get(k)):
                bad.append(f"{rid}: YTD {k} is not the sum of the months")
    last = max(rep["months"])
    for r in rep["monthly"]:
        m = rep["may_mtd"].get(r["rep_id"])
        if r["month"] == last and m and (off(m["sell"], r["net_sales"]) or off(m["cogs"], r["cogs"])):
            bad.append(f"{r['rep_id']}: MTD block does not match the current month row")
    for rid, total in rep["comm_ytd"].items():
        if off(sum(p["grand_total"] or 0 for p in rep["payroll"] if p["rep_id"] == rid), total):
            bad.append(f"{rid}: YTD commission is not the sum of the checks")
    for rid in rep["rep_apps"]:
        if rid not in rep["roster"] or rid not in rep["ranked"]:
            bad.append(f"{rid}: has a rep app but is missing from the roster or leaderboard")
    for rid, periods in rep["payroll_orders"].items():
        for pd, orders in periods.items():
            seen = [json.dumps(o, sort_keys=True) for o in orders]
            if len(seen) != len(set(seen)):
                bad.append(f"{rid} {pd}: the same order is listed twice")
            for o in orders:
                if off(sum(i.get("comm") or 0 for i in o["items"]), o["comm_total"], 0.06):
                    bad.append(f"{rid} {pd} invoice {o['invoice']}: lines do not add up to the order")
    for m, t in totals["months"].items():
        # A closed month must always tie. The open month ties only while both were loaded through the same day.
        day = t["through"].split("-")
        loaded = date(*map(int, day)).strftime("%B ") + str(int(day[2]))
        if int(m) == last and loaded not in rep["generated"]:
            continue
        got = sum(r["net_sales"] or 0 for r in rep["monthly"] if r["month"] == int(m))
        if off(got, t["net_sales"]):
            bad.append(f"month {m}: reps add up to {got:,.2f} but the WI total is {t['net_sales']:,.2f}")
    if spiffs:
        for rid, months in spiffs["reps"].items():
            if rid not in rep["roster"]:
                bad.append(f"spiffs: {rid} is not on the roster")
            for m, pair in months.items():
                if int(m) not in rep["months"] or len(pair) != 2:
                    bad.append(f"spiffs: {rid} month {m} is not a month on the page")
    for k in ("generated", "monthly", "ytd", "may_mtd", "may_day", "comm_ytd", "bonus_ytd", "roster", "rep_apps"):
        if rep.get(k) != gsm.get(k):
            bad.append(f"rep.html and index.html disagree on {k}")
    checks = lambda d: sorted((p["rep_id"], p["payday"], p["gross_commission"], p["grand_total"]) for p in d["payroll"])
    if checks(rep) != checks(gsm):
        bad.append("rep.html and index.html disagree on the paychecks")
    return bad


def board_audit(rep, html):
    """The sales board's built-in numbers against the rep pages. The board shows the open quarter's months after the
    last closed one it carries (fiscal_month), so shipped = those months and ytd = every month before them."""
    bad, seed = [], html[html.index("var SEED="):html.index("__DBW_SEED_END__")]
    first = int(re.search(r'fiscal_month:"\d{4}-(\d+)"', seed)[1])
    total = lambda rid, k, pick: sum(r.get(k) or 0 for r in rep["monthly"] if rid in (None, r["rep_id"]) and pick(r["month"]))
    before, now, every = (lambda m: m < first), (lambda m: m >= first), (lambda m: True)
    markup = lambda rid, pick: total(rid, "sales", pick) / total(rid, "cogs", pick) if total(rid, "cogs", pick) else 0
    row = r'(W\d+):\{name:"[^"]*",\s*ytd:\s*(-?[\d.]+)\s*,\s*goal:[^,]*,\s*shipped:\s*(-?[\d.]+)\s*,\s*mu:\s*([\d.]+)\s*,\s*mtd_mu:\s*([\d.]+)'
    found = re.findall(row, seed)
    if len(found) != len(re.findall(r'\bW\d+:\{name:', seed)) or not found:
        bad.append("board: a rep row could not be read, so it was not checked")
    for rid, ytd, shipped, mu, mtd_mu in found:
        for what, got, want, tol in (("year before this month", ytd, total(rid, "net_sales", before), 1.01), ("shipped", shipped, total(rid, "net_sales", now), 1.01),
                                     ("year markup", mu, markup(rid, every), 0.002), ("month markup", mtd_mu, markup(rid, now), 0.002)):
            if abs(float(got) - want) > tol:
                bad.append(f"board {rid}: {what} is {float(got):,.4g} but the rep page says {want:,.4g}" if tol < 1 else f"board {rid}: {what} is {float(got):,.0f} but the rep page says {want:,.0f}")
    for r in {r["rep_id"] for r in rep["monthly"] if now(r["month"]) and r["net_sales"]} - {f[0] for f in found} - {"TERM"}:
        bad.append(f"board: {r} shipped this month but is not on the board")
    return bad


def written_audit(rep, js, html):
    """written.js: the reps add up to Jeff's total, and its board baseline is the board's own rep list."""
    W = json.JSONDecoder().raw_decode(js[js.index("{", js.index("const WI_WRITTEN=")):])[0]
    bad = []
    if abs(sum(W["reps"].values()) - W["total"]) > 0.02:
        bad.append("written: the reps do not add up to the sheet total")
    if W["month"] != max(rep["months"]):
        bad.append(f"written: loaded for month {W['month']} but the pages are on month {max(rep['months'])}, so written and float are hidden")
    seed = html[html.index("var SEED="):html.index("__DBW_SEED_END__")]
    for rid in set(re.findall(r"\b(W\d+):\{name:", seed)) - set(W["board"]):
        bad.append(f"written: {rid} is on the board but has no baseline in written.js")
    for rid in set(W["reps"]) - set(W["board"]):
        bad.append(f"written: {rid} has written sales but no board baseline")
    return bad


def date_audit(rep, totals):
    """The date on the pages has to be the day the sales go through, not the day the update ran."""
    m = re.search(r"([A-Z][a-z]+) (\d+), (\d{4})", rep["generated"])
    stamp, last = datetime.strptime(" ".join(m.groups()), "%B %d %Y").date(), max(rep["months"])
    t = totals["months"].get(str(last))
    got = sum(r["net_sales"] or 0 for r in rep["monthly"] if r["month"] == last)
    if t and abs(got - t["net_sales"]) <= 0.02 and stamp != date.fromisoformat(t["through"]):
        return [f"the pages say {rep['generated']} but the sales are still the {t['through']} sheet"]
    return []


if __name__ == "__main__":
    read = lambda name: json.load(open(os.path.join(ROOT, name), encoding="utf-8"))
    spiffs = read("spiffs.json") if os.path.exists(os.path.join(ROOT, "spiffs.json")) else None
    problems = audit(derive(load("rep.html", 'id="__dbw"')), derive(load("index.html", "const D=")), read("tools/wi_totals.json"), spiffs)
    # The bonus table on the GSM page is typed in by month; it has to add up to the yearly bonus in the data.
    page, typed = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read(), {}
    for table in re.findall(r"const [A-Z]{3}_B=\{(.*?)\};", page):
        for rid, amt in re.findall(r"'(W\d+)':([\d.]+)", table):
            typed[rid] = round(typed.get(rid, 0) + float(amt), 2)
    if typed != load("index.html", "const D=")["bonus_ytd"]:
        problems.append("the bonus table on index.html does not add up to bonus_ytd")
    rep, totals = derive(load("rep.html", 'id="__dbw"')), read("tools/wi_totals.json")
    problems += board_audit(rep, open(os.path.join(ROOT, "board.html"), encoding="utf-8").read()) + date_audit(rep, totals)
    problems += written_audit(rep, open(os.path.join(ROOT, "written.js"), encoding="utf-8").read(), open(os.path.join(ROOT, "board.html"), encoding="utf-8").read())
    print("\n".join(problems) if problems else "All rep numbers agree.")
    sys.exit(1 if problems else 0)
