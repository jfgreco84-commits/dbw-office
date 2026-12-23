"""Loads one day of numbers into rep.html, index.html, board.html and tools/wi_totals.json.
   python tools/load_daily.py <Colin's DAILY SALES .xlsx> <Jeff's daily numbers .xlsx>
Shipped comes from Colin's "INDIVIDUAL NET TOTALS" sheet, written from Jeff's newest "WI WEEK n" sheet.
Only data values are rewritten, never page code. Order lines are not loaded. Safe to run twice.
It stops without writing if a sheet does not add up. Run tools/rep_audit.py after it. Needs openpyxl.

Do not open board.html in a browser to preview it: the page writes its numbers to the live board when it loads.
Block supabase.co first."""
import json, os, re, sys
from datetime import date, datetime
from zoneinfo import ZoneInfo
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAYS = ["mon", "tue", "wed", "thu", "fri"]
whole = lambda v: int(v + 0.5) if v >= 0 else -int(-v + 0.5)  # 2,302.50 is 2,303, the same as the board
num = lambda v: float(v) if isinstance(v, (int, float)) else 0.0
path = lambda name: os.path.join(ROOT, *name.split("/"))
rid_of = lambda v: str(v or "").strip()


def need(ok, why):
    if not ok:
        sys.exit("Nothing was changed: " + why)


def colin(file):
    ws = next(s for s in openpyxl.load_workbook(file, data_only=True) if s.title.strip() == "INDIVIDUAL NET TOTALS")
    day, reps, total = ws["A1"].value, {}, None
    need(isinstance(day, datetime), "Colin's sheet has no date in A1")
    for row in ws.iter_rows(min_col=1, max_col=8, values_only=True):
        if re.fullmatch(r"W\d{3}", rid_of(row[1])):
            reps[rid_of(row[1])] = dict(zip(("sales", "cogs", "returns", "collections", "net_sales"), (round(num(row[i]), 2) for i in (2, 3, 5, 6, 7))))
        if str(row[0]).strip() == "WI TOTALS":
            total = round(num(row[7]), 2)
    need(reps and total is not None, "Colin's sheet has no Wisconsin block")
    need(abs(sum(r["net_sales"] for r in reps.values()) - total) < 0.02, "Colin's reps do not add up to the WI total")
    return day.date(), reps, total


def jeff(file):
    wb, weeks = openpyxl.load_workbook(file, data_only=True), []
    for ws in wb:
        if re.fullmatch(r"WI WEEK \d+", ws.title.strip()) and isinstance(ws["D3"].value, datetime):
            weeks.append((ws["D3"].value.date(), ws))
    need(weeks, "Jeff's sheet has no WI WEEK tab with dates")
    weeks.sort(key=lambda w: w[0])
    out = [(start, *jeff_week(ws), {c.value.date(): ws.cell(2, c.column).value for c in ws[3][3:8] if isinstance(c.value, datetime)}) for start, ws in weeks]
    return out


def jeff_week(ws):
    reps, totals = {}, None
    for row in ws.iter_rows(min_row=5, max_col=9, values_only=True):
        name = str(row[1] or "").strip()
        week = [round(num(v), 2) for v in row[3:8]]
        if name == "TOTALS":
            totals = week
            break
        if re.fullmatch(r"W\d{3}", rid_of(row[2])):
            reps[rid_of(row[2])] = week
        elif name.startswith("MISC"):
            reps["MISC"] = week
    need(totals is not None, "Jeff's sheet has no TOTALS row")
    need(all(abs(sum(r[i] for r in reps.values()) - totals[i]) < 0.03 for i in range(5)), "Jeff's reps do not add up to the daily totals")
    return reps, totals


def page_data(text, anchor):
    return json.JSONDecoder().raw_decode(text[text.index("{", text.index(anchor)):])[0]


def set_values(block, values):
    for k, v in values.items():
        block, n = re.subn(r'("%s": )-?[\d.]+' % k, lambda m: m[1] + json.dumps(v), block, count=1)
        need(n == 1, "a field is missing on the page: " + k)
    return block


def in_section(text, key, rid, values):
    at = text.index('\n  "%s": {' % key)
    at = text.index('\n    "%s": {' % rid, at)
    end = text.index("}", at)
    return text[:at] + set_values(text[at:end], values) + text[end:]


def load_page(text, anchor, day, reps, selling_day):
    old, month = page_data(text, anchor), day.month
    need(max(old["months"]) == month, "the pages are on another month. A new month is set up by hand")
    for rid, r in reps.items():
        mu = round(r["sales"] / r["cogs"], 4) if r["cogs"] else 0
        m = re.search(r'"rep_id": "%s",\s*"month": %d,[^}]*' % (rid, month), text)
        need(m or not r["net_sales"], rid + " has sales but no row on the page")
        if not m:
            continue
        text = text[:m.start()] + set_values(m[0], {**r, "mu": mu}) + text[m.end():]
        rows = [r if x["month"] == month else x for x in old["monthly"] if x["rep_id"] == rid]
        y = {k: round(sum(x.get(k) or 0 for x in rows), 2) for k in ("sales", "cogs", "returns", "collections", "net_sales")}
        before = old["ytd"].get(rid)
        now = next(x for x in old["monthly"] if x["rep_id"] == rid and x["month"] == month)
        if before and any(abs((now.get(k) or 0) - r[k]) > 0.004 for k in r):
            text = in_section(text, "ytd", rid, {**y, "gross_profit": round(y["sales"] - y["cogs"], 2), "mu": round(y["sales"] / y["cogs"], 4) if y["cogs"] else 0})
        if rid in old["may_mtd"]:
            text = in_section(text, "may_mtd", rid, {"sell": r["net_sales"], "cogs": r["cogs"]})
    if selling_day:
        text = re.sub(r'("may_day": )\d+', lambda m: m[1] + str(selling_day), text, count=1)
    text = text.replace(old["generated"], "Data through %s %d, %d" % (day.strftime("%B"), day.day, day.year), 1)
    return text


def roll_week(block, start, last_week):
    """Moves a block on to the next week: last week's full written goes into mtd_prev and the days start at zero."""
    def rep(m):
        rid = m[1] or "MISC"
        row = re.sub(r"(mtd_prev:)\s*(-?\d+)", lambda x: x[1] + str(int(x[2]) + whole(sum(last_week.get(rid, [])))), m[0], count=1)
        return re.sub(r"week:\{[^}]*\}", "week:{mon:0,tue:0,wed:0,thu:0,fri:0}", row)
    block = re.sub(r"(?:\b(W\d{3})|\brep):\{name:[^\n]*", rep, block)
    return re.sub(r'week_start:"[^"]*"', 'week_start:"%s"' % start, block, count=1)


def load_board(html, data, day, weeks):
    start, written, totals, _ = weeks[-1]
    for name, stop in (("var SEED=", "__DBW_SEED_END__"), ("var MISC_SEED=", "}}};")):
        a = html.index(name)
        b = html.index(stop, a)
        on = date.fromisoformat(re.search(r'week_start:"([^"]*)"', html[a:b])[1])
        if on == start:
            continue
        old = [w for w in weeks if w[0] == on]
        need((start - on).days == 7 and old, "the board is on the week of %s and Jeff's sheet on %s. That has to be fixed by hand" % (on, start))
        html = html[:a] + roll_week(html[a:b], start, old[0][1]) + html[b:]
    a, b = html.index("var SEED="), html.index("__DBW_SEED_END__")
    seed = html[a:b]
    first = int(re.search(r'fiscal_month:"\d{4}-(\d+)"', seed)[1])
    def total(rid, k, pick):
        return sum(r.get(k) or 0 for r in data["monthly"] if rid in (None, r["rep_id"]) and pick(r["month"]))
    def markup(rid, pick):
        c = total(rid, "cogs", pick)
        return round(total(rid, "sales", pick) / c, 4) if c else 0
    before, now, every = (lambda m: m < first), (lambda m: m >= first), (lambda m: True)
    def rep(m):
        rid, row = m[1], m[0]
        for k, v in (("ytd", round(total(rid, "net_sales", before))), ("shipped", round(total(rid, "net_sales", now))), ("mu", markup(rid, every)), ("mtd_mu", markup(rid, now))):
            row = re.sub(r"(\b%s:)\s*-?[\d.]+(\s*,)" % k, lambda x: x[1] + str(v) + x[2], row, count=1)
        if rid in written:
            row = re.sub(r"week:\{[^}]*\}", "week:{" + ",".join("%s:%d" % (d, whole(v)) for d, v in zip(DAYS, written[rid])) + "}", row)
        return row
    seed = re.sub(r"\b(W\d{3}):\{name:[^\n]*", rep, seed)
    missing = [r for r in written if any(written[r]) and r != "MISC" and not re.search(r"\b%s:\{name:" % r, seed)]
    need(not missing, "written sales for a rep who is not on the board: " + ", ".join(missing))
    last = max([i for i, v in enumerate(totals) if v], default=-1)
    seed = re.sub(r"reported_days:\[[^\]]*\]", "reported_days:" + json.dumps(DAYS[:last + 1], separators=(",", ":")), seed)
    seed = re.sub(r",clear_stale:\{day:\"\w+\",reps:\{[^}]*\}\}", "", seed)
    # The office markups count every rep on the pages, the same as the original sheets.
    seed = re.sub(r"mtd_mu:[\d.]+,ytd_mu:[\d.]+\}", "mtd_mu:%s,ytd_mu:%s}" % (markup(None, now), markup(None, every)), seed, count=1)
    html = html[:a] + seed + html[b:]
    if "MISC" in written:
        at = html.index("var MISC_SEED=")
        end = html.index("}}};", at) + 4
        block = html[at:end]
        new = re.sub(r"week:\{[^}]*\}", "week:{" + ",".join("%s:%d" % (d, whole(v)) for d, v in zip(DAYS, written["MISC"])) + "}", block)
        if new != block:
            new = re.sub(r'ver:"[^"]*"', 'ver:"%s_misc"' % day, new, count=1)
            html = html[:at] + new + html[end:]
    return html


def main(sales_file, written_file):
    day, reps, wi = colin(sales_file)
    weeks = jeff(written_file)
    selling_day = next((w[3][day] for w in weeks if isinstance(w[3].get(day), int)), None)
    read = lambda n: open(path(n), encoding="utf-8", newline="").read()
    old = {n: read(n) for n in ("rep.html", "index.html", "board.html", "tools/wi_totals.json")}
    stamp = datetime.strptime(re.search(r"([A-Z][a-z]+ \d+, \d{4})", page_data(old["rep.html"], 'id="__dbw"')["generated"])[1], "%B %d, %Y").date()
    # The desktop push stamps the day it ran. When the sales on the page still tie to a known sheet, that sheet's day counts.
    known = json.loads(old["tools/wi_totals.json"])["months"].get(str(day.month))
    shown = sum(x["net_sales"] for x in page_data(old["rep.html"], 'id="__dbw"')["monthly"] if x["month"] == day.month)
    if known and abs(shown - known["net_sales"]) <= 0.02:
        stamp = min(stamp, date.fromisoformat(known["through"]))
    need(day >= stamp, "this sheet is older than what the pages already show")
    new = {"rep.html": load_page(old["rep.html"], 'id="__dbw"', day, reps, selling_day), "index.html": load_page(old["index.html"], "const D=", day, reps, selling_day)}
    data = page_data(new["rep.html"], 'id="__dbw"')
    new["board.html"] = load_board(old["board.html"], data, day, weeks)
    if new["board.html"] != old["board.html"]:
        new["board.html"] = re.sub(r'BOARD_VER="[^"]*"', 'BOARD_VER="%s"' % datetime.now(ZoneInfo("America/Chicago")).strftime("%Y-%m-%d_%H%M%S"), new["board.html"], count=1)
    t = json.loads(old["tools/wi_totals.json"])
    t["months"][str(day.month)] = {"through": str(day), "net_sales": wi, "source": "Colin %d/%d daily sales" % (day.month, day.day)}
    new["tools/wi_totals.json"] = json.dumps(t, indent=2) + "\n"
    for n, text in new.items():
        if text != old[n]:
            open(path(n), "w", encoding="utf-8", newline="").write(text)
            print("updated", n)
    print("WI shipped through %s: %s" % (day, format(wi, ",.2f")))


if __name__ == "__main__":
    need(len(sys.argv) == 3, "give Colin's file, then Jeff's file")
    main(*sys.argv[1:])
