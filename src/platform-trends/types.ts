export type HotKind = 'work' | 'topic';
export type Platform = 'bilibili' | 'weibo' | 'douyin';

export interface HotItem {
  kind: HotKind;
  platform: Platform;
  title: string;
  rank: number | null;
  heat: number | null;
  niche: string;
  url: string;
  author: string;
  extra?: Record<string, unknown>;
}
