import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <p className="text-meta font-bold text-brand-ochre dark:text-brand-yellow mb-2">404</p>
        <h1 className="text-title mb-3 text-zinc-900 dark:text-zinc-100">找不到這個頁面</h1>
        <p className="text-zinc-500 dark:text-zinc-400 mb-8 text-body leading-reading">
          您要找的頁面可能已經被移除、名稱已經變更，或是暫時無法使用。
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink rounded-xl font-bold hover:bg-brand-ochre dark:hover:bg-brand-ochre transition-colors shadow-md"
        >
          返回首頁
        </Link>
      </div>
    </div>
  );
}
