"""Ting-Tools 统一命令行入口（薄封装）。

只负责把子命令转发到 tools/ 下现有脚本，不包含任何取数、分析或画法逻辑。
各工具原有的 `cd tools/<工具> && python scripts/...` 用法不受影响。
"""
from __future__ import annotations

import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Command:
    script: str  # 相对仓库根
    summary: str
    old_usage: str  # 等价的原命令（在对应工具目录下执行）
    # 底层脚本是否支持 -h/--help（argparse）。不支持的脚本收到 --help 也会直接执行，必须拦截。
    argparse_help: bool = True
    # 位置参数里第几个是路径（用于把相对路径解析成绝对路径）
    path_positionals: tuple[int, ...] = ()
    # 带值的路径选项
    path_options: tuple[str, ...] = ()
    notes: tuple[str, ...] = field(default_factory=tuple)

    @property
    def script_path(self) -> Path:
        return REPO_ROOT / self.script

    @property
    def pack_dir(self) -> Path:
        # tools/<pack>/scripts/x.py -> tools/<pack>
        return self.script_path.parents[1]


GROUPS: dict[str, dict[str, Command]] = {
    "screen": {
        "stock": Command(
            "tools/screen-pack/scripts/generate_stock_html.py",
            "单股 9:16 录屏页 -> episodes/<赛道>/YYYY-MM-DD_主题/",
            "python scripts/generate_stock_html.py <名称或代码> [--theme 主题] [--date YYYY-MM-DD] [--niche finance]",
        ),
        "etf": Command(
            "tools/screen-pack/scripts/generate_etf_episode.py",
            "头部 ETF 持有规模 9:16 录屏页（会重新取数并写出当天期次）",
            "python scripts/generate_etf_episode.py [--reuse <已有期次目录>]",
            argparse_help=False,
            path_options=("--reuse",),
            notes=("此脚本不用 argparse：不带参数就直接生成；只有 --reuse <目录> 一个选项。",),
        ),
    },
    "screener": {
        "analyze": Command(
            "tools/stock-screener/scripts/analyze_symbol.py",
            "单股/多股 PE/PB 分析页（横版，写到 cache/，不是录屏）",
            "python scripts/analyze_symbol.py <名称或代码> [...]",
            path_options=("--symbols-file",),
        ),
        "div-yield": Command(
            "tools/stock-screener/scripts/div_yield.py",
            "全 A 股息率",
            "python scripts/div_yield.py [--top N]",
        ),
        "etf-share": Command(
            "tools/stock-screener/scripts/etf_market_share.py",
            "头部 ETF 持有规模占板块总市值（写到 cache/）",
            "python scripts/etf_market_share.py",
            argparse_help=False,
            notes=("此脚本不接收参数：运行即取数并写出结果。",),
        ),
        "run": Command(
            "tools/stock-screener/scripts/run_screener.py",
            "按 YAML 配置做日线筛选",
            "python scripts/run_screener.py --config <配置>.yaml",
            path_options=("--config",),
        ),
        "low-valuation": Command(
            "tools/stock-screener/scripts/screen_low_valuation.py",
            "低估值筛选",
            "python scripts/screen_low_valuation.py [--pe-max N] [--pb-max N] ...",
        ),
    },
    "trends": {
        "analyze": Command(
            "tools/platform-trends/scripts/analyze_trends.py",
            "跨平台热度（B站/微博/抖音），默认只出数据摘要；录屏才加 --html",
            "python scripts/analyze_trends.py [--json] [--html --theme 今日热度]",
        ),
    },
    "interactive": {
        "": Command(
            "tools/interactive-pack/scripts/cli.py",
            "互动离线包：specs / validate / generate / pack（参数原样转发）",
            "python scripts/cli.py --platform common generate --content examples/sample.json --theme ... --date ... --niche ...",
            path_positionals=(1,),
            path_options=("--content", "--out", "--zip"),
        ),
    },
    "speak": {
        "generate": Command(
            "tools/speak-pack/scripts/generate_speak_html.py",
            "口播 / 跟读 9:16 录屏页 -> episodes/<赛道>/YYYY-MM-DD_主题/",
            "python scripts/generate_speak_html.py <稿件.json> [--theme ...] [--date ...] [--niche ...]",
            path_positionals=(0,),
            path_options=("--media-root",),
        ),
        "serve": Command(
            "tools/speak-pack/scripts/serve_episode.py",
            "用 http 预览口播期次目录",
            "python scripts/serve_episode.py <期次目录> [--port 8777] [--no-open]",
            path_positionals=(0,),
        ),
    },
    "english": {
        "generate": Command(
            "tools/english-pack/scripts/generate_practice.py",
            "英语跟读练习页 -> tools/english-pack/practice/<课程id>/（不写入 episodes/）",
            "python scripts/generate_practice.py [课程.json] [--out 目录]",
            path_positionals=(0,),
            path_options=("--out",),
        ),
        "serve": Command(
            "tools/english-pack/scripts/serve_practice.py",
            "用 http 预览英语跟读练习页",
            "python scripts/serve_practice.py [练习页目录] [--port 8781] [--open]",
            path_positionals=(0,),
        ),
    },
}

GROUP_SUMMARY = {
    "screen": "录屏 HTML（tools/screen-pack）",
    "screener": "选股与 PE/基本面分析（tools/stock-screener）",
    "trends": "跨平台热度（tools/platform-trends）",
    "interactive": "互动离线包（tools/interactive-pack）",
    "speak": "口播 / 跟读录屏（tools/speak-pack）",
    "english": "自用英语跟读练习（tools/english-pack）",
}

GROUP_ALIASES = {
    "screen-pack": "screen",
    "stock-screener": "screener",
    "platform-trends": "trends",
    "interactive-pack": "interactive",
    "speak-pack": "speak",
    "english-pack": "english",
}

PROG = "python -m ting_tools"
HELP_FLAGS = {"-h", "--help"}


def _root_help() -> str:
    lines = [
        f"用法: {PROG} <工具> <子命令> [参数...]",
        f"      python ting.py <工具> <子命令> [参数...]",
        "",
        "Ting-Tools 统一入口：把子命令转发到 tools/ 下现有脚本，参数原样传递。",
        "原来的 `cd tools/<工具> && python scripts/...` 用法不变。",
        "",
        "工具:",
    ]
    width = max(len(g) for g in GROUPS)
    for group, cmds in GROUPS.items():
        lines.append(f"  {group.ljust(width)}  {GROUP_SUMMARY[group]}")
        if list(cmds) != [""]:
            lines.append(f"  {' ' * width}    子命令: {', '.join(cmds)}")
    lines += [
        "",
        "stock-data 是取数库，没有独立脚本入口，由其它工具调用。",
        "",
        f"查看某个工具: {PROG} <工具> --help",
        "相对路径: 先按当前目录找，找不到再按对应工具目录找（与旧用法一致）。",
    ]
    return "\n".join(lines)


def _group_help(group: str) -> str:
    cmds = GROUPS[group]
    lines = [f"{group}: {GROUP_SUMMARY[group]}", ""]
    if list(cmds) == [""]:
        cmd = cmds[""]
        lines += [
            f"用法: {PROG} {group} [参数...]",
            "",
            f"  {cmd.summary}",
            f"  脚本: {cmd.script}",
            f"  原用法（在 {cmd.pack_dir.relative_to(REPO_ROOT).as_posix()} 下）: {cmd.old_usage}",
        ]
        return "\n".join(lines)
    lines.append(f"用法: {PROG} {group} <子命令> [参数...]")
    lines.append("")
    lines.append("子命令:")
    width = max(len(c) for c in cmds)
    for name, cmd in cmds.items():
        lines.append(f"  {name.ljust(width)}  {cmd.summary}")
    lines.append("")
    lines.append("对应原命令:")
    for name, cmd in cmds.items():
        pack = cmd.pack_dir.relative_to(REPO_ROOT).as_posix()
        lines.append(f"  {PROG} {group} {name} ...")
        lines.append(f"    = cd {pack} && {cmd.old_usage}")
        for note in cmd.notes:
            lines.append(f"    注意: {note}")
    return "\n".join(lines)


def _resolve_path(value: str, pack_dir: Path, caller_cwd: Path) -> str:
    if not value:
        return value
    p = Path(value).expanduser()
    if p.is_absolute():
        return value
    if (caller_cwd / p).exists():
        return value  # 与直接在当前目录运行脚本一致
    if (pack_dir / p).exists():
        return str((pack_dir / p).resolve())
    # 尚不存在的输出路径：若上一级目录只在工具目录下存在（如 practice/），按工具目录解析
    parent = p.parent
    if str(parent) not in (".", ""):
        if (pack_dir / parent).is_dir() and not (caller_cwd / parent).exists():
            return str((pack_dir / p).resolve())
    return value


# 各脚本里「后面跟一个值」的选项。解析位置参数序号时要跳过它们的值。
VALUE_OPTIONS = {
    "--theme", "--date", "--niche", "--platform", "--top", "--content", "--out", "--zip",
    "--config", "--vipdoc", "--workers", "--symbols-file", "--title", "--heading", "--lead",
    "--weights", "--pe-max", "--pb-max", "--min-points", "--fetch-workers", "--limit",
    "--port", "--subtitle", "--media-root", "--reuse",
}


def _is_number(tok: str) -> bool:
    try:
        float(tok)
    except ValueError:
        return False
    return True


def _rewrite_paths(args: list[str], cmd: Command, caller_cwd: Path) -> list[str]:
    out: list[str] = []
    positional_index = 0
    i = 0
    after_ddash = False
    while i < len(args):
        tok = args[i]
        if tok == "--" and not after_ddash:
            out.append(tok)
            after_ddash = True
            i += 1
            continue
        if not after_ddash and tok.startswith("-") and tok != "-" and not _is_number(tok):
            name, eq, inline = tok.partition("=")
            if name in cmd.path_options:
                if eq:
                    out.append(name + "=" + _resolve_path(inline, cmd.pack_dir, caller_cwd))
                elif i + 1 < len(args):
                    out.append(tok)
                    out.append(_resolve_path(args[i + 1], cmd.pack_dir, caller_cwd))
                    i += 1
                else:
                    out.append(tok)
            else:
                out.append(tok)
                if not eq and name in VALUE_OPTIONS and i + 1 < len(args):
                    out.append(args[i + 1])  # 选项的值，不是位置参数
                    i += 1
            i += 1
            continue
        if positional_index in cmd.path_positionals:
            out.append(_resolve_path(tok, cmd.pack_dir, caller_cwd))
        else:
            out.append(tok)
        positional_index += 1
        i += 1
    return out


def _run(cmd: Command, args: list[str]) -> int:
    script = cmd.script_path
    if not script.is_file():
        print(f"找不到脚本: {script}", file=sys.stderr)
        return 2
    caller_cwd = Path.cwd()
    forwarded = _rewrite_paths(args, cmd, caller_cwd)
    argv = [sys.executable, str(script), *forwarded]
    try:
        proc = subprocess.run(argv, cwd=str(caller_cwd))
    except KeyboardInterrupt:
        return 130
    return proc.returncode


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args or args[0] in HELP_FLAGS:
        print(_root_help())
        return 0

    group = GROUP_ALIASES.get(args[0], args[0])
    if group not in GROUPS:
        print(f"未知工具: {args[0]}\n", file=sys.stderr)
        print(_root_help(), file=sys.stderr)
        return 2
    rest = args[1:]
    cmds = GROUPS[group]

    # interactive：整个分组原样转发
    if list(cmds) == [""]:
        cmd = cmds[""]
        if not rest:
            print(_group_help(group))
            print()
            return _run(cmd, ["--help"])
        return _run(cmd, rest)

    if not rest or rest[0] in HELP_FLAGS:
        print(_group_help(group))
        return 0

    name = rest[0]
    if name not in cmds:
        print(f"未知子命令: {group} {name}\n", file=sys.stderr)
        print(_group_help(group), file=sys.stderr)
        return 2
    cmd = cmds[name]
    forwarded = rest[1:]

    if not cmd.argparse_help and any(a in HELP_FLAGS for a in forwarded):
        # 底层脚本不识别 --help，收到也会直接执行；这里只打印说明。
        pack = cmd.pack_dir.relative_to(REPO_ROOT).as_posix()
        print(f"{group} {name}: {cmd.summary}")
        print(f"  脚本: {cmd.script}")
        print(f"  原用法（在 {pack} 下）: {cmd.old_usage}")
        for note in cmd.notes:
            print(f"  注意: {note}")
        return 0

    return _run(cmd, forwarded)


if __name__ == "__main__":
    raise SystemExit(main())