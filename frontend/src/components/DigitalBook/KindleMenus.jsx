import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  List,
  Loader2,
  Minus,
  Plus,
  Search,
  ScrollText,
  Trash2,
  X,
} from 'lucide-react';
import { FONT_FAMILIES, KINDLE_THEMES, LINE_SPACINGS, MARGIN_OPTIONS } from './kindleThemes';

function normalizeHref(href = '') {
  return href.split('#')[0];
}

function TocList({ items, activeHref, onSelect, theme, depth = 0 }) {
  if (!items?.length) return null;
  return (
    <div className="space-y-0.5">
      {items.map((item, idx) => {
        const active = activeHref && normalizeHref(item.href) === normalizeHref(activeHref);
        return (
          <div key={`${item.href}-${idx}`}>
            <button
              type="button"
              onClick={() => onSelect(item.href)}
              className="w-full text-left px-4 py-3 rounded-xl flex items-center justify-between gap-3 transition-colors"
              style={{
                paddingLeft: `${1 + depth * 0.85}rem`,
                backgroundColor: active ? `${theme.accent}18` : 'transparent',
                color: active ? theme.accent : theme.text,
              }}
            >
              <span className={`text-sm leading-snug line-clamp-2 ${active ? 'font-semibold' : 'font-normal'}`}>
                {item.label?.trim() || 'Untitled Chapter'}
              </span>
              <ChevronRight className="w-4 h-4 shrink-0 opacity-45" />
            </button>
            {item.subitems?.length > 0 && (
              <TocList
                items={item.subitems}
                activeHref={activeHref}
                onSelect={onSelect}
                theme={theme}
                depth={depth + 1}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function KindleTocDrawer({
  open,
  onClose,
  title,
  toc,
  activeHref,
  bookmarks,
  onSelectHref,
  onSelectCfi,
  onDeleteBookmark,
  theme,
}) {
  const [tab, setTab] = useState('chapters');

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative z-10 w-[min(86vw,360px)] h-full flex flex-col shadow-2xl border-r"
            style={{
              backgroundColor: theme.chromeBg,
              color: theme.text,
              borderColor: theme.border,
              paddingLeft: 'env(safe-area-inset-left)',
            }}
            aria-label="Contents and Bookmarks"
          >
            <div
              className="flex items-center justify-between gap-3 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 border-b"
              style={{ borderColor: theme.border }}
            >
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: theme.muted }}>
                  Library
                </p>
                <h2 className="text-base font-serif font-semibold truncate">{title}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-opacity hover:opacity-75"
                style={{ backgroundColor: theme.surface }}
                aria-label="Close contents"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2.5 border-b flex gap-2" style={{ borderColor: theme.border }}>
              {[
                { id: 'chapters', label: 'Contents', Icon: List },
                { id: 'bookmarks', label: `Bookmarks (${bookmarks.length})`, Icon: Bookmark },
              ].map(({ id, label, Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className="flex-1 h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    style={{
                      backgroundColor: active ? theme.accent : theme.surface,
                      color: active ? '#ffffff' : theme.muted,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {tab === 'chapters' ? (
                toc?.length > 0 ? (
                  <TocList
                    items={toc}
                    activeHref={activeHref}
                    onSelect={(href) => {
                      onSelectHref(href);
                      onClose();
                    }}
                    theme={theme}
                  />
                ) : (
                  <p className="text-sm text-center py-10 px-4" style={{ color: theme.muted }}>
                    No table of contents entries found for this book.
                  </p>
                )
              ) : bookmarks.length > 0 ? (
                <div className="space-y-1.5 p-1">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.cfi}
                      className="flex items-center gap-2 p-3 rounded-xl border"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCfi(bm.cfi);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p className="text-sm font-medium truncate">{bm.label || 'Saved Location'}</p>
                        <p className="text-[11px] mt-0.5" style={{ color: theme.muted }}>
                          {bm.percent != null ? `${bm.percent}% • ` : ''}
                          {new Date(bm.createdAt).toLocaleDateString()}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.cfi)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 opacity-65 hover:opacity-100"
                        aria-label="Delete bookmark"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 px-4">
                  <Bookmark className="w-8 h-8 mx-auto mb-3 opacity-35" />
                  <p className="text-sm font-medium">No bookmarks yet</p>
                  <p className="text-xs mt-1" style={{ color: theme.muted }}>
                    Tap the bookmark icon in the top bar while reading to save a page.
                  </p>
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function KindleSettingsPanel({ open, onClose, prefs, onUpdatePrefs, theme, isEpub }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-start sm:justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <motion.div
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative z-10 w-full sm:w-[370px] sm:mt-[calc(3.75rem+env(safe-area-inset-top))] sm:mr-[max(1rem,env(safe-area-inset-right))] rounded-t-3xl sm:rounded-2xl border shadow-2xl max-h-[85dvh] overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            style={{
              backgroundColor: theme.chromeBg,
              color: theme.text,
              borderColor: theme.border,
            }}
            role="dialog"
            aria-label="Reading display settings"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: theme.muted }}>
                Display Settings
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ backgroundColor: theme.surface }}
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Theme Swatches */}
              <div>
                <p className="text-xs font-semibold mb-2" style={{ color: theme.muted }}>Page Color</p>
                <div className="grid grid-cols-4 gap-2">
                  {Object.values(KINDLE_THEMES).map((t) => {
                    const active = prefs.themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onUpdatePrefs({ themeId: t.id })}
                        className="h-12 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95"
                        style={{
                          backgroundColor: t.swatchBg,
                          color: t.swatchText,
                          borderColor: active ? theme.accent : theme.border,
                        }}
                      >
                        <span className="text-xs font-semibold flex items-center gap-1">
                          {active && <Check className="w-3 h-3" />}
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isEpub && (
                <>
                  {/* Font Size */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-semibold" style={{ color: theme.muted }}>Font Size</p>
                      <span className="text-xs font-mono font-semibold">{prefs.fontSize}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdatePrefs({ fontSize: Math.max(80, prefs.fontSize - 8) })}
                        className="h-10 w-12 rounded-xl border flex items-center justify-center active:scale-95"
                        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                        aria-label="Decrease font size"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="range"
                        min={80}
                        max={176}
                        step={4}
                        value={prefs.fontSize}
                        onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
                        className="flex-1 accent-[#ff6b35] cursor-pointer"
                        aria-label="Font size"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdatePrefs({ fontSize: Math.min(176, prefs.fontSize + 8) })}
                        className="h-10 w-12 rounded-xl border flex items-center justify-center active:scale-95"
                        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                        aria-label="Increase font size"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Font Family */}
                  <div>
                    <p className="text-xs font-semibold mb-2" style={{ color: theme.muted }}>Font</p>
                    <div className="grid grid-cols-3 gap-2">
                      {FONT_FAMILIES.map((f) => {
                        const active = prefs.fontFamily === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => onUpdatePrefs({ fontFamily: f.id })}
                            className="h-10 px-2 rounded-xl border text-xs font-medium transition-colors"
                            style={{
                              fontFamily: f.stack,
                              backgroundColor: active ? `${theme.accent}18` : theme.surface,
                              borderColor: active ? theme.accent : theme.border,
                              color: active ? theme.accent : theme.text,
                            }}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Line Spacing & Margins */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs font-semibold mb-2" style={{ color: theme.muted }}>Spacing</p>
                      <div className="flex gap-1">
                        {LINE_SPACINGS.map((ls) => {
                          const active = Math.abs(prefs.lineHeight - ls.value) < 0.05;
                          return (
                            <button
                              key={ls.id}
                              type="button"
                              onClick={() => onUpdatePrefs({ lineHeight: ls.value })}
                              className="flex-1 h-9 rounded-lg border text-[11px] font-semibold"
                              style={{
                                backgroundColor: active ? `${theme.accent}18` : theme.surface,
                                borderColor: active ? theme.accent : theme.border,
                                color: active ? theme.accent : theme.text,
                              }}
                            >
                              {ls.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold mb-2" style={{ color: theme.muted }}>Margins</p>
                      <div className="flex gap-1">
                        {MARGIN_OPTIONS.map((m) => {
                          const active = prefs.margin === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onUpdatePrefs({ margin: m.id })}
                              className="flex-1 h-9 rounded-lg border text-[11px] font-semibold"
                              style={{
                                backgroundColor: active ? `${theme.accent}18` : theme.surface,
                                borderColor: active ? theme.accent : theme.border,
                                color: active ? theme.accent : theme.text,
                              }}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Page Flip vs Scroll */}
                  <div>
                    <p className="text-xs font-semibold mb-2" style={{ color: theme.muted }}>Reading Mode</p>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'paginated', label: 'Page Flip', Icon: BookOpen },
                        { id: 'scrolled', label: 'Continuous Scroll', Icon: ScrollText },
                      ].map(({ id, label, Icon }) => {
                        const active = prefs.flow === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onUpdatePrefs({ flow: id })}
                            className="h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5"
                            style={{
                              backgroundColor: active ? `${theme.accent}18` : theme.surface,
                              borderColor: active ? theme.accent : theme.border,
                              color: active ? theme.accent : theme.text,
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function KindleSearchDrawer({ open, onClose, book, onSelectCfi, theme }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const runSearch = async (e) => {
    e?.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q || !book) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      await book.ready;
      const found = [];
      const tasks = [];
      book.spine.each((item) => {
        tasks.push((async () => {
          try {
            await item.load(book.load.bind(book));
            const doc = item.document;
            if (!doc) return;
            const textNodes = [];
            const walker = doc.createTreeWalker(doc.body || doc, NodeFilter.SHOW_TEXT, null, false);
            let n;
            while ((n = walker.nextNode())) textNodes.push(n);
            const rawText = textNodes.map((tn) => tn.textContent || '').join('');
            const lower = rawText.toLowerCase();
            let pos = lower.indexOf(q);
            while (pos !== -1 && found.length < 40) {
              let idx = 0;
              let offset = pos;
              while (idx < textNodes.length) {
                const len = (textNodes[idx].textContent || '').length;
                if (offset < len) break;
                offset -= len;
                idx += 1;
              }
              if (idx < textNodes.length) {
                try {
                  const range = doc.createRange();
                  range.setStart(textNodes[idx], offset);
                  range.setEnd(textNodes[idx], Math.min((textNodes[idx].textContent || '').length, offset + q.length));
                  const cfi = item.cfiFromRange(range);
                  const start = Math.max(0, pos - 36);
                  const end = Math.min(rawText.length, pos + q.length + 48);
                  found.push({
                    cfi,
                    excerpt: `${start > 0 ? '…' : ''}${rawText.slice(start, end).trim()}${end < rawText.length ? '…' : ''}`,
                  });
                } catch {
                  // skip invalid text range
                }
              }
              pos = lower.indexOf(q, pos + q.length);
            }
            item.unload();
          } catch {
            // ignore chapter unload/load errors
          }
        })());
      });
      await Promise.all(tasks);
      setResults(found);
    } finally {
      setSearching(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative z-10 w-[min(90vw,380px)] h-full flex flex-col shadow-2xl border-l"
            style={{
              backgroundColor: theme.chromeBg,
              color: theme.text,
              borderColor: theme.border,
              paddingRight: 'env(safe-area-inset-right)',
            }}
            aria-label="Search book"
          >
            <div
              className="flex items-center gap-2 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 border-b"
              style={{ borderColor: theme.border }}
            >
              <form onSubmit={runSearch} className="flex-1 flex items-center gap-2">
                <div
                  className="flex-1 flex items-center gap-2 px-3 h-10 rounded-xl border"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                >
                  <Search className="w-4 h-4 shrink-0 opacity-60" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search in book…"
                    autoFocus
                    className="w-full bg-transparent text-base sm:text-sm outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 px-3.5 rounded-xl text-xs font-semibold text-white shrink-0"
                  style={{ backgroundColor: theme.accent }}
                >
                  Go
                </button>
              </form>
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: theme.surface }}
                aria-label="Close search"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {searching ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm" style={{ color: theme.muted }}>
                  <Loader2 className="w-4 h-4 animate-spin" /> Searching pages…
                </div>
              ) : results.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider px-1" style={{ color: theme.muted }}>
                    {results.length} {results.length === 1 ? 'match' : 'matches'}
                  </p>
                  {results.map((r, i) => (
                    <button
                      key={`${r.cfi}-${i}`}
                      type="button"
                      onClick={() => {
                        onSelectCfi(r.cfi);
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded-xl border text-sm leading-relaxed transition-colors hover:opacity-90"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                    >
                      {r.excerpt}
                    </button>
                  ))}
                </div>
              ) : query.trim() ? (
                <p className="text-sm text-center py-12" style={{ color: theme.muted }}>
                  No matches found for &ldquo;{query.trim()}&rdquo;.
                </p>
              ) : (
                <p className="text-sm text-center py-12" style={{ color: theme.muted }}>
                  Type a word or phrase to search across the book.
                </p>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
