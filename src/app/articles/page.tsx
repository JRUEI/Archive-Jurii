import type { Metadata } from 'next';
import { getArticleGroups } from '@/lib/articles';
import ArticlesIndexClient from '@/components/ArticlesIndexClient';

export const metadata: Metadata = {
  title: '報導・訪談 — 逢田珠里依｜SHOWROOM',
  description: '逢田珠里依與 ≒JOY 的媒體報導、訪談索引與跨篇專題總整：中文重點、成員對照與原文連結。',
};

export default function ArticlesPage() {
  const groups = getArticleGroups();
  return <ArticlesIndexClient groups={groups} />;
}
