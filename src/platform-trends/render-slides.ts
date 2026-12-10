/**
 * platform-trends 9:16 幻灯片（对齐 tools/platform-trends/src/render_slides.py）。
 */
import { figToDiv, type PlotlyFigure } from '../screen-pack/plotly-fig.js';
import type { HotItem, TrendReport } from './analyze.js';

const PLATFORM_LABEL: Record<string, string> = {
  bilibili: 'B站',
  weibo: '微博',
  douyin: '抖音',
};

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escScript(value: string): string {
  return esc(value).replace(/\n/g, '&#10;');
}

function fmtCount(value: unknown): string {
  if (value == null) return '-';
  const number = Number(value);
  if (!Number.isFinite(number)) return '-';
  if (Math.abs(number) >= 10000) {
    return `${parseFloat((number / 10000).toFixed(2))}万`;
  }
  if (Math.abs(number - Math.round(number)) < 1e-6) return String(Math.round(number));
  return number.toFixed(1);
}

function dress(layout: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    template: 'plotly_dark',
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    margin: { l: 40, r: 16, t: 24, b: 36 },
    font: { color: '#abb2bf', size: 12 },
    showlegend: false,
    hoverlabel: { bgcolor: '#282c34', bordercolor: '#3e4451', font: { color: '#abb2bf', size: 12 } },
    xaxis: { automargin: true, showgrid: false, title: null, tickfont: { size: 11, color: '#abb2bf' } },
    yaxis: {
      automargin: true,
      showgrid: true,
      gridcolor: 'rgba(62,68,81,.35)',
      zeroline: false,
      title: null,
      tickfont: { size: 11, color: '#abb2bf' },
      rangemode: 'tozero',
    },
    ...layout,
  };
}

function section(sid: string, title: string, script: string, inner: string, chart: boolean): string {
  const kind = chart ? 'slide slide-chart' : 'slide';
  return `<section class="${kind}" id="${sid}" data-title="${esc(title)}" data-script="${escScript(script)}">${inner}</section>`;
}

function plat(report: TrendReport, name: string) {
  return report.results.find((r) => r.platform === name);
}

function rankList(items: HotItem[], heatLabel: string): string {
  return items
    .map((item) => {
      const rank = item.rank ?? '-';
      const metaBits: string[] = [];
      if (item.author) metaBits.push(item.author);
      if (item.heat != null) metaBits.push(`${heatLabel} ${fmtCount(item.heat)}`);
      if (item.niche && item.niche !== '未标注') metaBits.push(item.niche);
      const meta = metaBits.join(' · ');
      return `<li><span class="n">${esc(rank)}</span><span class="t">${esc(item.title)}</span><span class="m">${esc(meta)}</span></li>`;
    })
    .join('');
}

function cover(theme: string, asof: string, report: TrendReport): string {
  const cards: string[] = [];
  for (const result of report.results) {
    const label = PLATFORM_LABEL[result.platform] || result.platform;
    let value: string;
    let hint: string;
    if (result.error) {
      value = '失败';
      hint = (result.error || '').slice(0, 40);
    } else {
      value = String(result.items.length);
      hint = result.platform === 'bilibili' ? '作品' : '话题/热词';
    }
    cards.push(
      `<div class="card"><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div><div class="hint">${esc(hint)}</div></div>`,
    );
  }
  const topNiche = String(report.summary.top_bili_niche || '—');
  cards.push(
    `<div class="card"><div class="label">B站头部分区</div><div class="value" style="font-size:1.35rem">${esc(topNiche)}</div><div class="hint">按作品数优先</div></div>`,
  );
  const script = [
    '这页看平台上什么在热，不是自己账号后台。',
    `抓取时间 ${asof}。成功 ${report.summary.ok_count} 家，失败 ${report.summary.fail_count} 家。`,
    'B站是作品加分区；微博是热搜；抖音是热词。',
    '热度数值不跨平台相加。',
    '生成数据仅供参考。',
  ].join('\n');
  const inner =
    `<div class="slide-tag"><span>1 / 封面</span><span>${esc(asof)}</span></div>` +
    `<div class="slide-inner"><h1 class="phone-title">${esc(theme)}</h1>` +
    `<p class="sub">B站 · 微博 · 抖音 · 小红书/视频号未接入</p>` +
    `<div class="cards">${cards.join('')}</div></div>`;
  return section('slide-cover', '封面要点', script, inner, false);
}

function bilibiliSlide(report: TrendReport): string {
  const result = plat(report, 'bilibili');
  if (!result || result.error) {
    const err = result?.error || '未抓取';
    return section(
      'slide-bili',
      'B站作品',
      `B站抓取失败。\n${err}`,
      `<div class="slide-tag"><span>2 / B站</span><span>失败</span></div><div class="slide-inner"><h2>B站热门作品</h2><div class="disclaimer">${esc(err)}</div></div>`,
      false,
    );
  }
  const niches = report.bilibili_niches.slice(0, 8);
  const fig: PlotlyFigure = {
    data: [
      {
        type: 'bar',
        x: niches.map((r) => r.niche),
        y: niches.map((r) => r.works),
        marker: { color: '#61afef' },
        customdata: niches.map((r) => [fmtCount(r.views), fmtCount(r.likes)]),
        hovertemplate: '%{x}<br>作品 %{y}<br>播放 %{customdata[0]}<br>点赞 %{customdata[1]}<extra></extra>',
      },
    ],
    layout: dress(),
  };
  const chart = figToDiv(fig, 280);
  const topNiche = niches[0] ? String(niches[0].niche) : '—';
  const script = [
    'B站这一页看热门作品和分区。',
    `头部分区是 ${topNiche}。`,
    '柱高是分区作品数，悬浮看播放和点赞合计。',
    '下面列出榜上前几条作品标题。',
    '只描述这批公开榜，不做操作建议。',
  ].join('\n');
  const inner =
    `<div class="slide-tag"><span>2 / B站</span><span>${result.items.length} 条</span></div>` +
    `<div class="slide-inner"><h2>B站热门 · 分区</h2>` +
    `<div class="panel"><div class="note">柱=分区作品数</div><div class="chart-box">${chart}</div></div>` +
    `<ul class="rank-list" style="max-height:28%;margin-top:6px">${rankList(result.items.slice(0, 5), '播')}</ul></div>`;
  return section('slide-bili', 'B站作品', script, inner, true);
}

function weiboSlide(report: TrendReport): string {
  const result = plat(report, 'weibo');
  if (!result || result.error) {
    const err = result?.error || '未抓取';
    return section(
      'slide-weibo',
      '微博热搜',
      `微博抓取失败。\n${err}`,
      `<div class="slide-tag"><span>3 / 微博</span><span>失败</span></div><div class="slide-inner"><h2>微博热搜</h2><div class="disclaimer">${esc(err)}</div></div>`,
      false,
    );
  }
  const nicheBits = report.weibo_niches.slice(0, 4).map((r) => r.niche).join('、') || '多数条目无分类';
  const script = [
    '微博这一页看热搜话题。',
    `分类分布：${nicheBits}。`,
    '热度是平台原值，不和抖音相加。',
    '只读榜，不给结论。',
  ].join('\n');
  const inner =
    `<div class="slide-tag"><span>3 / 微博</span><span>${result.items.length} 条</span></div>` +
    `<div class="slide-inner"><h2>微博热搜</h2><ul class="rank-list">${rankList(result.items.slice(0, 12), '热')}</ul></div>`;
  return section('slide-weibo', '微博热搜', script, inner, false);
}

function douyinSlide(report: TrendReport): string {
  const result = plat(report, 'douyin');
  if (!result || result.error) {
    const err = result?.error || '未抓取';
    return section(
      'slide-douyin',
      '抖音热词',
      `抖音抓取失败。\n${err}`,
      `<div class="slide-tag"><span>4 / 抖音</span><span>失败</span></div><div class="slide-inner"><h2>抖音热词</h2><div class="disclaimer">${esc(err)}</div></div>`,
      false,
    );
  }
  const top = result.items.slice(0, 10);
  const fig: PlotlyFigure = {
    data: [
      {
        type: 'bar',
        orientation: 'h',
        x: [...top].reverse().map((it) => it.heat || 0),
        y: [...top].reverse().map((it) => it.title.slice(0, 10)),
        marker: { color: '#56b6c2' },
        hovertemplate: '%{y}<br>热度 %{x:,.0f}<extra></extra>',
      },
    ],
    layout: dress(),
  };
  const chart = figToDiv(fig, 320);
  const first = top[0]?.title || '—';
  const script = [
    '抖音这一页是热词榜，不是作品列表。',
    `当前第一是 ${first}。`,
    '赛道标成未标注，因为公开热词接口没有分区。',
    '热度是平台原值。',
  ].join('\n');
  const inner =
    `<div class="slide-tag"><span>4 / 抖音</span><span>${result.items.length} 条</span></div>` +
    `<div class="slide-inner"><h2>抖音热词</h2>` +
    `<div class="panel"><div class="note">热词 · 无分区</div><div class="chart-box">${chart}</div></div></div>`;
  return section('slide-douyin', '抖音热词', script, inner, true);
}

function overlapSlide(report: TrendReport): string {
  const overlaps = report.overlaps.slice(0, 6);
  let extras: string;
  let spoken: string[];
  if (overlaps.length) {
    const blocks: string[] = [];
    spoken = ['跨平台对照只看标题是否相近，不把热度加总。'];
    for (const row of overlaps) {
      const plats = (row.platforms as string[]).map((p) => PLATFORM_LABEL[p] || p).join(' × ');
      const titles = (row.platforms as string[]).map((p) => (row.titles as any)[p]).join(' / ');
      blocks.push(`<p class="sub"><b>${esc(plats)}</b> · ${esc(titles)}</p>`);
      spoken.push(`${plats}：${titles}。`);
    }
    spoken.push('小红书和视频号本期未接入。');
    spoken.push('生成数据仅供参考，不构成任何决策依据。');
    extras = blocks.join('\n');
  } else {
    extras = '<p class="sub">这批榜里没有明显跨平台重合标题。</p>';
    spoken = [
      '这批榜里没有明显跨平台重合标题。',
      '小红书和视频号本期未接入。',
      '生成数据仅供参考，不构成任何决策依据。',
    ];
  }
  const inner =
    `<div class="slide-tag"><span>5 / 对照</span><span>${report.overlaps.length} 组</span></div>` +
    `<div class="slide-inner"><h2>跨平台重合</h2>` +
    `<div class="disclaimer">生成数据仅供参考，不构成任何决策依据。热度不跨平台换算。公开接口可能风控或变更。小红书 / 视频号未接入。</div>` +
    extras +
    `<p class="sub">快捷键：空格/↓ 下一页 · ↑ 上一页 · G 安全区</p></div>`;
  return section('slide-end', '跨平台对照', spoken.join('\n'), inner, false);
}

export function buildSlides(theme: string, asof: string, report: TrendReport): string[] {
  return [
    cover(theme, asof, report),
    bilibiliSlide(report),
    weiboSlide(report),
    douyinSlide(report),
    overlapSlide(report),
  ];
}
