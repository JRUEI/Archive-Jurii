'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { EpisodeData, EpisodeCard, EpisodeHead } from '@/lib/markdown';
import { ChevronLeft, ChevronRight, Download, LoaderCircle, Maximize, Play } from 'lucide-react';
import { clock, extractYouTubeId, formatDuration, parseDate, timeToSeconds, weekdayOf } from '@/lib/format';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useTheme } from 'next-themes';
import { MISSING_THUMB_WIDTH } from './EpisodeThumb';
import { MUTED, OUTLINE_BUTTON, ROUND_BUTTON, ROW_LINK, SideHeading, SOLID_BUTTON, TAG, TAG_ON_TINT } from './PageParts';

interface PaginatedCard {
  tag: string;
  title: string;
  content: string[];
  contentChunk: string[];
  displayTitle: string;
  /** 單一條目就超過一張卡時的字級縮放，避免內容被裁掉 */
  scale: number;
  /** 該段在影片的開始時間碼，一段切成幾張時每張都帶 */
  time?: string;
  /** 版面有餘裕時從當段抽出的代表引文 */
  pullQuote?: string;
}

interface SummaryPage {
  points: { num: string; text: string }[];
  scale: number;
  page: number;
  total: number;
  showTailNote: boolean;
}

interface CoverTopic {
  time: string;
  tag: string;
  title: string;
}

interface RenderableCard {
  type: 'cover' | 'content' | 'summary' | 'ending';
  tag?: string;
  title?: string;
  time?: string;
  content?: string[];
  contentChunk?: string[];
  displayTitle?: string;
  scale?: number;
  pullQuote?: string;
  summaryPage?: SummaryPage;
}

interface ExportableCardProps {
  card: RenderableCard;
  contentIndex: number;
  totalContent: number;
  isPreview?: boolean;
  episode: EpisodeData;
  headlineText: string;
  coverTopics: CoverTopic[];
  thumbDataUrl: string | null;
  isDark: boolean;
}

// --- Fonts & Brand Palette (inline styles required for html-to-image export) ---
// 全套改用現代黑體，完全不混入襯線／明體；色值與 src/app/globals.css 的 --color-brand-* token 同源。
const CARD_SANS = '-apple-system, BlinkMacSystemFont, "PingFang TC", "Hiragino Sans", "Helvetica Neue", var(--font-noto-sans-tc), "Microsoft JhengHei", sans-serif';
const CARD_MONO = 'var(--font-geist-mono), ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace';

function getCardPalette(isDark: boolean) {
  if (isDark) {
    return {
      bg: '#111111',
      surface: '#17171a',
      tileBg: '#1a1613',
      tileBorder: '#352b22',
      fg: '#fafafa',
      body: '#ececef',
      muted: '#b4b4bd',
      rule: '#2e2e33',
      ruleSubtle: '#222226',
      yellow: '#E8C97A', // --color-brand-yellow (dark)
      ochre: '#D2B48C',  // --color-brand-ochre (dark)
      brown: '#8A6647',  // --color-brand-brown (dark)
      cream: '#F3E3A6',  // --color-brand-cream
      quoteText: '#F3E3A6',
    };
  }
  return {
    bg: '#FFFFFF',
    surface: '#F7F5F0',
    tileBg: '#F3EAE0',   // bg-brand-tan/30
    tileBorder: '#D9B48F', // --color-brand-tan
    fg: '#111111',
    body: '#27272a',
    muted: '#52525c',    // --muted (light, 7.7:1)
    rule: '#E4E4E7',
    ruleSubtle: '#ECECEF',
    yellow: '#A97C2B',   // --color-brand-yellow (light)
    ochre: '#8A6A4B',    // --color-brand-ochre (light)
    brown: '#5C4433',    // --color-brand-brown (light)
    cream: '#2E2118',    // --color-brand-ink (high contrast on light tile)
    quoteText: '#5C4433',
  };
}

// --- Auto Pagination Constants (1080 x 1920 canvas, padding 84/80/72 -> width 920) ---
const CARD_CONTENT_WIDTH = 920; // 1080 - 左右內距 80*2
const SUMMARY_TEXT_WIDTH = 838; // 920 - 編號欄 62 - 間距 20
const SUMMARY_BASE_FONT = 34;
const SUMMARY_LH = 1.72;
const BODY_FONT = 36;
const BODY_LH = 1.74;
const QUOTE_FONT = 35;
const QUOTE_LH = 1.6;
const TITLE_FONT = 62;
const STRUCTURAL_TAGS = new Set(['開場', '結尾', '感謝']);

// 全形字寬算 1，半形（ASCII、半形假名）約 0.56
function widthInChars(text: string) {
  let w = 0;
  for (const ch of text) w += /[\u0020-\u00FF\uFF61-\uFF9F]/.test(ch) ? 0.56 : 1;
  return w;
}

// 一行只排得下整數個字；標點禁則與英文不拆詞時會多折行，每行預留 0.55 字餘裕
function lineCount(text: string, fontSize: number, boxWidth: number) {
  const perLine = Math.max(1, Math.floor(boxWidth / fontSize) - 0.55);
  return Math.max(1, Math.ceil(widthInChars(text) / perLine));
}

function stripMarks(p: string) {
  return p.replace(/^QUOTE:\s*/, '').replace(/^>\s*/, '').replace(/^\*\s+/, '').replace(/\*\*/g, '');
}

// 字級每次縮 1%，縮到估算高度放得進預算為止
function fitScale(heightAt: (s: number) => number, budget: number, min: number) {
  let s = 1;
  while (s > min && heightAt(s) > budget) s = Number((s - 0.01).toFixed(2));
  return Math.max(min, s);
}

// --- Summary Auto-Pagination (1 card for short, 2 for standard/long, max 3 for very long) ---
function summaryBudget(headline: string) {
  const titleLines = lineCount(headline, 62, CARD_CONTENT_WIDTH);
  const titleH = titleLines * 62 * 1.28 + 56;
  // 1920 - 上下內距 156 - 眉標 42 - 大標 - 金線 45 - 頁尾 84 - 安全邊界 64
  return 1920 - 156 - 42 - titleH - 45 - 84 - 64;
}

function summaryChunkHeight(points: string[], scale: number) {
  const fs = Math.round(SUMMARY_BASE_FONT * scale);
  const pad = Math.round(28 * Math.max(0.75, scale));
  return points.reduce((sum, pt, idx) => {
    const lines = lineCount(pt, fs, SUMMARY_TEXT_WIDTH);
    const vPad = idx === 0 ? pad + 4 : pad * 2;
    return sum + lines * fs * SUMMARY_LH + vPad;
  }, 0);
}

/** 把陣列盡量依估算高度均分成 count 份（每份至少 1 條） */
function splitBalanced(items: { text: string; h: number }[], count: number): { text: string; h: number }[][] {
  if (count <= 1 || items.length <= 1) return [items];
  const n = items.length;
  const k = Math.min(count, n);
  const total = items.reduce((s, it) => s + it.h, 0);

  // 找切點使每頁最大高度最小（n <= 30，直接 DP 精確解）
  const prefix = [0];
  for (const it of items) prefix.push(prefix[prefix.length - 1] + it.h);

  const dp: number[][] = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const parent: number[][] = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(0));
  dp[0][0] = 0;

  for (let p = 1; p <= k; p++) {
    for (let i = p; i <= n; i++) {
      for (let j = p - 1; j < i; j++) {
        const seg = prefix[i] - prefix[j];
        const cost = Math.max(dp[p - 1][j], seg);
        if (cost < dp[p][i] || (cost === dp[p][i] && Math.abs(seg - total / k) < 1)) {
          dp[p][i] = cost;
          parent[p][i] = j;
        }
      }
    }
  }

  const slices: { text: string; h: number }[][] = [];
  let cur = n;
  for (let p = k; p >= 1; p--) {
    const prev = parent[p][cur];
    slices.unshift(items.slice(prev, cur));
    cur = prev;
  }
  return slices;
}

function paginateSummary(points: string[], headline: string): SummaryPage[] {
  if (points.length === 0) return [];
  const budget = summaryBudget(headline);
  const weighted = points.map((text) => ({
    text,
    h: lineCount(text, SUMMARY_BASE_FONT, SUMMARY_TEXT_WIDTH) * SUMMARY_BASE_FONT * SUMMARY_LH + 56,
  }));

  let chosen: { text: string; h: number }[][] = [weighted];

  if (summaryChunkHeight(points, 1) > budget && points.length >= 2) {
    const two = splitBalanced(weighted, 2);
    const twoFitsComfortably = two.every((group) => summaryChunkHeight(group.map((g) => g.text), 0.92) <= budget);
    if (twoFitsComfortably || points.length < 3) {
      chosen = two;
    } else {
      chosen = splitBalanced(weighted, 3);
    }
  }

  let runningIndex = 1;
  const total = chosen.length;
  return chosen.map((group, idx) => {
    const texts = group.map((g) => g.text);
    const scale = fitScale((s) => summaryChunkHeight(texts, s), budget, 0.72);
    const usedH = summaryChunkHeight(texts, scale);
    const numbered = texts.map((text) => ({
      num: String(runningIndex++).padStart(2, '0'),
      text,
    }));
    return {
      points: numbered,
      scale,
      page: idx + 1,
      total,
      showTailNote: total > 1 && idx === total - 1 && usedH + 220 <= budget,
    };
  });
}

// --- Section / Content Card Pagination + Safe Pull-Quote Extraction ---
function splitLeadBody(raw: string): { lead?: string; body: string } | null {
  const cleaned = raw.replace(/^\*\s+/, '').trim();
  const match = /^\*\*(.+?)\*\*[：:]\s*([\s\S]+)$/.exec(cleaned);
  if (!match) return null;
  return { lead: match[1].trim(), body: match[2].trim() };
}

function blockHeight(p: string, scale = 1, isFirst = false) {
  if (p.startsWith('QUOTE:') || p.startsWith('>')) {
    const plain = stripMarks(p);
    const fs = Math.round(QUOTE_FONT * scale);
    return lineCount(`「${plain}」`, fs, CARD_CONTENT_WIDTH - 48) * fs * QUOTE_LH + 72;
  }
  const fs = Math.round(BODY_FONT * scale);
  const split = splitLeadBody(p);
  if (split) {
    const leadFs = Math.round(32 * scale);
    const leadH = lineCount(split.lead ?? '', leadFs, CARD_CONTENT_WIDTH) * leadFs * 1.35 + 14;
    const bodyH = lineCount(stripMarks(split.body), fs, CARD_CONTENT_WIDTH) * fs * BODY_LH;
    return leadH + bodyH + (isFirst ? 34 : 68);
  }
  return lineCount(stripMarks(p), fs, CARD_CONTENT_WIDTH) * fs * BODY_LH + (isFirst ? 32 : 56);
}

function bodyBudget(title: string) {
  const titleH = lineCount(`${title} (1/9)`, TITLE_FONT, CARD_CONTENT_WIDTH) * TITLE_FONT * 1.28 + 56;
  // 1920 - 上下內距 156 - 眉標 42 - 標題 - 金線 45 - 頁尾 84 - 安全邊界 72
  return 1920 - 156 - 42 - titleH - 45 - 84 - 72;
}

function packChunks(blocks: { text: string; height: number }[], budget: number) {
  const chunks: string[][] = [];
  let cur: string[] = [];
  let curH = 0;

  blocks.forEach((b) => {
    if (cur.length > 0 && curH + b.height > budget) {
      chunks.push(cur);
      cur = [];
      curH = 0;
    }
    cur.push(b.text);
    curH += b.height;
  });

  if (cur.length > 0) chunks.push(cur);
  return chunks;
}

/** 從該段文字抽出最具代表性的「」引文（已有獨立引用塊則不重複抽） */
function extractPullQuote(chunk: string[]): string | undefined {
  if (chunk.some((p) => p.startsWith('QUOTE:') || p.startsWith('>'))) return undefined;
  const joined = chunk.join('\n');
  const candidates: { text: string; idx: number }[] = [];
  const regex = /「([^「」\n]{10,36})」/g;
  let match: RegExpExecArray | null;
  let order = 0;
  while ((match = regex.exec(joined)) !== null) {
    const q = match[1].trim();
    if (q.length >= 10 && !/^(?:さん|くん|ちゃん)$/.test(q)) {
      candidates.push({ text: q, idx: order++ });
    }
  }
  if (candidates.length === 0) return undefined;
  // 優先挑選 14~26 字耐讀句子；同分取後半句（通常為收束金句）
  candidates.sort((a, b) => {
    const score = (s: string) => (s.length >= 14 && s.length <= 26 ? 0 : -Math.abs(s.length - 20));
    return score(b.text) - score(a.text) || b.idx - a.idx;
  });
  return candidates[0].text;
}

function pullQuoteHeight(quote: string) {
  const lines = lineCount(`「${quote}」`, 34, CARD_CONTENT_WIDTH - 48);
  return 38 + lines * 34 * 1.55 + 40 + 44;
}

function paginateCards(cards: EpisodeCard[]) {
  const paginated: PaginatedCard[] = [];

  cards.forEach((card) => {
    const budget = bodyBudget(card.title);
    const blocks = card.content.map((text, idx) => ({ text, height: blockHeight(text, 1, idx === 0) }));
    let chunks = packChunks(blocks, budget);

    if (chunks.length > 1) {
      const count = chunks.length;
      let lo = blocks.reduce((max, b) => Math.max(max, b.height), 0);
      let hi = budget;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (packChunks(blocks, mid).length <= count) hi = mid;
        else lo = mid + 1;
      }
      chunks = packChunks(blocks, lo);
    }

    chunks.forEach((chunk) => {
      const calcH = (s: number) => chunk.reduce((sum, text, idx) => sum + blockHeight(text, s, idx === 0), 0);
      const scale = fitScale(calcH, budget, 0.72);
      const usedH = calcH(scale);
      const candidate = scale >= 0.95 ? extractPullQuote(chunk) : undefined;
      const pullQuote = candidate && usedH + pullQuoteHeight(candidate) + 72 <= budget ? candidate : undefined;
      paginated.push({ ...card, contentChunk: chunk, displayTitle: '', scale, pullQuote });
    });
  });

  const titleCounts: Record<string, number> = {};
  paginated.forEach((card) => {
    titleCounts[card.title] = (titleCounts[card.title] || 0) + 1;
  });

  const titleCurrentIndex: Record<string, number> = {};
  for (let i = 0; i < paginated.length; i++) {
    const title = paginated[i].title;
    const totalForTitle = titleCounts[title];
    if (totalForTitle > 1) {
      titleCurrentIndex[title] = (titleCurrentIndex[title] || 0) + 1;
      paginated[i].displayTitle = `${title} (${titleCurrentIndex[title]}/${totalForTitle})`;
    } else {
      paginated[i].displayTitle = title;
    }
  }

  return paginated;
}

/** 封面卡的 4 則重點話題：優先沿用主站挑出的重點段，不足 4 則再依段落長度補滿並照播出順序排 */
function pickCoverTopics(episode: EpisodeData, head: EpisodeHead, headlineText: string): CoverTopic[] {
  const endSec = head.endSeconds || timeToSeconds(episode.transcript?.at(-1)?.time ?? '');
  const durations = episode.cards.map((card, i) => {
    const start = timeToSeconds(card.time ?? '');
    const next = i + 1 < episode.cards.length ? timeToSeconds(episode.cards[i + 1].time ?? '') : endSec;
    return Math.max(0, next - start);
  });

  const chosen = new Set<number>();
  for (const idx of head.mainSections) {
    const c = episode.cards[idx];
    if (c && c.title !== headlineText && chosen.size < 4) chosen.add(idx);
  }

  const extras = episode.cards
    .map((card, idx) => ({ card, idx, dur: durations[idx] }))
    .filter(({ card, idx }) => !chosen.has(idx) && card.title !== headlineText && !STRUCTURAL_TAGS.has(card.tag))
    .sort((a, b) => b.dur - a.dur || a.idx - b.idx);

  for (const item of extras) {
    if (chosen.size >= 4) break;
    chosen.add(item.idx);
  }

  // 極短集數如果非結構段不足，允許補入其他有標題段落
  if (chosen.size < 2) {
    episode.cards.forEach((card, idx) => {
      if (chosen.size < 4 && !chosen.has(idx) && card.title !== headlineText) chosen.add(idx);
    });
  }

  return Array.from(chosen)
    .sort((a, b) => a - b)
    .map((idx) => {
      const card = episode.cards[idx];
      return {
        time: card.time ? clock(card.time) : '',
        tag: card.tag || '話題',
        title: card.title,
      };
    });
}

interface LoadedCoverThumb {
  dataUrl: string;
  canvas: HTMLCanvasElement;
}

/** 載入縮圖並以同源離屏 Canvas 裁成 920x518 16:9：同時保留 canvas 供匯出直繪，避開 Safari/WebKit foreignObject 漏畫 img 問題 */
async function loadCleanCoverThumb(candidates: string[]): Promise<LoadedCoverThumb | null> {
  for (const url of candidates) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) continue;
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('image decode failed'));
          el.src = objectUrl;
        });
        if (img.naturalWidth <= MISSING_THUMB_WIDTH || img.naturalHeight <= 0) continue;

        const targetW = 920;
        const targetH = 518;
        const targetRatio = targetW / targetH;
        const srcRatio = img.naturalWidth / img.naturalHeight;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (srcRatio > targetRatio) {
          sw = img.naturalHeight * targetRatio;
          sx = (img.naturalWidth - sw) / 2;
        } else {
          sh = img.naturalWidth / targetRatio;
          sy = (img.naturalHeight - sh) / 2;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        return { dataUrl, canvas };
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // CORS / 404 / 離線皆安靜退回下一個候選或純排印封面
    }
  }
  return null;
}

/** 繪製圓角矩形路徑，供匯出封面縮圖時貼合 DOM 圓角 */
function drawRoundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fullscreenFit() {
  const isPhone = window.innerWidth < 640;
  const availW = window.innerWidth - (isPhone ? 0 : 48);
  const availH = window.innerHeight - (isPhone ? 56 + 8 : 140);
  const scale = Math.max(0.1, Math.min(availW / 1080, availH / 1920));
  return { scale, fullBleed: isPhone && 1080 * scale > availW - 2 };
}

// --- Shared Structural Pieces inside 1080x1920 Exportable Card ---
function GoldRule({ ruleColor, goldColor, marginBottom = 42 }: { ruleColor: string; goldColor: string; marginBottom?: number }) {
  return (
    <div style={{ position: 'relative', height: '1px', background: ruleColor, marginBottom: `${marginBottom}px`, flexShrink: 0 }}>
      <div style={{ position: 'absolute', left: 0, top: '-1px', width: '76px', height: '3px', background: goldColor }} />
    </div>
  );
}

// --- Reusable Component for 1080x1920 Card ---
const ExportableCard = ({
  card,
  contentIndex,
  totalContent,
  isPreview = false,
  episode,
  headlineText,
  coverTopics,
  thumbDataUrl,
  isDark,
}: ExportableCardProps) => {
  if (!card) return null;

  const p = getCardPalette(isDark);
  const { year, month, day } = parseDate(episode.date);
  const dateFormatted = episode.date.replaceAll('-', '/');
  const mmdd = `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
  const weekday = weekdayOf(episode.date);
  const episodeLabel = episode.episodeLabel || `第 ${episode.episodeNumber} 回`;
  const duration = formatDuration(episode.durationMinutes);
  const baseCanvasStyle = {
    background: p.bg,
    color: p.fg,
    fontFamily: CARD_SANS,
    padding: '84px 80px 72px',
  } as const;

  const headlineFontSize = widthInChars(headlineText) > 13 ? 58 : 66;

  // --- 1. Summary Card (Auto-paginated 1~3 cards) ---
  if (card.type === 'summary' && card.summaryPage) {
    const sp = card.summaryPage;
    const s = sp.scale;
    const fs = Math.round(SUMMARY_BASE_FONT * s);
    const itemPad = Math.round(28 * Math.max(0.75, s));
    const pageLabel = sp.total > 1 ? `精簡總結 ${sp.page}/${sp.total}` : '精簡總結';

    return (
      <div
        className={`export-card ${isPreview ? 'absolute inset-0' : 'relative'} w-[1080px] h-[1920px] overflow-hidden box-border flex flex-col`}
        style={baseCanvasStyle}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '20px', flexShrink: 0 }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: p.yellow, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
            {dateFormatted}
            <span style={{ color: p.brown, margin: '0 10px' }}>・</span>
            {episodeLabel}
            <span style={{ color: p.brown, margin: '0 10px' }}>・</span>
            {pageLabel}
          </div>
        </div>

        <h1
          style={{
            fontFamily: CARD_SANS,
            fontSize: `${headlineFontSize}px`,
            fontWeight: 900,
            color: p.fg,
            lineHeight: 1.26,
            letterSpacing: '-0.02em',
            margin: '24px 0 30px',
            flexShrink: 0,
          }}
        >
          {headlineText}
        </h1>

        <GoldRule ruleColor={p.rule} goldColor={p.yellow} marginBottom={40} />

        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
          {sp.points.map((pt, idx) => (
            <li
              key={pt.num}
              style={{
                display: 'grid',
                gridTemplateColumns: '62px minmax(0, 1fr)',
                gap: '20px',
                paddingTop: idx === 0 ? '4px' : `${itemPad}px`,
                paddingBottom: `${itemPad}px`,
                borderTop: idx === 0 ? 'none' : `1px solid ${p.ruleSubtle}`,
              }}
            >
              <span
                style={{
                  fontFamily: CARD_MONO,
                  fontSize: `${Math.max(24, Math.round(28 * s))}px`,
                  fontWeight: 700,
                  color: p.yellow,
                  lineHeight: 1.65,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {pt.num}
              </span>
              <p
                style={{
                  fontFamily: CARD_SANS,
                  fontSize: `${fs}px`,
                  fontWeight: 400,
                  lineHeight: SUMMARY_LH,
                  color: p.body,
                  margin: 0,
                  letterSpacing: '0.01em',
                }}
              >
                {pt.text}
              </p>
            </li>
          ))}
        </ul>

        {sp.showTailNote && (
          <div
            style={{
              marginTop: '44px',
              padding: '26px 32px',
              borderLeft: `4px solid ${p.ochre}`,
              background: p.surface,
              color: p.muted,
              fontSize: '28px',
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 700, color: p.fg, marginBottom: '6px' }}>
              {duration ? `本集全長 ${duration}・` : ''}共 {episode.cards.length} 段話題
            </div>
            <div>各段詳細對話、時間碼與重點引文，請往後滑看「段落紀錄」圖卡。</div>
          </div>
        )}

        <div
          style={{
            marginTop: 'auto',
            borderTop: `1px solid ${p.rule}`,
            paddingTop: '28px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '24px',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '28px', fontWeight: 400, color: p.muted, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
            逢田珠里依（≒JOY）｜SHOWROOM
          </span>
          <span
            style={{
              fontFamily: CARD_MONO,
              fontSize: '26px',
              fontWeight: 700,
              color: p.ochre,
              letterSpacing: '0.05em',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {sp.total > 1 ? `${sp.page} / ${sp.total}` : 'SUMMARY'}
          </span>
        </div>
      </div>
    );
  }

  // --- 2. Cover Card (16:9 Thumbnail or Pure Typography Date Fallback) ---
  if (card.type === 'cover') {
    const coverTitleSize = widthInChars(headlineText) > 12 ? 62 : 72;
    return (
      <div
        className={`export-card ${isPreview ? 'absolute inset-0' : 'relative'} w-[1080px] h-[1920px] overflow-hidden box-border flex flex-col`}
        style={baseCanvasStyle}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '20px', flexShrink: 0 }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: p.yellow, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
            {dateFormatted}（{weekday}）
            <span style={{ color: p.brown, margin: '0 10px' }}>・</span>
            {episodeLabel}
            {duration && (
              <>
                <span style={{ color: p.brown, margin: '0 10px' }}>・</span>
                {duration}
              </>
            )}
          </div>
          <div style={{ fontSize: '26px', fontWeight: 700, color: p.muted, letterSpacing: '0.08em', whiteSpace: 'nowrap' }}>
            段落紀錄
          </div>
        </div>

        {/* 16:9 Hero Frame: 920 x 518 */}
        <div
          data-cover-hero="true"
          data-cover-border={p.tileBorder}
          style={{
            position: 'relative',
            width: '920px',
            height: '518px',
            marginTop: '34px',
            borderRadius: '12px',
            overflow: 'hidden',
            border: `1px solid ${p.tileBorder}`,
            background: p.tileBg,
            flexShrink: 0,
          }}
        >
          {thumbDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- 已透過離屏 canvas 轉成同源 920x518 dataURL，確保 PNG/ZIP 匯出無 CORS 問題
            <img
              src={thumbDataUrl}
              alt=""
              style={{ width: '920px', height: '518px', display: 'block' }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                padding: '44px 56px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  fontFamily: CARD_MONO,
                  fontSize: '28px',
                  fontWeight: 700,
                  color: p.ochre,
                  letterSpacing: '0.08em',
                }}
              >
                <span>{year}</span>
                <span>EP.{episode.episodeNumber} ・ {episodeLabel}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '28px' }}>
                <span
                  style={{
                    fontFamily: CARD_MONO,
                    fontSize: '180px',
                    fontWeight: 800,
                    lineHeight: 1,
                    letterSpacing: '-0.04em',
                    color: p.cream,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {mmdd}
                </span>
                <span style={{ fontFamily: CARD_SANS, fontSize: '42px', fontWeight: 700, color: p.ochre }}>
                  週{weekday}
                </span>
              </div>
              <div
                style={{
                  borderTop: `1px solid ${p.tileBorder}`,
                  paddingTop: '22px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '26px',
                  color: p.muted,
                  letterSpacing: '0.03em',
                }}
              >
                <span>逢田珠里依 SHOWROOM</span>
                <span>共 {episode.cards.length} 段文字紀錄</span>
              </div>
            </div>
          )}
        </div>

        <h1
          style={{
            fontFamily: CARD_SANS,
            fontSize: `${coverTitleSize}px`,
            fontWeight: 900,
            color: p.fg,
            lineHeight: 1.24,
            letterSpacing: '-0.02em',
            margin: '44px 0 28px',
            flexShrink: 0,
          }}
        >
          {headlineText}
        </h1>

        <GoldRule ruleColor={p.rule} goldColor={p.yellow} marginBottom={32} />

        {coverTopics.length > 0 && (
          <div style={{ flex: 1, minHeight: 0 }}>
            <p style={{ fontSize: '28px', fontWeight: 700, color: p.ochre, letterSpacing: '0.04em', margin: '0 0 22px' }}>
              本集重點話題速覽（全 {episode.cards.length} 段）
            </p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
              {coverTopics.map((topic, idx) => (
                <li
                  key={`${topic.time}-${topic.title}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '116px 96px minmax(0, 1fr)',
                    alignItems: 'baseline',
                    gap: '16px',
                    paddingTop: idx === 0 ? '6px' : '20px',
                    paddingBottom: '20px',
                    borderTop: idx === 0 ? 'none' : `1px solid ${p.ruleSubtle}`,
                    fontSize: '32px',
                    lineHeight: 1.4,
                  }}
                >
                  <span style={{ fontFamily: CARD_MONO, fontSize: '28px', color: p.muted, fontVariantNumeric: 'tabular-nums' }}>
                    {topic.time || '--:--'}
                  </span>
                  <span style={{ fontSize: '28px', fontWeight: 700, color: p.yellow, whiteSpace: 'nowrap' }}>
                    {topic.tag}
                  </span>
                  <span
                    style={{
                      color: p.fg,
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {topic.title}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div
          style={{
            marginTop: 'auto',
            borderTop: `1px solid ${p.rule}`,
            paddingTop: '28px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '24px',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '28px', fontWeight: 400, color: p.muted, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
            逢田珠里依（≒JOY）｜SHOWROOM
          </span>
          <span style={{ fontFamily: CARD_MONO, fontSize: '26px', fontWeight: 700, color: p.ochre, letterSpacing: '0.1em' }}>
            COVER
          </span>
        </div>
      </div>
    );
  }

  // --- 3. Ending Card ---
  if (card.type === 'ending') {
    return (
      <div
        className={`export-card ${isPreview ? 'absolute inset-0' : 'relative'} w-[1080px] h-[1920px] overflow-hidden box-border flex flex-col`}
        style={baseCanvasStyle}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '20px', flexShrink: 0 }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: p.yellow, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
            {dateFormatted}（{weekday}）
            <span style={{ color: p.brown, margin: '0 10px' }}>・</span>
            {episodeLabel}
          </div>
          <div style={{ fontFamily: CARD_MONO, fontSize: '26px', fontWeight: 700, color: p.muted, letterSpacing: '0.16em' }}>
            FIN
          </div>
        </div>

        <div style={{ margin: 'auto 0' }}>
          <div style={{ width: '72px', height: '4px', background: p.yellow, marginBottom: '40px' }} />
          <h2
            style={{
              fontFamily: CARD_SANS,
              fontSize: `${headlineFontSize}px`,
              fontWeight: 900,
              color: p.fg,
              lineHeight: 1.26,
              letterSpacing: '-0.02em',
              margin: '0 0 24px',
            }}
          >
            {headlineText}
          </h2>
          <p style={{ fontSize: '30px', fontWeight: 500, color: p.ochre, lineHeight: 1.6, margin: '0 0 54px', fontVariantNumeric: 'tabular-nums' }}>
            第 {episode.episodeNumber} 回{duration ? ` ・ 全長 ${duration}` : ''} ・ 共 {episode.cards.length} 段紀錄
          </p>
          <div style={{ height: '1px', background: p.rule, marginBottom: '46px' }} />
          <p style={{ fontFamily: CARD_SANS, fontSize: '40px', fontWeight: 800, color: p.yellow, lineHeight: 1.45, margin: '0 0 18px' }}>
            本集紀錄到此結束。
          </p>
          <p style={{ fontSize: '29px', fontWeight: 400, color: p.muted, lineHeight: 1.65, margin: 0 }}>
            完整逐字稿、時間軸與精選片段，請見非公式紀錄站。
          </p>
        </div>

        <div
          style={{
            marginTop: 'auto',
            borderTop: `1px solid ${p.rule}`,
            paddingTop: '28px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '24px',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '25px', fontWeight: 400, color: p.muted, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
            逢田珠里依（≒JOY）｜SHOWROOM 非公式紀錄站
          </span>
          <span style={{ fontFamily: CARD_MONO, fontSize: '26px', fontWeight: 700, color: p.ochre, letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
            Archive-Jurii
          </span>
        </div>
      </div>
    );
  }

  // --- 4. Content / Section Card (No pill, no watermark, no inner box) ---
  const scale = card.scale ?? 1;
  const px = (base: number) => `${Math.round(base * scale)}px`;
  const timeClock = card.time ? clock(card.time) : '';
  const items = card.contentChunk || [];

  return (
    <div
      className={`export-card ${isPreview ? 'absolute inset-0' : 'relative'} w-[1080px] h-[1920px] overflow-hidden box-border flex flex-col`}
      style={baseCanvasStyle}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '20px', flexShrink: 0 }}>
        <div style={{ fontSize: '30px', fontWeight: 700, color: p.yellow, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
          {card.tag || '話題'}
          {timeClock && (
            <>
              <span style={{ color: p.brown, margin: '0 10px' }}>・</span>
              <span style={{ fontFamily: CARD_MONO, fontWeight: 700 }}>{timeClock}</span>
            </>
          )}
        </div>
        <div style={{ fontFamily: CARD_MONO, fontSize: '28px', fontWeight: 700, color: p.muted, letterSpacing: '0.05em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {contentIndex} / {totalContent}
        </div>
      </div>

      <h2
        style={{
          fontFamily: CARD_SANS,
          fontSize: `${TITLE_FONT}px`,
          fontWeight: 900,
          color: p.fg,
          lineHeight: 1.28,
          letterSpacing: '-0.02em',
          margin: '26px 0 30px',
          flexShrink: 0,
        }}
      >
        {card.displayTitle}
      </h2>

      <GoldRule ruleColor={p.rule} goldColor={p.yellow} marginBottom={42} />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {items.map((raw, idx) => {
          const isQuote = raw.startsWith('QUOTE:') || raw.startsWith('>');
          if (isQuote) {
            const quoteText = stripMarks(raw);
            return (
              <div
                key={idx}
                style={{
                  borderLeft: `5px solid ${p.yellow}`,
                  padding: '18px 0 18px 34px',
                  marginTop: idx === 0 ? '0' : '24px',
                  marginBottom: '24px',
                }}
              >
                <p
                  style={{
                    fontFamily: CARD_SANS,
                    fontSize: px(QUOTE_FONT),
                    fontWeight: 700,
                    color: p.quoteText,
                    lineHeight: QUOTE_LH,
                    margin: 0,
                  }}
                >
                  「{quoteText}」
                </p>
              </div>
            );
          }

          const split = splitLeadBody(raw);
          if (split) {
            return (
              <div
                key={idx}
                style={{
                  paddingTop: idx === 0 ? '0' : `${Math.round(34 * scale)}px`,
                  paddingBottom: `${Math.round(34 * scale)}px`,
                  borderTop: idx === 0 ? 'none' : `1px solid ${p.ruleSubtle}`,
                }}
              >
                <h3
                  style={{
                    fontFamily: CARD_SANS,
                    fontSize: px(32),
                    fontWeight: 800,
                    color: p.yellow,
                    lineHeight: 1.35,
                    margin: '0 0 14px',
                    letterSpacing: '0.01em',
                  }}
                >
                  {split.lead}
                </h3>
                <p
                  style={{
                    fontFamily: CARD_SANS,
                    fontSize: px(BODY_FONT),
                    fontWeight: 400,
                    color: p.body,
                    lineHeight: BODY_LH,
                    margin: 0,
                  }}
                >
                  <ReactMarkdown
                    components={{
                      p: ({ children }) => <>{children}</>,
                      strong: ({ children }) => (
                        <strong style={{ color: p.yellow, fontWeight: 700 }}>{children}</strong>
                      ),
                    }}
                  >
                    {split.body}
                  </ReactMarkdown>
                </p>
              </div>
            );
          }

          return (
            <div
              key={idx}
              style={{
                paddingTop: idx === 0 ? '0' : `${Math.round(28 * scale)}px`,
                paddingBottom: `${Math.round(28 * scale)}px`,
                borderTop: idx === 0 ? 'none' : `1px solid ${p.ruleSubtle}`,
              }}
            >
              <ReactMarkdown
                components={{
                  p: ({ children }) => (
                    <p style={{ fontFamily: CARD_SANS, fontSize: px(BODY_FONT), fontWeight: 400, color: p.body, lineHeight: BODY_LH, margin: 0 }}>
                      {children}
                    </p>
                  ),
                  strong: ({ children }) => (
                    <strong style={{ color: p.yellow, fontWeight: 700 }}>{children}</strong>
                  ),
                  ul: ({ children }) => <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>{children}</ul>,
                  li: ({ children }) => (
                    <li style={{ fontFamily: CARD_SANS, fontSize: px(BODY_FONT), fontWeight: 400, color: p.body, lineHeight: BODY_LH, margin: 0, listStyle: 'none' }}>
                      {children}
                    </li>
                  ),
                  blockquote: ({ children }) => (
                    <div style={{ borderLeft: `5px solid ${p.yellow}`, padding: '16px 0 16px 32px' }}>
                      <p style={{ fontFamily: CARD_SANS, fontSize: px(QUOTE_FONT), fontWeight: 700, color: p.quoteText, lineHeight: QUOTE_LH, margin: 0 }}>
                        {children}
                      </p>
                    </div>
                  ),
                }}
              >
                {raw}
              </ReactMarkdown>
            </div>
          );
        })}

        {card.pullQuote && (
          <div
            style={{
              marginTop: 'auto',
              marginBottom: '36px',
              borderLeft: `5px solid ${p.yellow}`,
              padding: '18px 0 18px 34px',
            }}
          >
            <p
              style={{
                fontFamily: CARD_SANS,
                fontSize: '24px',
                fontWeight: 700,
                color: p.ochre,
                letterSpacing: '0.08em',
                margin: '0 0 12px',
              }}
            >
              當段重點引文
            </p>
            <p
              style={{
                fontFamily: CARD_SANS,
                fontSize: '34px',
                fontWeight: 700,
                color: p.quoteText,
                lineHeight: 1.55,
                margin: 0,
              }}
            >
              「{card.pullQuote}」
            </p>
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: 'auto',
          borderTop: `1px solid ${p.rule}`,
          paddingTop: '28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: '24px',
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: '28px', fontWeight: 400, color: p.muted, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
          逢田珠里依（≒JOY）｜SHOWROOM
        </span>
        <span style={{ fontFamily: CARD_MONO, fontSize: '26px', fontWeight: 600, color: p.ochre, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {dateFormatted} ・ {episodeLabel}
        </span>
      </div>
    </div>
  );
};

/** 清單上的分類與名稱。總結可自動拆成 1~3 張，封面起才是段落紀錄那一套 */
function cardLabel(card: RenderableCard): [tag: string, name: string] {
  if (card.type === 'summary') {
    const sp = card.summaryPage;
    if (sp && sp.total > 1) return ['總結', `精簡總結 (${sp.page}/${sp.total})`];
    return ['總結', '精簡總結'];
  }
  if (card.type === 'cover') return ['封面', '段落紀錄的封面'];
  if (card.type === 'ending') return ['封底', '結尾'];
  return [card.tag ?? '', card.displayTitle ?? ''];
}

export default function CardMode({
  episode,
  head,
  canPlay,
  videoHidden = false,
  onSeekSection,
}: {
  episode: EpisodeData;
  head: EpisodeHead;
  canPlay: boolean;
  videoHidden?: boolean;
  onSeekSection?: (sec: number) => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const { resolvedTheme } = useTheme();
  const [downloading, setDownloading] = useState<'one' | 'all' | null>(null);
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });
  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [thumbDataUrl, setThumbDataUrl] = useState<string | null>(null);
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const thumbPromiseRef = useRef<Promise<LoadedCoverThumb | null>>(Promise.resolve(null));
  const [{ scale: fullScale, fullBleed }, setFullFit] = useState(() =>
    typeof window === 'undefined' ? { scale: 0.4, fullBleed: false } : fullscreenFit(),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const hiddenContainerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const headlineText = useMemo(() => head.headline.join('') || episode.title, [head.headline, episode.title]);
  const coverTopics = useMemo(() => pickCoverTopics(episode, head, headlineText), [episode, head, headlineText]);

  // 載入封面縮圖為同源 920x518 dataURL（YouTube 的 /vi/*.jpg 帶 Access-Control-Allow-Origin: *）
  useEffect(() => {
    let cancelled = false;
    const candidates: string[] = [];
    if (head.thumbFile) {
      candidates.push(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/episode-thumbs/${head.thumbFile}`);
    } else if (!videoHidden) {
      const videoId = extractYouTubeId(episode.youtubeUrl);
      if (videoId) {
        candidates.push(
          `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        );
      }
    }

    const promise = candidates.length > 0 ? loadCleanCoverThumb(candidates) : Promise.resolve(null);
    thumbPromiseRef.current = promise;
    promise.then((loaded) => {
      if (!cancelled) {
        thumbCanvasRef.current = loaded?.canvas ?? null;
        setThumbDataUrl(loaded?.dataUrl ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [episode.youtubeUrl, head.thumbFile, videoHidden]);

  const reduceMotion = useReducedMotion();
  const slideX = reduceMotion ? 0 : 60;

  const touchStartRef = useRef<number | null>(null);
  const touchEndRef = useRef<number | null>(null);
  const minSwipeDistance = 40;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchEndRef.current = null;
    touchStartRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEndAction = () => {
    if (touchStartRef.current === null || touchEndRef.current === null) return;
    const distance = touchStartRef.current - touchEndRef.current;
    if (distance > minSwipeDistance) {
      handleNext();
    } else if (distance < -minSwipeDistance) {
      handlePrev();
    }
  };

  useEffect(() => {
    if (isFullscreen) {
      const updateFullScale = () => setFullFit(fullscreenFit());
      updateFullScale();
      window.addEventListener('resize', updateFullScale);
      document.body.style.overflow = 'hidden';
      return () => {
        window.removeEventListener('resize', updateFullScale);
        document.body.style.overflow = '';
      };
    }
  }, [isFullscreen]);

  const { cardsToRender, summaryCount, totalContent } = useMemo(() => {
    const summaryPages = paginateSummary(episode.summary, headlineText);
    const contentCards = paginateCards(episode.cards);
    const list: RenderableCard[] = [
      ...summaryPages.map((summaryPage) => ({ type: 'summary' as const, summaryPage })),
      { type: 'cover' },
      ...contentCards.map((card) => ({ type: 'content' as const, ...card })),
      { type: 'ending' },
    ];
    return { cardsToRender: list, summaryCount: summaryPages.length, totalContent: contentCards.length };
  }, [episode.summary, episode.cards, headlineText]);

  const total = cardsToRender.length;
  /** 段落卡頁碼從 1 起算，不把精簡總結、封面、封底算進去 */
  const numbering = (i: number) => ({
    contentIndex: Math.max(1, i - summaryCount),
    totalContent: Math.max(1, totalContent),
  });

  const handleNext = () => {
    if (currentIndex < cardsToRender.length - 1) setCurrentIndex((prev) => prev + 1);
  };

  const handlePrev = () => {
    if (currentIndex > 0) setCurrentIndex((prev) => prev - 1);
  };

  /** 存成圖。only 有傳就只存那一張 PNG，沒傳就整集包成 ZIP */
  const download = async (only?: number) => {
    if (!hiddenContainerRef.current) return;
    setDownloading(only === undefined ? 'all' : 'one');
    setDownloadProgress({ current: 0, total: 0 });
    try {
      const loadedThumb = await thumbPromiseRef.current;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const htmlToImage = await import('html-to-image');
      const { saveAs } = await import('file-saver');

      const cardElements = hiddenContainerRef.current.querySelectorAll<HTMLElement>('.export-card');
      const safeTitle = episode.title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'card';
      const fileName = (i: number) => `Card-${String(i).padStart(2, '0')}`;
      const renderCard = async (node: HTMLElement) => {
        const canvas = await htmlToImage.toCanvas(node, {
          pixelRatio: 1,
          style: { transform: 'scale(1)', transformOrigin: 'top left' },
          cacheBust: false,
        });
        // Safari / WebKit 的 foreignObject 偶爾會在 img 解碼完成前就輸出空白，
        // 對封面縮圖直接用同源離屏 canvas 補繪到精確座標，保證所有瀏覽器都有清晰縮圖。
        const heroEl = node.querySelector<HTMLElement>('[data-cover-hero="true"]');
        const thumbCanvas = loadedThumb?.canvas ?? thumbCanvasRef.current;
        if (heroEl && thumbCanvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const x = heroEl.offsetLeft;
            const y = heroEl.offsetTop;
            const w = heroEl.offsetWidth;
            const h = heroEl.offsetHeight;
            ctx.save();
            drawRoundedRectPath(ctx, x, y, w, h, 12);
            ctx.clip();
            ctx.drawImage(thumbCanvas, x, y, w, h);
            ctx.restore();
            ctx.save();
            drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 12);
            ctx.strokeStyle = heroEl.dataset.coverBorder || '#352b22';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }
        }
        return canvas.toDataURL('image/png', 1.0);
      };

      if (only !== undefined) {
        const dataUrl = await renderCard(cardElements[only]);
        const blob = await (await fetch(dataUrl)).blob();
        const outName =
          only < summaryCount
            ? summaryCount === 1
              ? `${safeTitle}.png`
              : `${safeTitle}-Summary-${only + 1}.png`
            : `${safeTitle}-${fileName(only)}.png`;
        saveAs(blob, outName);
        return;
      }

      setDownloadProgress({ current: 0, total: cardElements.length });
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const failedCards: number[] = [];

      for (let i = 0; i < cardElements.length; i++) {
        setDownloadProgress({ current: i + 1, total: cardElements.length });
        try {
          const dataUrl = await renderCard(cardElements[i]);
          const base64Data = dataUrl.split(',')[1];
          zip.file(`${fileName(i)}.png`, base64Data, { base64: true });
        } catch (cardErr) {
          console.error(`Failed to export card ${i}:`, cardErr);
          failedCards.push(i);
        }
      }

      if (Object.keys(zip.files).length === 0) {
        console.error('All cards failed to export');
        return;
      }

      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `${safeTitle}-Cards.zip`);

      if (failedCards.length > 0) {
        console.warn(`Cards ${failedCards.join(', ')} failed to export`);
      }
    } catch (err) {
      console.error('Export failed', err);
    } finally {
      setDownloading(null);
      setDownloadProgress({ current: 0, total: 0 });
    }
  };

  const currentCard = cardsToRender[currentIndex] || cardsToRender[0];
  const isDark = resolvedTheme !== 'light';
  const position = Math.min(currentIndex + 1, total);

  const listRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('[aria-current]');
    if (!list || !row) return;
    const above = row.offsetTop - list.scrollTop;
    if (above < 0 || above + row.offsetHeight > list.clientHeight) {
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
    }
  }, [currentIndex]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (typeof ResizeObserver === 'undefined') {
      const updateScale = () => {
        if (containerRef.current) {
          setScale(containerRef.current.offsetWidth / 1080);
        }
      };
      updateScale();
      window.addEventListener('resize', updateScale);
      return () => window.removeEventListener('resize', updateScale);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setScale(entry.contentRect.width / 1080);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) => Math.min(prev + 1, cardsToRender.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === 'Tab' && isFullscreen && overlayRef.current) {
        const focusables = overlayRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === overlayRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cardsToRender.length, isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const previous = document.activeElement as HTMLElement | null;
    overlayRef.current?.focus();
    return () => previous?.focus?.();
  }, [isFullscreen]);

  return (
    <>
      {/* Fullscreen Overlay */}
      <AnimatePresence>
        {isFullscreen && (
          <motion.div
            ref={overlayRef}
            role="dialog"
            aria-modal="true"
            aria-label={`圖卡放大檢視（第 ${Math.min(currentIndex + 1, cardsToRender.length)} 張，共 ${cardsToRender.length} 張）`}
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[var(--z-overlay)] bg-zinc-950/98 backdrop-blur-2xl flex flex-col justify-center items-center pt-14 sm:pt-0 overflow-hidden touch-none select-none focus:outline-none"
            onClick={() => setIsFullscreen(false)}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEndAction}
          >
            <div
              className="absolute top-0 inset-x-0 h-16 z-10 flex items-center justify-between px-6 pointer-events-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pointer-events-auto bg-zinc-900/90 text-zinc-100 text-meta font-bold px-4 py-1.5 rounded-full border border-zinc-700/60 shadow-lg tracking-wider">
                {Math.min(currentIndex + 1, cardsToRender.length)} / {cardsToRender.length}
              </div>

              <button
                onClick={() => setIsFullscreen(false)}
                className="pointer-events-auto bg-zinc-900/90 hover:bg-zinc-700 text-white p-2.5 rounded-full transition border border-zinc-700/60 hover:border-zinc-400 shadow-lg active:scale-95"
                title="關閉放大 (ESC)"
                aria-label="關閉放大"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>

            {currentIndex > 0 && (
              <button
                onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                className="hidden sm:flex absolute left-4 lg:left-8 top-1/2 -translate-y-1/2 z-10 bg-zinc-900/80 hover:bg-zinc-700 text-white p-3.5 rounded-full transition border border-zinc-700/60 hover:border-zinc-400 shadow-xl active:scale-95"
                aria-label="上一張"
              >
                <ChevronLeft size={24} />
              </button>
            )}
            {currentIndex < cardsToRender.length - 1 && (
              <button
                onClick={(e) => { e.stopPropagation(); handleNext(); }}
                className="hidden sm:flex absolute right-4 lg:right-8 top-1/2 -translate-y-1/2 z-10 bg-zinc-900/80 hover:bg-zinc-700 text-white p-3.5 rounded-full transition border border-zinc-700/60 hover:border-zinc-400 shadow-xl active:scale-95"
                aria-label="下一張"
              >
                <ChevronRight size={24} />
              </button>
            )}

            <div
              className={`relative overflow-hidden shadow-2xl bg-zinc-950 flex-shrink-0 ${fullBleed ? '' : 'rounded-2xl sm:rounded-[36px] border border-zinc-800/80'}`}
              style={{ width: `${Math.round(1080 * fullScale)}px`, height: `${Math.round(1920 * fullScale)}px` }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="absolute inset-y-0 left-0 w-1/4 z-30 cursor-w-resize" onClick={(e) => { e.stopPropagation(); handlePrev(); }} />
              <div className="absolute inset-y-0 right-0 w-1/4 z-30 cursor-e-resize" onClick={(e) => { e.stopPropagation(); handleNext(); }} />

              <div
                className="absolute top-0 left-0 origin-top-left w-[1080px] h-[1920px]"
                style={{ transform: `scale(${fullScale})` }}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentIndex}
                    initial={{ opacity: 0, x: slideX }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -slideX }}
                    transition={{ duration: 0.18 }}
                    className="w-full h-full"
                  >
                    <ExportableCard
                      card={currentCard}
                      {...numbering(currentIndex)}
                      isPreview={true}
                      episode={episode}
                      headlineText={headlineText}
                      coverTopics={coverTopics}
                      thumbDataUrl={thumbDataUrl}
                      isDark={isDark}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 左邊選哪一張，中間大圖，右邊換卡與下載；窄一點時按鈕排到圖下面，手機由上往下排，清單放最後 */}
      <div className="grid w-full grid-cols-1 items-start gap-x-9 gap-y-4.5 md:grid-cols-[minmax(0,1fr)_340px] min-[68.75rem]:grid-cols-[minmax(0,1fr)_380px_260px]">
        <div
          ref={containerRef}
          className="group relative isolate mx-auto w-full max-w-[330px] md:col-start-2 md:row-start-1 md:max-w-none aspect-[9/16] overflow-hidden rounded-[20px] bg-zinc-950 ring-1 ring-zinc-200 dark:ring-zinc-800 select-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEndAction}
        >
          <div className="absolute inset-y-0 left-0 w-1/6 z-50 cursor-w-resize" onClick={(e) => { e.stopPropagation(); handlePrev(); }} />
          <div className="absolute inset-y-0 right-0 w-1/6 z-50 cursor-e-resize" onClick={(e) => { e.stopPropagation(); handleNext(); }} />

          {currentIndex > 0 && (
            <div className="absolute left-4 top-1/2 -translate-y-1/2 z-40 bg-black/50 p-3 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
              <ChevronLeft size={28} />
            </div>
          )}
          {currentIndex < cardsToRender.length - 1 && (
            <div className="absolute right-4 top-1/2 -translate-y-1/2 z-40 bg-black/50 p-3 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
              <ChevronRight size={28} />
            </div>
          )}

          <div
            className="absolute top-0 left-0 origin-top-left w-[1080px] h-[1920px] transition-opacity duration-300"
            style={{ transform: `scale(${scale})`, opacity: scale > 0 ? 1 : 0 }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={currentIndex}
                initial={{ opacity: 0, x: slideX ? 100 : 0 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: slideX ? -100 : 0 }}
                transition={{ duration: 0.2 }}
                className="w-full h-full"
              >
                <ExportableCard
                  card={currentCard}
                  {...numbering(currentIndex)}
                  isPreview={true}
                  episode={episode}
                  headlineText={headlineText}
                  coverTopics={coverTopics}
                  thumbDataUrl={thumbDataUrl}
                  isDark={isDark}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-[330px] grid-cols-1 gap-2.5 md:col-start-2 md:row-start-2 md:max-w-none min-[68.75rem]:col-start-3 min-[68.75rem]:row-start-1">
          <div className="flex items-center justify-between">
            <button type="button" onClick={handlePrev} disabled={currentIndex === 0} aria-label="上一張" title="上一張（←）" className={ROUND_BUTTON}>
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <span className="font-mono text-body tracking-tight tabular-nums" aria-live="polite">
              {position} / {total}
            </span>
            <button type="button" onClick={handleNext} disabled={currentIndex >= total - 1} aria-label="下一張" title="下一張（→）" className={ROUND_BUTTON}>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
          <button type="button" onClick={() => download(currentIndex)} disabled={!!downloading} className={SOLID_BUTTON}>
            {downloading === 'one' ? <LoaderCircle size={16} aria-hidden="true" className="shrink-0 animate-spin" /> : <Download size={16} aria-hidden="true" className="shrink-0" />}
            {downloading === 'one' ? '準備中' : '下載這張'}
          </button>
          <button type="button" onClick={() => download()} disabled={!!downloading} aria-label={`下載全部 ${total} 張（ZIP）`} className={OUTLINE_BUTTON}>
            {downloading === 'all' ? (
              <>
                <LoaderCircle size={16} aria-hidden="true" className="shrink-0 animate-spin" />
                {downloadProgress.total > 0 ? `轉換中 ${downloadProgress.current} / ${downloadProgress.total}` : '準備中'}
              </>
            ) : (
              '下載全部（ZIP）'
            )}
          </button>
          <button type="button" onClick={() => setIsFullscreen(true)} title="放大全螢幕檢視" className={OUTLINE_BUTTON}>
            <Maximize size={16} aria-hidden="true" className="shrink-0" />
            放大
          </button>
          {onSeekSection && currentCard.time && (
            <button type="button" onClick={() => onSeekSection(timeToSeconds(currentCard.time ?? ''))} className={OUTLINE_BUTTON}>
              {canPlay && <Play size={12} fill="currentColor" aria-hidden="true" className="shrink-0" />}
              {canPlay ? `從 ${clock(currentCard.time)} 開始播` : `看 ${clock(currentCard.time)} 的逐字稿`}
            </button>
          )}
          <p className={`text-note md:hidden ${MUTED}`}>瀏覽器跳出下載提示時，請按允許。</p>
        </div>

        <div className="min-w-0 md:col-start-1 md:row-span-2 md:row-start-1 min-[68.75rem]:row-span-1">
          <SideHeading note={`${episode.cards.length} 段＋總結、封面`}>選一張</SideHeading>
          <nav ref={listRef} aria-label="跳到某一張圖卡" className="relative md:-mx-1.5 md:max-h-[628px] md:overflow-y-auto md:px-1.5 md:[scrollbar-width:thin]">
            {cardsToRender.map((card, i) => {
              const [tag, name] = cardLabel(card);
              return (
                <button key={i} type="button" onClick={() => setCurrentIndex(i)} aria-current={i === currentIndex ? 'true' : undefined} className={ROW_LINK}>
                  <span className={`min-w-[3.2em] shrink-0 font-normal ${i === currentIndex ? TAG_ON_TINT : TAG}`}>{tag}</span>
                  <span className="min-w-0">{name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* --- Hidden Container for Exporting All Cards --- */}
      <div
        ref={hiddenContainerRef}
        // 靠零寬高裁掉來藏。不能用 visibility:hidden：html-to-image 會把它一起抄進去，下載的圖就變成全透明
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
        aria-hidden="true"
      >
        {cardsToRender.map((card, i) => (
          <ExportableCard
            key={i}
            card={card}
            {...numbering(i)}
            isPreview={false}
            episode={episode}
            headlineText={headlineText}
            coverTopics={coverTopics}
            thumbDataUrl={thumbDataUrl}
            isDark={isDark}
          />
        ))}
      </div>
    </>
  );
}
