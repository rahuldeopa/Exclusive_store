import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EpubView } from 'react-reader';
import { Document, Page, pdfjs } from 'react-pdf';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Film,
  List,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  RotateCw,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import VideoTrigger from './VideoTrigger';
import AudioSection from './AudioSection';
import { useTheme } from '../../contexts/ThemeContext';
import {
  DEFAULT_READER_PREFS,
  KINDLE_THEMES,
  MARGIN_OPTIONS,
  buildEpubThemeRules,
} from './kindleThemes';
import {
  KindleSearchDrawer,
  KindleSettingsPanel,
  KindleTocDrawer,
} from './KindleMenus';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const PREFS_KEY = 'kindle_reader_prefs_v1';

function loadPrefs(isDark) {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      return { ...DEFAULT_READER_PREFS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_READER_PREFS, themeId: isDark ? 'night' : 'sepia' };
}

function flattenToc(items = []) {
  const flat = [];
  for (const item of items) {
    flat.push(item);
    if (item.subitems?.length) flat.push(...flattenToc(item.subitems));
  }
  return flat;
}

function linkifyPlainTextUrls(doc) {
  if (!doc?.body || !doc.createTreeWalker) return;
  const urlRe = /(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
  const nodes = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, null, false);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('a, script, style, code, pre')) continue;
    if (urlRe.test(node.nodeValue || '')) nodes.push(node);
    urlRe.lastIndex = 0;
  }

  for (const textNode of nodes) {
    const text = textNode.nodeValue || '';
    const frag = doc.createDocumentFragment();
    let last = 0;
    urlRe.lastIndex = 0;
    let m;
    while ((m = urlRe.exec(text))) {
      let rawUrl = m[0];
      let trailing = '';
      while (/[.,;!?)]$/.test(rawUrl)) {
        trailing = rawUrl.slice(-1) + trailing;
        rawUrl = rawUrl.slice(0, -1);
      }
      if (m.index > last) frag.appendChild(doc.createTextNode(text.slice(last, m.index)));
      const a = doc.createElement('a');
      a.href = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      a.textContent = rawUrl;
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      frag.appendChild(a);
      if (trailing) frag.appendChild(doc.createTextNode(trailing));
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(doc.createTextNode(text.slice(last)));
    textNode.parentNode?.replaceChild(frag, textNode);
  }
}

function ensureIframeSandboxPermissions(iframe) {
  if (!iframe?.sandbox) return;
  try {
    iframe.sandbox.add(
      'allow-popups',
      'allow-popups-to-escape-sandbox',
      'allow-top-navigation-by-user-activation'
    );
  } catch {
    // ignore if sandbox DOMTokenList is read-only
  }
}

function wireExternalLinks(doc, win) {
  ensureIframeSandboxPermissions(win.frameElement);

  linkifyPlainTextUrls(doc);

  doc.querySelectorAll('a[href]').forEach((link) => {
    const rawHref = (link.getAttribute('href') || '').trim();
    if (!rawHref || rawHref.startsWith('#')) return;

    const cleanHref = rawHref.startsWith('//') ? `https:${rawHref}` : rawHref;
    if (cleanHref !== link.getAttribute('href')) {
      link.setAttribute('href', cleanHref);
    }

    if (/^(mailto|tel):/i.test(cleanHref)) {
      link.removeAttribute('target');
      link.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.location.assign(cleanHref);
      });
      return;
    }

    if (/^https?:\/\//i.test(cleanHref)) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }
  });
}

function findChapterLabel(toc, href) {
  if (!href || !toc?.length) return '';
  const target = href.split('#')[0];
  const targetBase = target.split('/').pop();
  const flat = flattenToc(toc);
  const match = flat.find((item) => {
    if (!item.href) return false;
    const itemPath = item.href.split('#')[0];
    return itemPath === target || itemPath.split('/').pop() === targetBase;
  });
  return match?.label?.trim() || '';
}

export default function DigitalBookViewer({ passcode, initialContent, onLock }) {
  const { isDark } = useTheme();

  // Reader preferences (theme, font size, family, spacing, margins, flow)
  const [prefs, setPrefs] = useState(() => loadPrefs(isDark));
  const theme = KINDLE_THEMES[prefs.themeId] || KINDLE_THEMES.sepia;

  const updatePrefs = useCallback((patch) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Stable storage prefix per book
  const docMedia = initialContent?.media?.find((m) => m.type === 'DOCUMENT');
  const videos = initialContent?.media?.filter((m) => m.type === 'VIDEO') || [];
  const audios = initialContent?.media?.filter((m) => m.type === 'AUDIO') || [];
  const bookUrl = docMedia?.url || docMedia?.playUrl;
  const isEpub = Boolean(bookUrl && (bookUrl.toLowerCase().includes('.epub') || bookUrl.toLowerCase().includes('type=epub')));
  const storageId = useMemo(
    () => (initialContent?.id ? `book_${initialContent.id}` : `book_${(passcode || 'default').trim().toLowerCase()}`),
    [initialContent?.id, passcode]
  );

  // Saved position & bookmarks
  const [location, setLocation] = useState(() => {
    try {
      return localStorage.getItem(`${storageId}_loc`) || null;
    } catch {
      return null;
    }
  });
  const [bookmarks, setBookmarks] = useState(() => {
    try {
      const raw = localStorage.getItem(`${storageId}_bookmarks`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // EPUB fetch state
  const [epubData, setEpubData] = useState(null);
  const [epubLoading, setEpubLoading] = useState(false);
  const [epubError, setEpubError] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Rendition & navigation state
  const [rendition, setRendition] = useState(null);
  const [toc, setToc] = useState([]);
  const [activeHref, setActiveHref] = useState('');
  const [currentCfi, setCurrentCfi] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [scrubPct, setScrubPct] = useState(null);
  const [locationsReady, setLocationsReady] = useState(false);
  const [pageInfo, setPageInfo] = useState({ page: 0, total: 0 });
  const [atEdges, setAtEdges] = useState({ atStart: true, atEnd: false });

  // UI chrome & drawers
  const [chromeVisible, setChromeVisible] = useState(true);
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // PDF fallback state
  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pdfError, setPdfError] = useState(false);
  const [stageWidth, setStageWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 800));

  const epubViewRef = useRef(null);
  const renditionRef = useRef(null);
  const stageRef = useRef(null);
  const rootRef = useRef(null);
  const scrubTimerRef = useRef(null);
  const prefsRef = useRef(prefs);
  const themeRef = useRef(theme);
  useEffect(() => {
    prefsRef.current = prefs;
    themeRef.current = theme;
  }, [prefs, theme]);

  useEffect(() => () => {
    clearTimeout(scrubTimerRef.current);
  }, []);

  // Hide global floating theme toggle while Kindle reader is active
  useEffect(() => {
    document.documentElement.dataset.ebookReader = 'true';
    return () => {
      delete document.documentElement.dataset.ebookReader;
    };
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  // Fetch EPUB binary once
  useEffect(() => {
    if (!isEpub || !bookUrl) return undefined;
    let cancelled = false;
    setEpubLoading(true);
    setEpubError(null);
    fetch(bookUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch book (${res.status})`);
        return res.arrayBuffer();
      })
      .then((buffer) => {
        if (cancelled) return;
        setEpubData(buffer);
        setEpubLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error fetching EPUB:', err);
        setEpubError(err.message || 'Could not load ebook');
        setEpubLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isEpub, bookUrl, reloadNonce]);

  // Live theme & font updates inside epubjs without remounting
  useEffect(() => {
    if (!rendition) return;
    const rules = buildEpubThemeRules(theme, prefs);
    rendition.themes.register('kindle', rules);
    rendition.themes.select('kindle');
    rendition.themes.fontSize(`${prefs.fontSize}%`);
  }, [rendition, theme, prefs]);

  // Upgrade epubjs iframe sandbox attributes BEFORE srcdoc loads (critical for WebKit/Safari snapshots)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof MutationObserver === 'undefined') return undefined;
    el.querySelectorAll('iframe').forEach(ensureIframeSandboxPermissions);
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node?.tagName === 'IFRAME') {
            ensureIframeSandboxPermissions(node);
          } else if (node?.querySelectorAll) {
            node.querySelectorAll('iframe').forEach(ensureIframeSandboxPermissions);
          }
        }
      }
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [epubData, prefs.flow]);

  // Resize epubjs smoothly on mobile rotation, Safari URL bar transitions, and margin changes
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let timer = null;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setStageWidth(rect.width);
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          if (renditionRef.current && rect.width > 0 && rect.height > 0) {
            renditionRef.current.resize(Math.floor(rect.width), Math.floor(rect.height));
          }
        } catch {
          // ignore resize during teardown
        }
      }, 120);
    });
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [prefs.margin, prefs.flow, epubData]);

  const prevPage = useCallback(() => {
    if (isEpub) {
      renditionRef.current?.prev?.();
    } else {
      setPageNumber((p) => Math.max(1, p - 1));
    }
  }, [isEpub]);

  const nextPage = useCallback(() => {
    if (isEpub) {
      renditionRef.current?.next?.();
    } else {
      setPageNumber((p) => Math.min(numPages || 1, p + 1));
    }
  }, [isEpub, numPages]);

  const prevPageRef = useRef(prevPage);
  const nextPageRef = useRef(nextPage);
  useEffect(() => {
    prevPageRef.current = prevPage;
    nextPageRef.current = nextPage;
  }, [prevPage, nextPage]);

  // Attach rendition listeners & iOS Safari-safe touch/tap gestures
  const handleGetRendition = useCallback((r) => {
    renditionRef.current = r;
    setRendition(r);

    const rules = buildEpubThemeRules(themeRef.current, prefsRef.current);
    r.themes.register('kindle', rules);
    r.themes.select('kindle');
    r.themes.fontSize(`${prefsRef.current.fontSize}%`);

    r.on('relocated', (loc) => {
      const cfi = loc?.start?.cfi;
      const href = loc?.start?.href || '';
      if (cfi) {
        setCurrentCfi(cfi);
        try {
          localStorage.setItem(`${storageId}_loc`, cfi);
        } catch {
          // ignore
        }
      }
      setActiveHref(href);
      setPageInfo({
        page: loc?.start?.displayed?.page || 0,
        total: loc?.start?.displayed?.total || 0,
      });
      setAtEdges({
        atStart: Boolean(loc?.atStart),
        atEnd: Boolean(loc?.atEnd),
      });

      const pct = loc?.start?.percentage
        ?? (r.book?.locations?.length?.() ? r.book.locations.percentageFromCfi(cfi) : null);
      if (typeof pct === 'number' && Number.isFinite(pct)) {
        setProgressPct(Math.max(0, Math.min(100, Math.round(pct * 100))));
      }
    });

    // Generate location map asynchronously for accurate progress bar & scrubbing
    if (r.book) {
      r.book.ready
        .then(() => r.book.locations.generate(1024))
        .then(() => {
          setLocationsReady(true);
          const cur = r.currentLocation?.();
          const cfi = cur?.start?.cfi;
          if (cfi && r.book.locations?.length?.()) {
            const pct = r.book.locations.percentageFromCfi(cfi);
            if (typeof pct === 'number' && Number.isFinite(pct)) {
              setProgressPct(Math.max(0, Math.min(100, Math.round(pct * 100))));
            }
          }
        })
        .catch(() => { });
    }

    // Wire iframe gestures (swipe + Kindle tap zones + external/mailto links)
    r.hooks.content.register((contents) => {
      const doc = contents.document;
      const win = contents.window;
      if (!doc || doc.__kindleWired) return;
      doc.__kindleWired = true;

      wireExternalLinks(doc, win);

      let touchStart = null;
      let lastTouchAt = 0;

      const isInteractiveTarget = (target) => {
        const el = target?.nodeType === 1 ? target : target?.parentElement;
        return Boolean(el?.closest?.('a[href], button, input, audio, video'));
      };

      doc.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) {
          touchStart = null;
          return;
        }
        const t = e.touches[0];
        touchStart = { x: t.clientX, y: t.clientY, time: Date.now() };
      }, { passive: true });

      doc.addEventListener('touchend', (e) => {
        const start = touchStart;
        touchStart = null;
        if (!start || e.changedTouches.length !== 1) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        const dt = Date.now() - start.time;

        // Ignore if user was selecting text or tapped a link/media control
        if (win.getSelection?.()?.toString()?.trim()) return;
        if (isInteractiveTarget(e.target)) return;

        lastTouchAt = Date.now();
        const isPaginated = prefsRef.current.flow !== 'scrolled';

        if (isPaginated && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.35 && dt < 700) {
          if (dx < 0) nextPageRef.current();
          else prevPageRef.current();
          return;
        }

        if (Math.hypot(dx, dy) < 12 && dt < 350) {
          const frameRect = win.frameElement?.getBoundingClientRect?.();
          const screenX = (frameRect?.left ?? 0) + t.clientX;
          const vw = window.innerWidth || 1;
          const relX = screenX / vw;
          if (isPaginated && relX < 0.22) prevPageRef.current();
          else if (isPaginated && relX > 0.78) nextPageRef.current();
          else setChromeVisible((v) => !v);
        }
      }, { passive: true });

      doc.addEventListener('click', (e) => {
        if (Date.now() - lastTouchAt < 450) return;
        if (win.getSelection?.()?.toString()?.trim()) return;
        if (isInteractiveTarget(e.target)) return;
        const frameRect = win.frameElement?.getBoundingClientRect?.();
        const screenX = (frameRect?.left ?? 0) + e.clientX;
        const vw = window.innerWidth || 1;
        const relX = screenX / vw;
        const isPaginated = prefsRef.current.flow !== 'scrolled';
        if (isPaginated && relX < 0.16) prevPageRef.current();
        else if (isPaginated && relX > 0.84) nextPageRef.current();
        else setChromeVisible((v) => !v);
      });
    });
  }, [storageId]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (searchOpen || tocOpen || settingsOpen) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') nextPage();
      else if (e.key === 'ArrowLeft') prevPage();
      else if (e.key === 'Escape') {
        setTocOpen(false);
        setSettingsOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextPage, prevPage, searchOpen, tocOpen, settingsOpen]);

  const jumpTo = useCallback((target) => {
    if (!target) return;
    if (target === location) {
      renditionRef.current?.display?.(target);
    } else {
      setLocation(target);
    }
  }, [location]);

  const handleScrub = useCallback((pct) => {
    const book = renditionRef.current?.book;
    if (!book?.locations?.length?.()) return;
    const cfi = book.locations.cfiFromPercentage(pct / 100);
    if (cfi) jumpTo(cfi);
  }, [jumpTo]);

  const chapterLabel = useMemo(
    () => findChapterLabel(toc, activeHref) || initialContent?.title || '',
    [toc, activeHref, initialContent?.title]
  );

  const isBookmarked = useMemo(
    () => Boolean(currentCfi && bookmarks.some((b) => b.cfi === currentCfi)),
    [bookmarks, currentCfi]
  );

  const toggleBookmark = useCallback(() => {
    if (!currentCfi) return;
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.cfi === currentCfi);
      const next = exists
        ? prev.filter((b) => b.cfi !== currentCfi)
        : [
          {
            cfi: currentCfi,
            label: chapterLabel || `Location ${progressPct}%`,
            percent: progressPct,
            createdAt: Date.now(),
          },
          ...prev,
        ];
      try {
        localStorage.setItem(`${storageId}_bookmarks`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [currentCfi, chapterLabel, progressPct, storageId]);

  const deleteBookmark = useCallback((cfi) => {
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.cfi !== cfi);
      try {
        localStorage.setItem(`${storageId}_bookmarks`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [storageId]);

  const toggleFullscreen = useCallback(async () => {
    const el = rootRef.current || document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      try {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        else setIsFullscreen((f) => !f);
      } catch {
        setIsFullscreen((f) => !f);
      }
    } else {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch {
        setIsFullscreen(false);
      }
    }
  }, []);

  const marginObj = MARGIN_OPTIONS.find((m) => m.id === prefs.margin) || MARGIN_OPTIONS[0];
  const isCompactWidth = stageWidth < 640;
  const horizontalPad = isCompactWidth ? marginObj.mobilePx : marginObj.desktopPx;
  const epubOptions = useMemo(() => ({
    flow: prefs.flow === 'scrolled' ? 'scrolled-doc' : 'paginated',
    manager: prefs.flow === 'scrolled' ? 'continuous' : 'default',
    spread: 'none',
    minSpreadWidth: 1100,
    allowScriptedContent: true,
    allowPopups: true,
    resizeOnOrientationChange: true,
  }), [prefs.flow]);

  const epubViewStyles = useMemo(() => ({
    viewHolder: {
      position: 'relative',
      height: '100%',
      width: '100%',
      overflow: 'hidden',
      backgroundColor: theme.bg,
    },
    view: {
      height: '100%',
      width: '100%',
      overflow: prefs.flow === 'scrolled' ? 'auto' : 'hidden',
      WebkitOverflowScrolling: 'touch',
    },
  }), [theme.bg, prefs.flow]);

  if (!initialContent) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[100dvh]"
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        <Loader2 className="w-10 h-10 animate-spin mb-4" style={{ color: theme.accent }} />
        <p className="text-sm font-medium opacity-75">Opening book…</p>
      </div>
    );
  }

  if (!bookUrl) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[100dvh] px-6 text-center"
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        <BookOpen className="w-12 h-12 mb-4 opacity-40" />
        <h2 className="text-2xl font-serif font-semibold mb-2">No Document Available</h2>
        <p className="text-sm opacity-70 max-w-sm">
          We couldn&apos;t find a PDF or EPUB for this title. Please contact the administrator.
        </p>
        {onLock && (
          <button
            type="button"
            onClick={onLock}
            className="mt-6 px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-widest text-white"
            style={{ backgroundColor: theme.accent }}
          >
            Enter Another Code
          </button>
        )}
      </div>
    );
  }

  const hasCompanion = videos.length > 0 || audios.length > 0;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[55] flex flex-col w-full h-[100dvh] overflow-hidden select-none transition-colors duration-300"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      {/* Kindle Top Bar */}
      <AnimatePresence>
        {chromeVisible && (
          <motion.header
            initial={{ y: -64, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -64, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute top-0 inset-x-0 z-30 border-b backdrop-blur-md"
            style={{
              backgroundColor: `${theme.chromeBg}ee`,
              borderColor: theme.border,
              paddingTop: 'env(safe-area-inset-top)',
              paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
            }}
          >
            <div className="max-w-5xl mx-auto h-12 sm:h-14 [@media(max-height:500px)_and_(orientation:landscape)]:h-10 flex items-center justify-between gap-1 sm:gap-2 px-1 sm:px-3">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                {isEpub && (
                  <button
                    type="button"
                    onClick={() => setTocOpen(true)}
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-opacity hover:opacity-75 active:scale-95"
                    aria-label="Table of contents and bookmarks"
                    title="Contents & Bookmarks"
                  >
                    <List className="w-5 h-5" />
                  </button>
                )}
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base font-serif font-semibold truncate leading-tight">
                    {initialContent.title}
                  </h1>
                  <p className="text-[10px] sm:text-[11px] truncate leading-tight" style={{ color: theme.muted }}>
                    {isEpub
                      ? chapterLabel || 'Kindle Edition'
                      : numPages
                        ? `Page ${pageNumber} of ${numPages}`
                        : 'Document'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                {hasCompanion && (
                  <button
                    type="button"
                    onClick={() => setMediaOpen(true)}
                    className="h-9 px-2.5 sm:px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 mr-0.5"
                    style={{ backgroundColor: `${theme.accent}18`, color: theme.accent }}
                    aria-label="Companion audio and video"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Extras</span>
                  </button>
                )}
                {isEpub && (
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="w-10 h-10 rounded-full flex items-center justify-center hover:opacity-75 active:scale-95"
                    aria-label="Search in book"
                    title="Search"
                  >
                    <Search className="w-[18px] h-[18px]" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:opacity-75 active:scale-95"
                  aria-label="Display and font settings"
                  title="Display Settings"
                >
                  <span className="font-serif text-base font-bold tracking-tight">Aa</span>
                </button>
                {isEpub && (
                  <button
                    type="button"
                    onClick={toggleBookmark}
                    className="w-10 h-10 rounded-full flex items-center justify-center hover:opacity-75 active:scale-95"
                    aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                    title={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
                  >
                    <Bookmark
                      className="w-[18px] h-[18px]"
                      style={{ color: isBookmarked ? theme.accent : theme.text }}
                      fill={isBookmarked ? theme.accent : 'none'}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center hover:opacity-75 active:scale-95"
                  aria-label="Toggle full screen"
                  title="Full Screen"
                >
                  {isFullscreen ? <Minimize2 className="w-[18px] h-[18px]" /> : <Maximize2 className="w-[18px] h-[18px]" />}
                </button>
                {onLock && (
                  <button
                    type="button"
                    onClick={onLock}
                    className="w-10 h-10 rounded-full flex items-center justify-center hover:opacity-75 active:scale-95"
                    aria-label="Lock and exit book"
                    title="Lock"
                  >
                    <Lock className="w-[17px] h-[17px]" />
                  </button>
                )}
              </div>
            </div>
          </motion.header>
        )}
      </AnimatePresence>

      {/* Main Kindle Reading Stage — fixed safe-frame padding keeps text clear of HUD & prevents re-pagination */}
      <main
        className="relative flex-1 min-h-0 w-full flex justify-center overflow-hidden pt-[calc(3.25rem+env(safe-area-inset-top))] sm:pt-[calc(3.75rem+env(safe-area-inset-top))] pb-[calc(4.5rem+env(safe-area-inset-bottom))] [@media(max-height:500px)_and_(orientation:landscape)]:pt-[calc(2.65rem+env(safe-area-inset-top))] [@media(max-height:500px)_and_(orientation:landscape)]:pb-[calc(2.85rem+env(safe-area-inset-bottom))]"
        style={{
          paddingLeft: 'env(safe-area-inset-left)',
          paddingRight: 'env(safe-area-inset-right)',
        }}
      >
        {isEpub ? (
          <div className="relative w-full max-w-[840px] h-full flex items-center">
            {/* Desktop / tablet side turn buttons (hidden on compact landscape phones) */}
            {prefs.flow === 'paginated' && epubData && (
              <button
                type="button"
                onClick={prevPage}
                disabled={atEdges.atStart}
                className="hidden md:flex [@media(max-height:500px)]:hidden w-10 h-24 items-center justify-center rounded-xl opacity-35 hover:opacity-90 disabled:opacity-10 transition-opacity shrink-0"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div
              ref={stageRef}
              className="relative flex-1 h-full min-w-0 overflow-hidden"
              style={{
                paddingLeft: horizontalPad,
                paddingRight: horizontalPad,
              }}
            >
              {epubLoading ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-9 h-9 animate-spin" style={{ color: theme.accent }} />
                  <p className="text-sm font-medium" style={{ color: theme.muted }}>
                    Opening {initialContent.title}…
                  </p>
                </div>
              ) : epubError ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                  <p className="font-semibold mb-1">Couldn&apos;t open ebook</p>
                  <p className="text-xs mb-4" style={{ color: theme.muted }}>{epubError}</p>
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <RotateCw className="w-3.5 h-3.5" /> Retry
                  </button>
                </div>
              ) : epubData ? (
                <EpubView
                  key={`${bookUrl}-${prefs.flow}`}
                  ref={epubViewRef}
                  url={epubData}
                  location={location}
                  locationChanged={(loc) => setLocation(loc)}
                  tocChanged={(items) => setToc(items || [])}
                  getRendition={handleGetRendition}
                  epubOptions={epubOptions}
                  epubViewStyles={epubViewStyles}
                  loadingView={(
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-8 h-8 animate-spin" style={{ color: theme.accent }} />
                      <p className="text-xs font-medium" style={{ color: theme.muted }}>Formatting pages…</p>
                    </div>
                  )}
                />
              ) : null}
            </div>

            {prefs.flow === 'paginated' && epubData && (
              <button
                type="button"
                onClick={nextPage}
                disabled={atEdges.atEnd}
                className="hidden md:flex [@media(max-height:500px)]:hidden w-10 h-24 items-center justify-center rounded-xl opacity-35 hover:opacity-90 disabled:opacity-10 transition-opacity shrink-0"
                aria-label="Next page"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>
        ) : (
          <div
            ref={stageRef}
            onClick={() => setChromeVisible((v) => !v)}
            className="w-full h-full overflow-y-auto overscroll-contain flex justify-center py-3 px-3"
          >
            {pdfError ? (
              <div className="my-auto text-center p-6 max-w-sm">
                <p className="font-semibold mb-2">PDF Load Failed</p>
                <p className="text-xs" style={{ color: theme.muted }}>
                  The document could not be loaded. Check your connection and try again.
                </p>
              </div>
            ) : (
              <Document
                file={bookUrl}
                onLoadSuccess={({ numPages: total }) => {
                  setNumPages(total);
                  setPageNumber(1);
                }}
                onLoadError={() => setPdfError(true)}
                loading={(
                  <div className="py-20 flex flex-col items-center">
                    <Loader2 className="w-8 h-8 animate-spin mb-3" style={{ color: theme.accent }} />
                    <p className="text-xs" style={{ color: theme.muted }}>Rendering page…</p>
                  </div>
                )}
              >
                <Page
                  pageNumber={pageNumber}
                  width={Math.min(Math.max(stageWidth - 24, 260), 820)}
                  renderTextLayer
                  renderAnnotationLayer
                />
              </Document>
            )}
          </div>
        )}
      </main>

      {/* Subtle Whisper Footer when Chrome is Hidden (Kindle reading status) */}
      {!chromeVisible && isEpub && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[max(4px,env(safe-area-inset-bottom))] z-20 flex items-center justify-between px-5 text-[11px] font-medium opacity-55"
          style={{ color: theme.muted }}
        >
          <span className="truncate max-w-[65%]">
            {pageInfo.page > 0 && pageInfo.total > 0
              ? `Page ${pageInfo.page} of ${pageInfo.total}`
              : chapterLabel}
          </span>
          <span className="tabular-nums">{progressPct}%</span>
        </div>
      )}

      {/* Kindle Bottom Progress Bar */}
      <AnimatePresence>
        {chromeVisible && (
          <motion.footer
            initial={{ y: 72, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 72, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute bottom-0 inset-x-0 z-30 border-t backdrop-blur-md"
            style={{
              backgroundColor: `${theme.chromeBg}ee`,
              borderColor: theme.border,
              paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
              paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
            }}
          >
            <div className="max-w-3xl mx-auto px-2 py-2 [@media(max-height:500px)_and_(orientation:landscape)]:py-1 flex flex-col [@media(max-height:500px)_and_(orientation:landscape)]:flex-row [@media(max-height:500px)_and_(orientation:landscape)]:items-center gap-1.5 [@media(max-height:500px)_and_(orientation:landscape)]:gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={prevPage}
                  disabled={isEpub ? atEdges.atStart : pageNumber <= 1}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 disabled:opacity-25"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {isEpub ? (
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={scrubPct ?? progressPct}
                    disabled={!locationsReady}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setScrubPct(val);
                      clearTimeout(scrubTimerRef.current);
                      scrubTimerRef.current = setTimeout(() => {
                        handleScrub(val);
                        setScrubPct(null);
                      }, 100);
                    }}
                    className="flex-1 h-1.5 cursor-pointer disabled:opacity-40 accent-[#ff6b35]"
                    aria-label="Book progress"
                  />
                ) : (
                  <input
                    type="range"
                    min={1}
                    max={numPages || 1}
                    value={pageNumber}
                    disabled={!numPages}
                    onChange={(e) => setPageNumber(Number(e.target.value))}
                    className="flex-1 h-1.5 cursor-pointer accent-[#ff6b35]"
                    aria-label="PDF page"
                  />
                )}

                <button
                  type="button"
                  onClick={nextPage}
                  disabled={isEpub ? atEdges.atEnd : pageNumber >= (numPages || 1)}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 disabled:opacity-25"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] px-1 shrink-0" style={{ color: theme.muted }}>
                <span className="truncate max-w-[65%] [@media(max-height:500px)_and_(orientation:landscape)]:hidden">
                  {isEpub
                    ? chapterLabel || 'Tap sides to turn pages • Tap center for menu'
                    : `Page ${pageNumber} of ${numPages || '—'}`}
                </span>
                <span className="tabular-nums font-semibold">
                  {isEpub
                    ? `${pageInfo.page > 0 ? `p. ${pageInfo.page}/${pageInfo.total} • ` : ''}${scrubPct ?? progressPct}%`
                    : numPages
                      ? `${Math.round((pageNumber / numPages) * 100)}%`
                      : ''}
                </span>
              </div>
            </div>
          </motion.footer>
        )}
      </AnimatePresence>

      {/* TOC & Bookmarks Drawer */}
      <KindleTocDrawer
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        title={initialContent.title}
        toc={toc}
        activeHref={activeHref}
        bookmarks={bookmarks}
        onSelectHref={jumpTo}
        onSelectCfi={jumpTo}
        onDeleteBookmark={deleteBookmark}
        theme={theme}
      />

      {/* Display / Font / Theme Sheet */}
      <KindleSettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        theme={theme}
        isEpub={isEpub}
      />

      {/* In-Book Search Drawer */}
      <KindleSearchDrawer
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        book={rendition?.book}
        onSelectCfi={jumpTo}
        theme={theme}
      />

      {/* Companion Audio & Video Sheet */}
      <AnimatePresence>
        {mediaOpen && hasCompanion && (
          <div className="fixed inset-0 z-[80] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMediaOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="relative z-10 w-[min(92vw,400px)] h-full overflow-y-auto overscroll-contain p-5 shadow-2xl border-l"
              style={{
                backgroundColor: theme.chromeBg,
                color: theme.text,
                borderColor: theme.border,
                paddingTop: 'max(1rem, env(safe-area-inset-top))',
                paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
              }}
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: theme.muted }}>
                  Companion Media
                </h3>
                <button
                  type="button"
                  onClick={() => setMediaOpen(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: theme.surface }}
                  aria-label="Close companion media"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-4">
                {videos.map((v, idx) => {
                  const vUrl = v.url || v.playUrl || (v.youtubeId ? `https://www.youtube.com/watch?v=${v.youtubeId}` : '');
                  return <VideoTrigger key={idx} title={v.title} url={vUrl} />;
                })}
                {audios.length > 0 && (
                  <div className="pt-3">
                    <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider" style={{ color: theme.muted }}>
                      <Volume2 className="w-4 h-4" /> Audio Notes
                    </div>
                    <AudioSection
                      tracks={audios.map((a, i) => ({
                        id: i,
                        title: a.title,
                        url: a.url || a.playUrl || '',
                      }))}
                    />
                  </div>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
