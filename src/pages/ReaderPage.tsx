import { useCallback, useEffect, useRef, useState } from 'react';
import ePub, { type Book, type Rendition } from 'epubjs';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ReadingStyleControls } from '../components/ReadingStyleControls';
import { downloadEpubWithCache } from '../lib/api';
import { getBookLocations, saveBookLocations } from '../lib/db';
import { getFontCss, GOOGLE_FONTS_HREF } from '../lib/defaults';
import type { BookMeta, ReadingProfile, ReadingStyle } from '../types';

interface ReaderPageProps {
  book: BookMeta;
  profiles: ReadingProfile[];
  activeProfile: ReadingProfile;
  onClose: () => void;
  onProgressChange: (bookId: string, progress: number, cfi: string) => void;
  onSelectBookProfile: (bookId: string, profileId: string) => void;
  onSaveNewProfile: (
    name: string,
    style: ReadingStyle
  ) => Promise<ReadingProfile | null>;
}

const EPUB_GAP = 24;
const TURN_DURATION_MS = 280;
const TURN_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function extractStyle(profile: ReadingProfile): ReadingStyle {
  return {
    fontFamily: profile.fontFamily,
    fontSize: profile.fontSize,
    lineHeight: profile.lineHeight,
    paragraphSpacing: profile.paragraphSpacing,
    marginX: profile.marginX,
    textAlign: profile.textAlign,
    bgColor: profile.bgColor,
    textColor: profile.textColor,
    themeName: profile.themeName,
    readingMode: profile.readingMode,
    pageAnimation: profile.pageAnimation,
  };
}

function applyStyleToIframeDocument(doc: Document, style: ReadingStyle) {
  if (!doc.head.querySelector('#leitor-google-fonts')) {
    const link = doc.createElement('link');
    link.id = 'leitor-google-fonts';
    link.rel = 'stylesheet';
    link.href = GOOGLE_FONTS_HREF;
    doc.head.appendChild(link);
  }

  let styleEl = doc.head.querySelector('#leitor-custom-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = 'leitor-custom-style';
    doc.head.appendChild(styleEl);
  }

  const fontCss = getFontCss(style.fontFamily);
  const isScrolled = style.readingMode === 'scrolled';

  styleEl.textContent = `
    html, body {
      background-color: ${style.bgColor} !important;
      color: ${style.textColor} !important;
      font-family: ${fontCss} !important;
      font-size: ${style.fontSize}px !important;
      line-height: ${style.lineHeight} !important;
      overscroll-behavior-x: none !important;
      -webkit-user-select: ${isScrolled ? 'text' : 'auto'};
      ${isScrolled ? 'padding: 12px 0 48px 0 !important;' : 'touch-action: pan-y pinch-zoom !important;'}
    }
    p, li, blockquote, div, span {
      font-family: ${fontCss} !important;
      color: ${style.textColor} !important;
      line-height: ${style.lineHeight} !important;
      font-size: inherit !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      overflow-wrap: break-word !important;
    }
    p {
      text-align: ${style.textAlign} !important;
      margin-bottom: ${style.paragraphSpacing}em !important;
    }
    h1, h2, h3, h4 {
      color: ${style.textColor} !important;
      font-family: ${fontCss} !important;
      line-height: 1.25 !important;
      max-width: 100% !important;
      overflow-wrap: break-word !important;
    }
    h1 { font-size: 1.65em !important; }
    h2 { font-size: 1.35em !important; }
    h3 { font-size: 1.15em !important; }
    a { color: #9BC0B4 !important; }
    img {
      max-width: 100% !important;
      max-height: 85vh !important;
      height: auto !important;
      display: block !important;
      margin: 0 auto !important;
    }
  `;
}

export function ReaderPage({
  book,
  profiles,
  activeProfile,
  onClose,
  onProgressChange,
  onSelectBookProfile,
  onSaveNewProfile,
}: ReaderPageProps) {
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const curlRef = useRef<HTMLDivElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);

  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const locationsReadyRef = useRef(false);
  const progressRef = useRef(book.progress);
  const currentCfiRef = useRef<string | null>(book.lastCfi);
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;

  const isAnimatingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const animTimerRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hudOpen, setHudOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progress, setProgress] = useState(book.progress);
  const [sliderValue, setSliderValue] = useState(book.progress);
  const [locationsReady, setLocationsReady] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentStyle, setCurrentStyle] = useState<ReadingStyle>(() =>
    extractStyle(activeProfile)
  );

  const currentStyleRef = useRef(currentStyle);
  currentStyleRef.current = currentStyle;
  progressRef.current = progress;

  useEffect(() => {
    setCurrentStyle(extractStyle(activeProfile));
  }, [activeProfile]);

  const applyStyleLive = useCallback((style: ReadingStyle) => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    try {
      const contentsList = rendition.getContents() as unknown as {
        document: Document;
      }[];
      contentsList.forEach((contents) => {
        if (contents?.document) {
          applyStyleToIframeDocument(contents.document, style);
        }
      });
      rendition.themes.fontSize(`${style.fontSize}px`);
    } catch {
      // ignora enquanto iframe inicializa
    }
  }, []);

  useEffect(() => {
    applyStyleLive(currentStyle);
  }, [currentStyle, applyStyleLive]);

  const getPageMetrics = useCallback(() => {
    const root = viewerRef.current;
    const container = root?.querySelector('.epub-container') as HTMLElement | null;
    const view = container?.querySelector('.epub-view') as HTMLElement | null;
    const rendition = renditionRef.current;

    const layoutDelta = (
      rendition as unknown as { manager?: { layout?: { delta?: number } } } | null
    )?.manager?.layout?.delta;

    const width = container?.clientWidth || root?.clientWidth || 1;
    const step = layoutDelta && layoutDelta > 0 ? layoutDelta : width;
    const scrollLeft = container?.scrollLeft ?? 0;
    const maxScroll = container
      ? Math.max(0, container.scrollWidth - container.clientWidth)
      : 0;

    return {
      container,
      view,
      width,
      step,
      scrollLeft,
      maxScroll,
      canNext: scrollLeft < maxScroll - 12,
      canPrev: scrollLeft > 12,
    };
  }, []);

  const hideOverlays = useCallback((withTransition = false) => {
    const items = [shadowRef.current, curlRef.current, veilRef.current];
    items.forEach((el) => {
      if (!el) return;
      el.style.transition = withTransition ? 'opacity 180ms ease-out' : 'none';
      el.style.opacity = '0';
    });
  }, []);

  const updatePaperOverlay = useCallback(
    (
      dx: number,
      viewerWidth: number,
      withTransition = false,
      durationMs = TURN_DURATION_MS
    ) => {
      const shadowEl = shadowRef.current;
      const curlEl = curlRef.current;
      const veilEl = veilRef.current;
      if (!shadowEl || !curlEl || !veilEl) return;

      const absDx = Math.abs(dx);
      if (absDx < 1) {
        hideOverlays(false);
        return;
      }

      const p = Math.min(1, absDx / Math.max(viewerWidth, 1));
      const intensity = Math.sin(p * Math.PI);
      const isForward = dx < 0;
      const edgeX = isForward ? viewerWidth + dx : dx;

      const transition = withTransition
        ? `transform ${durationMs}ms ${TURN_EASE}, opacity ${durationMs}ms ease-out`
        : 'none';

      shadowEl.style.transition = transition;
      shadowEl.style.transform = `translate3d(${edgeX}px, 0, 0)`;
      shadowEl.style.opacity = String(0.95 * intensity);

      curlEl.style.transition = transition;
      curlEl.style.transform = `translate3d(${edgeX - 22}px, 0, 0)`;
      curlEl.style.opacity = String(0.95 * intensity);

      veilEl.style.transition = transition;
      if (isForward) {
        veilEl.style.transform = `translate3d(${edgeX}px, 0, 0)`;
        veilEl.style.opacity = String(0.14 * (1 - p));
      } else {
        veilEl.style.transform = `translate3d(${edgeX}px, 0, 0)`;
        veilEl.style.opacity = String(0.11 * p);
      }
    },
    [hideOverlays]
  );

  const resetViewStyles = useCallback(
    (view: HTMLElement | null) => {
      if (view) {
        view.style.transition = 'none';
        view.style.transform = '';
        view.style.opacity = '';
        view.style.willChange = '';
      }
      hideOverlays(false);
    },
    [hideOverlays]
  );

  const reportEpubLocation = useCallback(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    const mgr = (
      rendition as unknown as { manager?: { scrolled?: () => void } }
    ).manager;
    if (typeof mgr?.scrolled === 'function') {
      try {
        mgr.scrolled();
      } catch {
        // ignora
      }
    }
    const reporter = (
      rendition as unknown as { reportLocation?: () => Promise<void> }
    ).reportLocation;
    if (typeof reporter === 'function') {
      reporter.call(rendition)?.catch(() => {});
    }
  }, []);

  const crossChapterAnimated = useCallback(
    async (direction: 'next' | 'prev') => {
      const rendition = renditionRef.current;
      const root = viewerRef.current;
      if (!rendition || !root || isAnimatingRef.current) return;

      isAnimatingRef.current = true;
      const offset = direction === 'next' ? -38 : 38;
      const animMode = currentStyleRef.current.pageAnimation;

      if (animMode === 'none' || currentStyleRef.current.readingMode === 'scrolled') {
        try {
          if (direction === 'next') await rendition.next();
          else await rendition.prev();
        } finally {
          isAnimatingRef.current = false;
        }
        return;
      }

      root.style.transition = 'transform 180ms ease-in, opacity 180ms ease-in';
      root.style.transform = `translate3d(${offset}px, 0, 0)`;
      root.style.opacity = '0';

      await new Promise((r) => window.setTimeout(r, 170));

      try {
        if (direction === 'next') await rendition.next();
        else await rendition.prev();
      } catch {
        // ignora
      }

      root.style.transition = 'none';
      root.style.transform = `translate3d(${-offset}px, 0, 0)`;
      root.style.opacity = '0';
      hideOverlays(false);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.style.transition = `transform 260ms ${TURN_EASE}, opacity 240ms ease-out`;
          root.style.transform = 'translate3d(0, 0, 0)';
          root.style.opacity = '1';

          if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
          animTimerRef.current = window.setTimeout(() => {
            root.style.transition = 'none';
            root.style.transform = '';
            root.style.opacity = '';
            isAnimatingRef.current = false;
          }, 270);
        });
      });
    },
    [hideOverlays]
  );

  const commitPageTurn = useCallback(
    (direction: 'next' | 'prev', fromDrag = false) => {
      const rendition = renditionRef.current;
      if (!rendition || isAnimatingRef.current) return;

      const style = currentStyleRef.current;
      if (style.readingMode === 'scrolled') {
        crossChapterAnimated(direction);
        return;
      }

      const { container, view, width, step, scrollLeft, maxScroll, canNext, canPrev } =
        getPageMetrics();
      const canMove = direction === 'next' ? canNext : canPrev;

      if (!container || !view || !canMove) {
        if (view) resetViewStyles(view);
        crossChapterAnimated(direction);
        return;
      }

      if (style.pageAnimation === 'none') {
        resetViewStyles(view);
        if (direction === 'next') rendition.next();
        else rendition.prev();
        return;
      }

      if (style.pageAnimation === 'fade' && !fromDrag) {
        isAnimatingRef.current = true;
        view.style.transition = 'opacity 140ms ease-in';
        view.style.opacity = '0';
        if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
        animTimerRef.current = window.setTimeout(async () => {
          if (direction === 'next') await rendition.next();
          else await rendition.prev();
          view.style.transition = 'opacity 200ms ease-out';
          view.style.opacity = '1';
          animTimerRef.current = window.setTimeout(() => {
            resetViewStyles(view);
            isAnimatingRef.current = false;
          }, 210);
        }, 140);
        return;
      }

      isAnimatingRef.current = true;
      const targetDx = direction === 'next' ? -step : step;
      const duration = fromDrag ? 240 : TURN_DURATION_MS;

      if (!fromDrag) {
        updatePaperOverlay(direction === 'next' ? -8 : 8, width, false);
      }

      requestAnimationFrame(() => {
        view.style.willChange = 'transform';
        view.style.transition = `transform ${duration}ms ${TURN_EASE}`;
        view.style.transform = `translate3d(${targetDx}px, 0, 0)`;

        if (style.pageAnimation === 'page') {
          updatePaperOverlay(targetDx, width, true, duration);
        }

        if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
        animTimerRef.current = window.setTimeout(() => {
          const targetScroll =
            direction === 'next'
              ? Math.min(maxScroll, Math.round(scrollLeft + step))
              : Math.max(0, Math.round(scrollLeft - step));

          const prevScroll = container.scrollLeft;
          container.scrollLeft = targetScroll;
          resetViewStyles(view);

          if (Math.abs(container.scrollLeft - prevScroll) > 2) {
            reportEpubLocation();
          } else {
            if (direction === 'next') rendition.next();
            else rendition.prev();
          }

          isAnimatingRef.current = false;
        }, duration + 12);
      });
    },
    [
      crossChapterAnimated,
      getPageMetrics,
      reportEpubLocation,
      resetViewStyles,
      updatePaperOverlay,
    ]
  );

  const springBack = useCallback(
    (view: HTMLElement | null, width: number) => {
      if (!view) return;
      isAnimatingRef.current = true;
      view.style.transition = `transform 220ms ${TURN_EASE}`;
      view.style.transform = 'translate3d(0px, 0px, 0px)';
      updatePaperOverlay(0, width, true, 200);

      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
      animTimerRef.current = window.setTimeout(() => {
        resetViewStyles(view);
        isAnimatingRef.current = false;
      }, 230);
    },
    [resetViewStyles, updatePaperOverlay]
  );

  const handleZoneTap = useCallback(
    (ratio: number) => {
      if (currentStyleRef.current.readingMode === 'scrolled') {
        setSettingsOpen(false);
        setHudOpen((prev) => !prev);
        return;
      }

      if (ratio < 0.25) {
        commitPageTurn('prev', false);
      } else if (ratio > 0.75) {
        commitPageTurn('next', false);
      } else {
        setSettingsOpen(false);
        setHudOpen((prev) => !prev);
      }
    },
    [commitPageTurn]
  );

  const readingMode = currentStyle.readingMode;

  useEffect(() => {
    let cancelled = false;
    const cleanupDocListeners: (() => void)[] = [];

    async function initReader() {
      setLoading(true);
      setError(null);
      locationsReadyRef.current = false;
      setLocationsReady(false);
      isAnimatingRef.current = false;

      try {
        const buffer = await downloadEpubWithCache(book);
        if (cancelled || !viewerRef.current) return;

        viewerRef.current.innerHTML = '';
        const epubBook = ePub(buffer.slice(0));
        bookRef.current = epubBook;

        const isScrolled = readingMode === 'scrolled';
        const renderOptions = isScrolled
          ? ({
              width: '100%',
              height: '100%',
              flow: 'scrolled-doc',
              manager: 'default',
            } as const)
          : ({
              width: '100%',
              height: '100%',
              flow: 'paginated',
              spread: 'none',
              manager: 'default',
              gap: EPUB_GAP,
            } as const);

        const rendition = epubBook.renderTo(viewerRef.current, renderOptions);
        renditionRef.current = rendition;

        rendition.hooks.content.register((contents: { document: Document }) => {
          const doc = contents?.document;
          if (!doc) return;

          applyStyleToIframeDocument(doc, currentStyleRef.current);

          if (currentStyleRef.current.readingMode === 'paginated') {
            let active = false;
            let lockedHorizontal = false;
            let lockedVertical = false;
            let startX = 0;
            let startY = 0;
            let lastX = 0;
            let lastTime = 0;
            let velocity = 0;
            let currentDx = 0;
            let isMouse = false;

            const startDrag = (screenX: number, screenY: number, mouse: boolean) => {
              if (isAnimatingRef.current) return;
              active = true;
              lockedHorizontal = false;
              lockedVertical = false;
              isMouse = mouse;
              startX = screenX;
              startY = screenY;
              lastX = screenX;
              lastTime = performance.now();
              velocity = 0;
              currentDx = 0;
            };

            const moveDrag = (
              screenX: number,
              screenY: number,
              preventDefault: () => void
            ) => {
              if (!active || isAnimatingRef.current) return;
              const rawDx = screenX - startX;
              const rawDy = screenY - startY;

              if (!lockedHorizontal && !lockedVertical) {
                if (Math.abs(rawDx) < 7 && Math.abs(rawDy) < 7) return;
                if (Math.abs(rawDy) > Math.abs(rawDx) * 1.1) {
                  lockedVertical = true;
                  active = false;
                  return;
                }
                lockedHorizontal = true;
                suppressClickRef.current = true;
              }

              if (!lockedHorizontal) return;
              preventDefault();

              const now = performance.now();
              const dt = Math.max(now - lastTime, 1);
              velocity = (screenX - lastX) / dt;
              lastX = screenX;
              lastTime = now;

              const { view, width, canNext, canPrev } = getPageMetrics();
              if (!view) return;

              const hittingEdge = (rawDx < 0 && !canNext) || (rawDx > 0 && !canPrev);
              currentDx = hittingEdge ? rawDx * 0.34 : rawDx;

              view.style.willChange = 'transform';
              view.style.transition = 'none';
              view.style.transform = `translate3d(${currentDx}px, 0, 0)`;

              if (currentStyleRef.current.pageAnimation === 'page') {
                updatePaperOverlay(currentDx, width, false);
              }
            };

            const endDrag = () => {
              if (!active) return;
              active = false;
              if (!lockedHorizontal) return;

              const { view, width, step, canNext, canPrev } = getPageMetrics();
              const absDx = Math.abs(currentDx);
              const threshold = Math.min(step * 0.2, 85);
              const fastFlick = Math.abs(velocity) > 0.35 && absDx > 22;

              if (currentDx < 0 && (absDx > threshold || fastFlick)) {
                if (canNext) commitPageTurn('next', true);
                else if (absDx > 48 || fastFlick) {
                  resetViewStyles(view);
                  crossChapterAnimated('next');
                } else springBack(view, width);
              } else if (currentDx > 0 && (absDx > threshold || fastFlick)) {
                if (canPrev) commitPageTurn('prev', true);
                else if (absDx > 48 || fastFlick) {
                  resetViewStyles(view);
                  crossChapterAnimated('prev');
                } else springBack(view, width);
              } else {
                springBack(view, width);
              }

              window.setTimeout(() => {
                suppressClickRef.current = false;
              }, 80);
            };

            const onTouchStart = (e: TouchEvent) => {
              if (e.touches.length !== 1) {
                active = false;
                return;
              }
              const sel = doc.defaultView?.getSelection?.()?.toString().trim();
              if (sel) return;
              const t = e.touches[0];
              startDrag(t.screenX, t.screenY, false);
            };

            const onTouchMove = (e: TouchEvent) => {
              if (!active || e.touches.length !== 1) return;
              const t = e.touches[0];
              moveDrag(t.screenX, t.screenY, () => e.preventDefault());
            };

            const onTouchEnd = () => endDrag();

            const onMouseDown = (e: MouseEvent) => {
              if (e.button !== 0) return;
              const target = e.target as HTMLElement | null;
              if (target?.closest('a, button, input')) return;
              startDrag(e.screenX, e.screenY, true);
            };

            const onMouseMove = (e: MouseEvent) => {
              if (!active || !isMouse) return;
              moveDrag(e.screenX, e.screenY, () => e.preventDefault());
            };

            const onMouseUp = () => {
              if (isMouse) endDrag();
            };

            doc.addEventListener('touchstart', onTouchStart, { passive: true });
            doc.addEventListener('touchmove', onTouchMove, { passive: false });
            doc.addEventListener('touchend', onTouchEnd, { passive: true });
            doc.addEventListener('touchcancel', onTouchEnd, { passive: true });

            doc.addEventListener('mousedown', onMouseDown);
            doc.addEventListener('mousemove', onMouseMove);
            doc.addEventListener('mouseup', onMouseUp);
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);

            cleanupDocListeners.push(() => {
              doc.removeEventListener('touchstart', onTouchStart);
              doc.removeEventListener('touchmove', onTouchMove);
              doc.removeEventListener('touchend', onTouchEnd);
              doc.removeEventListener('touchcancel', onTouchEnd);
              doc.removeEventListener('mousedown', onMouseDown);
              doc.removeEventListener('mousemove', onMouseMove);
              doc.removeEventListener('mouseup', onMouseUp);
              window.removeEventListener('mousemove', onMouseMove);
              window.removeEventListener('mouseup', onMouseUp);
            });
          }
        });

        rendition.on('click', (event: MouseEvent) => {
          if (suppressClickRef.current) return;
          const selection = event.view?.getSelection?.()?.toString().trim();
          if (selection) return;

          const container = viewerRef.current;
          if (!container) return;

          const viewerRect = container.getBoundingClientRect();
          const frameEl = event.view?.frameElement as HTMLElement | null;
          const frameRect = frameEl ? frameEl.getBoundingClientRect() : viewerRect;
          const xInsideViewer = frameRect.left + event.clientX - viewerRect.left;
          const ratio = xInsideViewer / Math.max(viewerRect.width, 1);

          handleZoneTap(ratio);
        });

        rendition.on('relocated', (location: { start?: { cfi?: string } }) => {
          const cfi = location?.start?.cfi;
          if (!cfi) return;
          currentCfiRef.current = cfi;

          if (locationsReadyRef.current) {
            const rawPct = epubBook.locations.percentageFromCfi(cfi);
            const pct = Math.max(0, Math.min(100, Math.round(rawPct * 100)));
            progressRef.current = pct;
            setProgress(pct);
            setSliderValue(pct);
            onProgressChangeRef.current(book.id, pct, cfi);
          } else {
            onProgressChangeRef.current(book.id, progressRef.current, cfi);
          }
        });

        await rendition.display(currentCfiRef.current ?? undefined);
        if (cancelled) return;
        setLoading(false);

        if (typeof document !== 'undefined' && document.fonts?.ready) {
          document.fonts.ready.then(() => {
            if (!cancelled && viewerRef.current) {
              rendition.resize(
                viewerRef.current.clientWidth,
                viewerRef.current.clientHeight
              );
            }
          });
        }

        const cached = await getBookLocations(book.id);
        if (cancelled) return;

        if (cached) {
          epubBook.locations.load(cached);
          locationsReadyRef.current = true;
          setLocationsReady(true);
        } else {
          await epubBook.ready;
          if (cancelled) return;
          await epubBook.locations.generate(1024);
          if (cancelled) return;
          await saveBookLocations(book.id, epubBook.locations.save());
          locationsReadyRef.current = true;
          setLocationsReady(true);
        }

        const currentLoc = rendition.currentLocation() as unknown as {
          start?: { cfi?: string };
        };
        const currentCfi = currentLoc?.start?.cfi;
        if (currentCfi) {
          currentCfiRef.current = currentCfi;
          const pct = Math.max(
            0,
            Math.min(100, Math.round(epubBook.locations.percentageFromCfi(currentCfi) * 100))
          );
          progressRef.current = pct;
          setProgress(pct);
          setSliderValue(pct);
          onProgressChangeRef.current(book.id, pct, currentCfi);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof Error && err.message === 'OFFLINE_NOT_DOWNLOADED') {
            setError(
              'Você está offline e este livro ainda não foi baixado. Conecte-se à internet e toque em "Baixar para offline" no menu do livro.'
            );
          } else {
            setError('Não foi possível abrir este livro. Verifique sua conexão.');
          }
          setLoading(false);
        }
      }
    }

    initReader();

    return () => {
      cancelled = true;
      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
      cleanupDocListeners.forEach((fn) => fn());
      try {
        renditionRef.current?.destroy();
        bookRef.current?.destroy();
      } catch {
        // ignora
      }
      renditionRef.current = null;
      bookRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, readingMode]);

  useEffect(() => {
    const el = viewerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId: number | null = null;

    const observer = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (el.clientWidth > 0 && el.clientHeight > 0) {
          try {
            renditionRef.current?.resize(el.clientWidth, el.clientHeight);
          } catch {
            // ignora
          }
        }
      });
    });

    observer.observe(el);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') commitPageTurn('next', false);
      if (e.key === 'ArrowLeft') commitPageTurn('prev', false);
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (hudOpen) setHudOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [hudOpen, settingsOpen, onClose, commitPageTurn]);

  // Botão Voltar do Android dentro do leitor
  useEffect(() => {
    const handleBack = (e: Event) => {
      e.preventDefault();
      if (settingsOpen) setSettingsOpen(false);
      else if (hudOpen) setHudOpen(false);
      else onClose();
    };
    window.addEventListener('estante:back', handleBack);
    return () => window.removeEventListener('estante:back', handleBack);
  }, [settingsOpen, hudOpen, onClose]);

  const handleSliderCommit = (value: number) => {
    const epubBook = bookRef.current;
    const rendition = renditionRef.current;
    if (!epubBook || !rendition || !locationsReadyRef.current) return;
    const cfi = epubBook.locations.cfiFromPercentage(value / 100);
    if (cfi) rendition.display(cfi);
  };

  const handleOuterClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || suppressClickRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(rect.width, 1);
    handleZoneTap(ratio);
  };

  const handleStylePatch = (patch: Partial<ReadingStyle>) => {
    setCurrentStyle((prev) => ({ ...prev, ...patch }));
  };

  const handleSaveAsProfile = async () => {
    setSavingProfile(true);
    try {
      const created = await onSaveNewProfile(`Perfil ${profiles.length + 1}`, currentStyle);
      if (created) onSelectBookProfile(book.id, created.id);
    } finally {
      setSavingProfile(false);
    }
  };

  const isScrolled = currentStyle.readingMode === 'scrolled';
  const sidePadding = isScrolled
    ? currentStyle.marginX
    : Math.max(4, currentStyle.marginX - EPUB_GAP / 2);

  return (
    <div
      style={{ backgroundColor: currentStyle.bgColor }}
      className="animate-reader-enter fixed inset-0 z-50 flex flex-col overflow-hidden transition-colors duration-200"
    >
      {/* Área central de leitura com margens simétricas */}
      <div
        onClick={handleOuterClick}
        style={{
          paddingLeft: `${sidePadding}px`,
          paddingRight: `${sidePadding}px`,
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 28px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 28px)',
        }}
        className="relative mx-auto h-full w-full max-w-3xl box-border"
      >
        <div className="relative h-full w-full overflow-hidden">
          <div ref={viewerRef} className="h-full w-full" />

          {/* Camadas GPU para animação realista de folha virando */}
          {!isScrolled && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                ref={veilRef}
                style={{
                  backgroundColor: '#1B2127',
                  opacity: 0,
                  willChange: 'transform, opacity',
                }}
                className="absolute inset-y-0 left-0 w-full"
              />
              <div
                ref={shadowRef}
                style={{
                  width: '48px',
                  background:
                    'linear-gradient(to right, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.10) 45%, rgba(0,0,0,0) 100%)',
                  opacity: 0,
                  willChange: 'transform, opacity',
                }}
                className="absolute inset-y-0 left-0"
              />
              <div
                ref={curlRef}
                style={{
                  width: '22px',
                  background:
                    'linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(255,255,255,0.22) 55%, rgba(0,0,0,0.16) 100%)',
                  opacity: 0,
                  willChange: 'transform, opacity',
                }}
                className="absolute inset-y-0 left-0"
              />
            </div>
          )}
        </div>

        {loading && (
          <div
            style={{ backgroundColor: currentStyle.bgColor, color: currentStyle.textColor }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3"
          >
            <Loader2 className="h-6 w-6 animate-spin opacity-70" />
            <p className="text-sm opacity-75">Abrindo livro...</p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-brand-bg p-6 text-center">
            <p className="max-w-sm text-sm font-semibold text-brand-red-deep">{error}</p>
            <button
              onClick={onClose}
              className="btn-press rounded-full bg-brand-navy px-6 py-2.5 text-sm font-semibold text-brand-white"
            >
              Voltar
            </button>
          </div>
        )}
      </div>

      {/* Painel minimalista superior: botões em pílula */}
      <div
        className={`safe-top-hud pointer-events-none fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-5 pb-4 transition-all duration-200 ${
          hudOpen && !settingsOpen
            ? 'translate-y-0 opacity-100'
            : '-translate-y-4 opacity-0'
        }`}
      >
        <button
          onClick={onClose}
          className="btn-press pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-brand-pale/80 bg-brand-white/95 px-4 py-2.5 text-sm font-semibold text-brand-ink shadow-pill backdrop-blur-md"
        >
          <ChevronLeft className="h-4 w-4" />
          Voltar
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          className="btn-press pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-brand-pale/80 bg-brand-white/95 px-4 py-2.5 text-sm font-semibold text-brand-ink shadow-pill backdrop-blur-md"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Estilo
        </button>
      </div>

      {/* Painel minimalista inferior: progresso + troca de página/capítulo */}
      <div
        className={`safe-bottom-hud fixed bottom-0 left-0 right-0 z-20 px-5 transition-all duration-200 ${
          hudOpen && !settingsOpen
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-6 opacity-0'
        }`}
      >
        <div className="mx-auto max-w-xl rounded-3xl border border-brand-pale/80 bg-brand-white/95 px-5 py-4 shadow-pill backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="truncate text-xs font-medium text-brand-slate">{book.title}</p>
            <span className="shrink-0 text-xs font-semibold text-brand-ink">
              {sliderValue}%
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => commitPageTurn('prev', false)}
              aria-label={isScrolled ? 'Capítulo anterior' : 'Página anterior'}
              title={isScrolled ? 'Capítulo anterior' : 'Página anterior'}
              className="btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-cream text-brand-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <input
              type="range"
              min={0}
              max={100}
              value={sliderValue}
              disabled={!locationsReady}
              onChange={(e) => setSliderValue(Number(e.target.value))}
              onMouseUp={(e) =>
                handleSliderCommit(Number((e.target as HTMLInputElement).value))
              }
              onTouchEnd={(e) =>
                handleSliderCommit(Number((e.target as HTMLInputElement).value))
              }
              className="reader-slider w-full disabled:opacity-50"
            />

            <button
              onClick={() => commitPageTurn('next', false)}
              aria-label={isScrolled ? 'Próximo capítulo' : 'Próxima página'}
              title={isScrolled ? 'Próximo capítulo' : 'Próxima página'}
              className="btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-cream text-brand-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {!locationsReady && (
            <p className="mt-1.5 text-center text-[11px] text-brand-muted">
              Calculando progresso ({progress}%)...
            </p>
          )}
        </div>
      </div>

      {/* Sheet rápido de configurações de estilo dentro do leitor */}
      {settingsOpen && (
        <div
          className="animate-backdrop-in fixed inset-0 z-30 flex items-end justify-center bg-brand-ink/30 backdrop-blur-[1px] sm:items-start sm:justify-end sm:p-5 sm:pt-20"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="animate-sheet-up safe-bottom-sheet max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-brand-bg px-6 pt-6 shadow-soft sm:rounded-3xl sm:pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-brand-ink">Estilo de leitura</h2>
              <button
                onClick={() => setSettingsOpen(false)}
                className="btn-press flex h-8 w-8 items-center justify-center rounded-full bg-brand-cream text-brand-slate"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-5">
              <span className="mb-2 block text-xs font-medium text-brand-slate">
                Perfis rápidos
              </span>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {profiles.map((profile) => {
                  const active = profile.id === activeProfile.id;
                  return (
                    <button
                      key={profile.id}
                      onClick={() => onSelectBookProfile(book.id, profile.id)}
                      className={`btn-press flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                        active
                          ? 'border-brand-navy bg-brand-navy text-brand-white'
                          : 'border-brand-pale bg-brand-white text-brand-ink'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: profile.bgColor }}
                        className="h-3.5 w-3.5 rounded-full border border-brand-pale"
                      />
                      {profile.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <ReadingStyleControls
              compact
              style={currentStyle}
              onChange={handleStylePatch}
            />

            <button
              onClick={handleSaveAsProfile}
              disabled={savingProfile}
              className="btn-press mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-brand-mint py-3.5 text-sm font-semibold text-brand-ink hover:opacity-90 disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Salvar ajuste como novo perfil
            </button>
          </div>
        </div>
      )}
    </div>
  );
}