"""Checks that the numbers in rep.html and index.html agree with each other. Run after every data sync:
   python tools/rep_audit.py
Exit code 1 and a list of problems if anything is off. Prints totals only, never order notes."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYS = ("sales", "cogs", "returns", "collections", "net_sales")


def load(name, anchor):
    text = open(os.path.join(ROOT, name), encoding="utf-8").read()
    start = text.index("{", text.index(anchor))
    return json.JSONDecoder().raw_decode(text[start:])[0]


def audit(rep, gsm):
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
    for k in ("generated", "monthly", "ytd", "may_mtd", "may_day", "comm_ytd", "bonus_ytd", "roster", "rep_apps"):
        if rep.get(k) != gsm.get(k):
            bad.append(f"rep.html and index.html disagree on {k}")
    return bad


if __name__ == "__main__":
    problems = audit(load("rep.html", 'id="__dbw"'), load("index.html", "const D="))
    print("\n".join(problems) if problems else "All rep numbers agree.")
    sys.exit(1 if problems else 0)
