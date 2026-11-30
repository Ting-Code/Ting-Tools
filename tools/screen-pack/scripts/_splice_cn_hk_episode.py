# -*- coding: utf-8 -*-
"""Append A/HK constituent valuation slides into the official ETF episode."""
from __future__ import annotations

import html as html_lib
import json
import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

SCRIPTS = Path(__file__).resolve().parent
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))
from generate_etf_episode import _render_episode  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
EPISODE = ROOT / "episodes" / "finance" / "2026-11-26_头部ETF持有规模"
OLD_EPISODE = ROOT / "episodes" / "finance" / "2026-11-17_头部ETF持有规模"

A_PE_LABEL = "PE（上一季单季扣非年化）"
A_PB_LABEL = "PB（上一季净资产）"
HK_PE_LABEL = "PE（上一季单季归母年化）"
HK_PB_LABEL = "PB（上一季归母净资产）"


def _norm_name(name: str) -> str:
    return (name or "").replace("－", "-").replace("—", "-")


def _fmt_weight(weight: float, user_given: bool = False) -> str:
    if user_given:
        if abs(weight - round(weight)) < 1e-9:
            return "%d%%·用户给定" % int(round(weight))
        text = ("%.4f" % weight).rstrip("0").rstrip(".")
        return "%s%%·用户给定" % text
    return "%.2f%%" % float(weight)


def _title(prefix: str, name: str, weight: float, user_given: bool = False) -> str:
    return "%s %s(%s) 估值" % (prefix, _norm_name(name), _fmt_weight(weight, user_given))


def _pe_now(item: dict, points: list[dict]):
    if item.get("pe") is not None:
        return item["pe"]
    for row in reversed(points):
        if row.get("pe") is not None:
            return row["pe"]
    return None


def _fmt_num(value, nd=2) -> str:
    if value is None:
        return "—"
    return ("%%.%df" % nd) % float(value)


def _script(prefix: str, item: dict, market: str) -> str:
    name = _norm_name(item["name"])
    weight = float(item["weight"])
    user_given = bool(item.get("user_given"))
    wtxt = _fmt_weight(weight, user_given)
    asof = item.get("asof") or "—"
    pe = _fmt_num(item.get("pe"))
    pb = _fmt_num(item.get("pb"))
    note = (item.get("note") or "").strip()
    if market == "hk":
        body = (
            "这一页是%s成分%s，权重%s。\n"
            "红线是PE（上一季单季归母净利年化），蓝线是PB，绿线是港元不复权收盘价。三条轴各自拉满，不是同一刻度。\n"
            "截至%s，PE约%s，PB约%s。港股PE按港币人民币中间价折算口径见分析页。\n"
        ) % (prefix, name, wtxt, asof, pe, pb)
    else:
        body = (
            "这一页是%s成分%s，权重%s。\n"
            "红线是PE（上一季单季扣非年化），蓝线是PB，绿线是不复权收盘价。三条轴各自拉满，不是同一刻度。\n"
            "截至%s，PE约%s，PB约%s。\n"
        ) % (prefix, name, wtxt, asof, pe, pb)
    if user_given:
        body += "长鑫科技权重为用户给定，不是官方披露权重。\n"
    if note:
        body += note + "\n"
    body += "只比较位置，不给操作建议。数据仅供参考。"
    return body


def _to_points(pack_points: list[dict]) -> list[dict]:
    rows = []
    for p in pack_points:
        rows.append(
            {
                "date": p["date"],
                "quarter_end": p.get("quarter_end") or p.get("quarter"),
                "price": p.get("price"),
                "pe": p.get("pe"),
                "pb": p.get("pb"),
                "incomplete": bool(p.get("incomplete", False)),
            }
        )
    return rows


def load_episode(folder: Path) -> tuple[list[dict], list[dict], dict]:
    html_text = (folder / "index.html").read_text(encoding="utf-8")
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    key = "const charts = "
    i = html_text.find(key)
    if i < 0:
        raise RuntimeError("charts not found in %s" % folder)
    charts, _end = json.JSONDecoder().raw_decode(html_text[i + len(key) :])
    slides = []
    for section in re.finditer(
        r'<section class="slide slide-chart"[^>]*data-title="([^"]*)"[^>]*data-script="([^"]*)"',
        html_text,
    ):
        title = html_lib.unescape(section.group(1))
        script = html_lib.unescape(section.group(2)).replace("&#10;", "\n")
        slides.append({"title": title, "tag": "", "script": script})
    if len(slides) != len(charts):
        raise RuntimeError("slide/chart count mismatch: %d vs %d" % (len(slides), len(charts)))
    return slides, charts, meta


def load_group(cache_dir: Path) -> list[dict]:
    summary = json.loads((cache_dir / "summary.json").read_text(encoding="utf-8"))
    html_text = (cache_dir / "index.html").read_text(encoding="utf-8")
    packs = [
        json.loads(m.group(1))
        for m in re.finditer(
            r'<script type="application/json" class="pack">(.*?)</script>',
            html_text,
            re.S,
        )
    ]
    items = summary["items"]
    if len(packs) != len(items):
        raise RuntimeError("%s pack/item mismatch: %d vs %d" % (cache_dir, len(packs), len(items)))
    out = []
    for item, pack in zip(items, packs):
        rec = dict(item)
        rec["points"] = _to_points(pack.get("points") or [])
        out.append(rec)
    return out


def load_hstech_composite(cache_dir: Path | None) -> dict | None:
    if cache_dir is None or not (cache_dir / "episode_chart.json").exists():
        return None
    chart = json.loads((cache_dir / "episode_chart.json").read_text(encoding="utf-8"))
    script_path = cache_dir / "episode_script.txt"
    script = script_path.read_text(encoding="utf-8").strip() if script_path.exists() else ""
    return {"title": "恒生科技估值", "tag": "恒生科技", "script": script, "chart": chart}


def constituent_pages(prefix: str, items: list[dict], market: str) -> tuple[list[dict], list[dict]]:
    slides, charts = [], []
    labels = (HK_PE_LABEL, HK_PB_LABEL) if market == "hk" else (A_PE_LABEL, A_PB_LABEL)
    for item in items:
        title = _title(prefix, item["name"], float(item["weight"]), bool(item.get("user_given")))
        points = item["points"]
        slides.append({"title": title, "tag": prefix, "script": _script(prefix, item, market)})
        charts.append(
            {
                "kind": "val",
                "index": _norm_name(item["name"]),
                "rightName": "",
                "rightKey": "pe",
                "rightKind": "pe",
                "peNow": _pe_now(item, points),
                "peLabel": labels[0],
                "pbLabel": labels[1],
                "points": points,
            }
        )
    return slides, charts


def main() -> int:
    if not EPISODE.exists():
        raise SystemExit("missing new episode folder: %s" % EPISODE)
    if not OLD_EPISODE.exists():
        raise SystemExit("old episode missing, aborting to avoid confusion")

    slides, charts, meta = load_episode(EPISODE)
    official_titles = [s["title"] for s in slides]
    expected = [
        "沪深300持有规模",
        "沪深300基金份额",
        "沪深300申购异动",
        "科创50持有规模",
        "科创50基金份额",
        "科创50申购异动",
        "创业板持有规模",
        "创业板基金份额",
        "创业板申购异动",
        "沪深300估值",
        "科创50估值",
        "创业板估值",
    ]
    if official_titles != expected:
        raise SystemExit("unexpected official pages: %s" % official_titles)

    # already spliced? keep official first 12 and rebuild the rest
    slides = slides[:12]
    charts = charts[:12]

    hstech_items = load_group(ROOT / "cache" / "pe_hstech_leaders_2026-11-26")
    cyb_items = load_group(ROOT / "cache" / "pe_cyb_leaders_2026-11-26")
    star_items = load_group(ROOT / "cache" / "pe_star50_leaders_2026-11-26")
    for item in star_items:
        if item.get("code") == "688825" or item.get("name") == "长鑫科技":
            item["user_given"] = True
            item["weight"] = 13.0

    # Insert 恒生科技估值 after 科创50估值 if a fresh composite exists.
    # Do not reuse the 2026-11-17 composite as if it were today's data.
    composite_dir = ROOT / "cache" / "pe_hstech_2026-11-26"
    composite = load_hstech_composite(composite_dir)
    insert_at = next(i for i, s in enumerate(slides) if s["title"] == "科创50估值") + 1
    if composite is not None:
        slides.insert(insert_at, {"title": composite["title"], "tag": composite["tag"], "script": composite["script"]})
        charts.insert(insert_at, composite["chart"])

    for extra_slides, extra_charts in (
        constituent_pages("恒生科技", hstech_items, "hk"),
        constituent_pages("创业板指", cyb_items, "a"),
        constituent_pages("科创50", star_items, "a"),
    ):
        slides.extend(extra_slides)
        charts.extend(extra_charts)

    asof = meta.get("asof") or "2026-11-26"
    note = (
        "前九页为头部 ETF 规模/份额/异动；随后为沪深300、科创50板块估值"
        + ("、恒生科技组合估值" if composite else "")
        + "和创业板估值；再往后是恒生科技、创业板指、科创50成分估值。"
        "科创50长鑫科技权重为用户给定13%。未纳入美股页面。生成数据仅供参考。"
    )
    page = _render_episode(slides, charts, asof, EPISODE, note)
    print(page)
    print("pages", len(slides))
    for i, s in enumerate(slides, 1):
        print("%02d %s" % (i, s["title"]))
    print("composite", bool(composite))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
