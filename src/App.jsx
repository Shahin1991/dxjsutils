import React, { lazy, startTransition, Suspense, useEffect, useRef, useState } from 'react';
import { LeftNav } from './components/LeftNav';
import { Welcome } from './components/Welcome';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AVAILABLE_UTILITIES } from './config/utilities';
import { HelpCenter, HelpDrawer } from './components/HelpPanel';
import { InstructionBanner } from './components/InstructionBanner';
import { CommandPalette } from './components/CommandPalette';
import { SaveNotice } from './components/SaveNotice';
import { BackupReminder } from './components/BackupReminder';
import { askToPersist, readJSON, writeJSON } from './utils/storage';
import { collectBackup } from './utilities/backupRestore/utils/backup';
import { ToolIdContext, clearToolState } from './utils/toolState';

// Static import paths are required so webpack can split each utility into its own chunk.
const UTILITY_COMPONENTS = {
  "calculator": lazy(() => import('./utilities/calculator/Calculator').then((m) => ({ default: m.Calculator }))),
  "calendar": lazy(() => import('./utilities/calendar/Calendar').then((m) => ({ default: m.Calendar }))),
  "useful-links": lazy(() => import('./utilities/usefulLinks/UsefulLinks').then((m) => ({ default: m.UsefulLinks }))),
  "date-diff-calculator": lazy(() => import('./utilities/dateDiffCalculator/DateDiffCalculator').then((m) => ({ default: m.DateDiffCalculator }))),
  "timezone-converter": lazy(() => import('./utilities/timezoneConverter/TimezoneConverter').then((m) => ({ default: m.TimezoneConverter }))),
  "markdown-editor": lazy(() => import('./utilities/markdownEditor/MarkdownEditor').then((m) => ({ default: m.MarkdownEditor }))),
  "currency-converter": lazy(() => import('./utilities/currencyConverter/CurrencyConverter').then((m) => ({ default: m.CurrencyConverter }))),
  "world-clock": lazy(() => import('./utilities/worldClock/WorldClock').then((m) => ({ default: m.WorldClock }))),
  "regex-tester": lazy(() => import('./utilities/regexTester/RegexTester').then((m) => ({ default: m.RegexTester }))),
  "string-tools": lazy(() => import('./utilities/stringTools/StringTools').then((m) => ({ default: m.StringTools }))),
  "uuid-generator": lazy(() => import('./utilities/uuidGenerator/UuidGenerator').then((m) => ({ default: m.UuidGenerator }))),
  "json-viewer": lazy(() => import('./utilities/jsonViewer/JsonViewer').then((m) => ({ default: m.JsonViewer }))),
  "cron-parser": lazy(() => import('./utilities/cronParser/CronParser').then((m) => ({ default: m.CronParser }))),
  "yaml-comparator": lazy(() => import('./utilities/yamlComparator/YamlComparator').then((m) => ({ default: m.YamlComparator }))),
  "yaml-sorter": lazy(() => import('./utilities/yamlSorter/YamlSorter').then((m) => ({ default: m.YamlSorter }))),
  "code-formatter": lazy(() => import('./utilities/codeFormatter/CodeFormatter').then((m) => ({ default: m.CodeFormatter }))),
  "curl-decoder": lazy(() => import('./utilities/curlDecoder/CurlDecoder').then((m) => ({ default: m.CurlDecoder }))),
  "curl-builder": lazy(() => import('./utilities/curlBuilder/CurlBuilder').then((m) => ({ default: m.CurlBuilder }))),
  "csv-viewer": lazy(() => import('./utilities/csvViewer/CsvViewer').then((m) => ({ default: m.CsvViewer }))),
  "unix-timestamp": lazy(() => import('./utilities/unixTimestamp/UnixTimestamp').then((m) => ({ default: m.UnixTimestamp }))),
  "cidr-calculator": lazy(() => import('./utilities/cidrCalculator/CidrCalculator').then((m) => ({ default: m.CidrCalculator }))),
  "color-converter": lazy(() => import('./utilities/colorConverter/ColorConverter').then((m) => ({ default: m.ColorConverter }))),
  "number-system-converter": lazy(() => import('./utilities/numberSystemConverter/NumberSystemConverter').then((m) => ({ default: m.NumberSystemConverter }))),
  "dns-lookup": lazy(() => import('./utilities/dnsLookup/DnsLookup').then((m) => ({ default: m.DnsLookup }))),
  "cert-inspector": lazy(() => import('./utilities/certInspector/CertInspector').then((m) => ({ default: m.CertInspector }))),
  "http-tester": lazy(() => import('./utilities/httpTester/HttpTester').then((m) => ({ default: m.HttpTester }))),
  "http-mock-server": lazy(() => import('./utilities/httpMockServer/HttpMockServer').then((m) => ({ default: m.HttpMockServer }))),
  "fake-data-generator": lazy(() => import('./utilities/fakeDataGenerator/FakeDataGenerator').then((m) => ({ default: m.FakeDataGenerator }))),
  "base64": lazy(() => import('./utilities/base64/Base64Tool').then((m) => ({ default: m.Base64Tool }))),
  "hash-generator": lazy(() => import('./utilities/hashGenerator/HashGenerator').then((m) => ({ default: m.HashGenerator }))),
  "jwt-decoder": lazy(() => import('./utilities/jwtDecoder/JwtDecoder').then((m) => ({ default: m.JwtDecoder }))),
  "card-validator": lazy(() => import('./utilities/cardValidator/CardValidator').then((m) => ({ default: m.CardValidator }))),
  "cheatsheet": lazy(() => import('./utilities/cheatsheet/Cheatsheet').then((m) => ({ default: m.Cheatsheet }))),
  "image-tools": lazy(() => import('./utilities/imageTools/ImageTools').then((m) => ({ default: m.ImageTools }))),
  "qr-code-generator": lazy(() => import('./utilities/qrCodeGenerator/QrCodeGenerator').then((m) => ({ default: m.QrCodeGenerator }))),
  "text-diff": lazy(() => import('./utilities/textDiff/TextDiff').then((m) => ({ default: m.TextDiff }))),
  "url-tools": lazy(() => import('./utilities/urlTools/UrlTools').then((m) => ({ default: m.UrlTools }))),
  "json-converter": lazy(() => import('./utilities/jsonConverter/JsonConverter').then((m) => ({ default: m.JsonConverter }))),
  "password-generator": lazy(() => import('./utilities/passwordGenerator/PasswordGenerator').then((m) => ({ default: m.PasswordGenerator }))),
  "expense-manager": lazy(() => import('./utilities/expenseManager/ExpenseManager').then((m) => ({ default: m.ExpenseManager }))),
  "due-dates": lazy(() => import('./utilities/dueDates/DueDates').then((m) => ({ default: m.DueDates }))),
  "finance-calculator": lazy(() => import('./utilities/financeCalculator/FinanceCalculator').then((m) => ({ default: m.FinanceCalculator }))),
  "text-stats": lazy(() => import('./utilities/textStats/TextStats').then((m) => ({ default: m.TextStats }))),
  "unit-converter": lazy(() => import('./utilities/unitConverter/UnitConverter').then((m) => ({ default: m.UnitConverter }))),
  "percentage-calculator": lazy(() => import('./utilities/percentageCalculator/PercentageCalculator').then((m) => ({ default: m.PercentageCalculator }))),
  "stopwatch": lazy(() => import('./utilities/stopwatch/Stopwatch').then((m) => ({ default: m.Stopwatch }))),
  "working-days": lazy(() => import('./utilities/workingDays/WorkingDays').then((m) => ({ default: m.WorkingDays }))),
  "line-tools": lazy(() => import('./utilities/lineTools/LineTools').then((m) => ({ default: m.LineTools }))),
  "json-to-typescript": lazy(() => import('./utilities/jsonToTypescript/JsonToTypescript').then((m) => ({ default: m.JsonToTypescript }))),
  "chmod-calculator": lazy(() => import('./utilities/chmodCalculator/ChmodCalculator').then((m) => ({ default: m.ChmodCalculator }))),
  "text-encoders": lazy(() => import('./utilities/textEncoders/TextEncoders').then((m) => ({ default: m.TextEncoders }))),
  "hmac-generator": lazy(() => import('./utilities/hmacGenerator/HmacGenerator').then((m) => ({ default: m.HmacGenerator }))),
  "text-encryption": lazy(() => import('./utilities/textEncryption/TextEncryption').then((m) => ({ default: m.TextEncryption }))),
  "http-status-codes": lazy(() => import('./utilities/httpStatusCodes/HttpStatusCodes').then((m) => ({ default: m.HttpStatusCodes }))),
  "pdf-tools": lazy(() => import('./utilities/pdfTools/PdfTools').then((m) => ({ default: m.PdfTools }))),
  "spreadsheet-viewer": lazy(() => import('./utilities/spreadsheetViewer/SpreadsheetViewer').then((m) => ({ default: m.SpreadsheetViewer }))),
  "meeting-planner": lazy(() => import('./utilities/meetingPlanner/MeetingPlanner').then((m) => ({ default: m.MeetingPlanner }))),
  "chart-maker": lazy(() => import('./utilities/chartMaker/ChartMaker').then((m) => ({ default: m.ChartMaker }))),
  "mind-map": lazy(() => import('./utilities/mindMap/MindMap').then((m) => ({ default: m.MindMap }))),
  "diagram-editor": lazy(() => import('./utilities/diagramEditor/DiagramEditor').then((m) => ({ default: m.DiagramEditor }))),
  "json-diff": lazy(() => import('./utilities/jsonDiff/JsonDiff').then((m) => ({ default: m.JsonDiff }))),
  "jsonpath-tester": lazy(() => import('./utilities/jsonPathTester/JsonPathTester').then((m) => ({ default: m.JsonPathTester }))),
  "code-playground": lazy(() => import('./utilities/codePlayground/CodePlayground').then((m) => ({ default: m.CodePlayground }))),
  "jwt-encoder": lazy(() => import('./utilities/jwtEncoder/JwtEncoder').then((m) => ({ default: m.JwtEncoder }))),
  "backup-restore": lazy(() => import('./utilities/backupRestore/BackupRestore').then((m) => ({ default: m.BackupRestore }))),
  "file-encryption": lazy(() => import('./utilities/fileEncryption/FileEncryption').then((m) => ({ default: m.FileEncryption }))),
  "file-checksum": lazy(() => import('./utilities/fileChecksum/FileChecksum').then((m) => ({ default: m.FileChecksum }))),
  "totp-generator": lazy(() => import('./utilities/totpGenerator/TotpGenerator').then((m) => ({ default: m.TotpGenerator }))),
  "bcrypt-tool": lazy(() => import('./utilities/bcryptTool/BcryptTool').then((m) => ({ default: m.BcryptTool }))),
  "metar-decoder": lazy(() => import('./utilities/metarDecoder/MetarDecoder').then((m) => ({ default: m.MetarDecoder }))),
  "scam-check": lazy(() => import('./utilities/scamCheck/ScamCheck').then((m) => ({ default: m.ScamCheck }))),
  "function-grapher": lazy(() => import('./utilities/functionGrapher/FunctionGrapher').then((m) => ({ default: m.FunctionGrapher }))),
  "flashcards": lazy(() => import('./utilities/flashcards/Flashcards').then((m) => ({ default: m.Flashcards }))),
  "unit-price": lazy(() => import('./utilities/unitPrice/UnitPrice').then((m) => ({ default: m.UnitPrice }))),
  "uae-gratuity": lazy(() => import('./utilities/uaeGratuity/UaeGratuity').then((m) => ({ default: m.UaeGratuity }))),
  "hijri-prayer-times": lazy(() => import('./utilities/hijriPrayer/HijriPrayer').then((m) => ({ default: m.HijriPrayer }))),
  "document-reader": lazy(() => import('./utilities/documentReader/DocumentReader').then((m) => ({ default: m.DocumentReader }))),
  "barcode-reader": lazy(() => import('./utilities/barcodeReader/BarcodeReader').then((m) => ({ default: m.BarcodeReader }))),
  "boarding-pass": lazy(() => import('./utilities/boardingPass/BoardingPass').then((m) => ({ default: m.BoardingPass }))),
  "pdf-sign": lazy(() => import('./utilities/pdfSign/PdfSign').then((m) => ({ default: m.PdfSign }))),
  "pdf-redact": lazy(() => import('./utilities/pdfRedact/PdfRedact').then((m) => ({ default: m.PdfRedact }))),
  "scan-cleanup": lazy(() => import('./utilities/scanCleanup/ScanCleanup').then((m) => ({ default: m.ScanCleanup }))),
  "image-metadata": lazy(() => import('./utilities/imageMetadata/ImageMetadata').then((m) => ({ default: m.ImageMetadata }))),
};

function readTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch (e) {
    return 'dark';
  }
}

const isDesktopWidth = () => window.innerWidth > 768;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// Location hash <-> view: "#/help", "#/<utility-id>", anything else is Home.
function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h === 'help') return { view: 'help', id: null };
  if (AVAILABLE_UTILITIES.some((u) => u.id === h) && UTILITY_COMPONENTS[h]) return { view: 'utility', id: h };
  return { view: 'home', id: null };
}

function initialRoute() {
  const fromHash = parseHash();
  if (fromHash.view !== 'home' || window.location.hash) return fromHash;
  const last = readJSON('lastUtility', null);
  return last && UTILITY_COMPONENTS[last] && AVAILABLE_UTILITIES.some((u) => u.id === last) ? { view: 'utility', id: last } : fromHash;
}

function App() {
  const [theme, setTheme] = useState(readTheme);
  const [route, setRoute] = useState(initialRoute);
  const [navOpen, setNavOpen] = useState(isDesktopWidth);
  const [utilityKey, setUtilityKey] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [favorites, setFavorites] = useState(() => readJSON('favorites', []));
  const [recents, setRecents] = useState(() => readJSON('recents', []));
  const currentUtilityId = route.view === 'utility' ? route.id : null;

  // Records live only in this browser, so ask it not to clear them (once there is something to lose).
  useEffect(() => {
    try {
      if (Object.keys(collectBackup(localStorage).data).length) askToPersist();
    } catch (e) {
      // storage blocked: nothing saved
    }
  }, []);

  useEffect(() => writeJSON('favorites', favorites), [favorites]);
  useEffect(() => writeJSON('recents', recents), [recents]);

  // Keep URL hash and remembered tool in sync with the current view.
  useEffect(() => {
    const target = route.view === 'utility' ? `#/${route.id}` : route.view === 'help' ? '#/help' : '';
    if (window.location.hash !== target && (target || window.location.hash)) {
      window.history.pushState(null, '', target || window.location.pathname + window.location.search);
    }
    if (route.view === 'utility') {
      writeJSON('lastUtility', route.id);
      setRecents((r) => [route.id, ...r.filter((x) => x !== route.id)].slice(0, 8));
    }
  }, [route]);

  // Browser back/forward.
  useEffect(() => {
    const onPop = () => {
      setRoute(parseHash());
      setUtilityKey((k) => k + 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Global shortcuts: Ctrl/Cmd+K palette, ? or F1 help for the current tool.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (e.key === 'F1' || (e.key === '?' && !typing && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault();
        if (window.location.hash.replace(/^#\/?/, '') && window.location.hash !== '#/help') setHelpOpen(true);
        else setRoute({ view: 'help', id: null });
        return;
      }
      if (e.key === 'Escape' && !isDesktopWidth()) setNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleFavorite = (id) =>
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(theme);
  }, [theme]);

  // Follow the OS light/dark setting live, until the user makes an explicit choice.
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!mq) return undefined;
    const onChange = (e) => {
      let saved = null;
      try {
        saved = localStorage.getItem('theme');
      } catch (err) {
        // ignore storage errors
      }
      if (!saved) setTheme(e.matches ? 'light' : 'dark');
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const changeTheme = (next) => {
    setTheme(next);
    try {
      localStorage.setItem('theme', next); // only persisted on an explicit choice
    } catch (e) {
      // ignore storage errors
    }
  };

  const navigate = (next) => {
    // In a transition, the current tool stays on screen until the next lazy chunk is
    // ready, so switching tools doesn't flash the loading spinner.
    startTransition(() => {
      setRoute(next);
      setUtilityKey((k) => k + 1); // force a full remount so no state leaks between utilities
    });
    setHelpOpen(false);
    setPaletteOpen(false);
    if (!isDesktopWidth()) setNavOpen(false);
  };

  const selectUtility = (id) => navigate(id ? { view: 'utility', id } : { view: 'home', id: null });
  const goHome = () => selectUtility(null);
  const goHelp = () => navigate({ view: 'help', id: null });
  const resetTool = () => {
    clearToolState(currentUtilityId);
    setUtilityKey((k) => k + 1);
  };

  const current = AVAILABLE_UTILITIES.find((u) => u.id === currentUtilityId);
  const ActiveUtility = currentUtilityId ? UTILITY_COMPONENTS[currentUtilityId] : null;

  // Each view gets its own window title, and focus moves to the content when the
  // view changes so keyboard and screen-reader users land where the new tool is.
  const mainRef = useRef(null);
  const firstView = useRef(true);
  const viewTitle = route.view === 'help' ? 'Help' : current ? current.name : 'Home';
  useEffect(() => {
    document.title = `${viewTitle} - dxjsutils`;
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    if (mainRef.current) mainRef.current.focus({ preventScroll: true });
  }, [viewTitle]);

  const isFav = current ? favorites.includes(current.id) : false;
  const toolHead = current && (
    <div className="tool-head">
      <h1>
        <span aria-hidden="true">{current.icon}</span> {current.name}
      </h1>
      <button
        type="button"
        className={`tool-fav ${isFav ? 'on' : ''}`}
        onClick={() => toggleFavorite(current.id)}
        aria-pressed={isFav}
        title={isFav ? 'Remove from favorites' : 'Add to favorites'}
      >
        {isFav ? '★ Favorited' : '☆ Favorite'}
      </button>
    </div>
  );

  let content;
  if (route.view === 'help') {
    content = <HelpCenter onSelect={selectUtility} />;
  } else if (ActiveUtility && current) {
    content = (
      <div className="tool-view">
        {toolHead}
        <InstructionBanner key={`banner-${currentUtilityId}-${utilityKey}`} utilityId={currentUtilityId} />
        <ErrorBoundary key={`tool-${currentUtilityId}-${utilityKey}`} onReset={resetTool}>
          <Suspense
            fallback={
              <div className="loading">
                <div className="spinner" />
                <span>Loading…</span>
              </div>
            }
          >
            <ToolIdContext.Provider value={currentUtilityId}>
              <ActiveUtility key={utilityKey} />
            </ToolIdContext.Provider>
          </Suspense>
        </ErrorBoundary>
      </div>
    );
  } else {
    content = (
      <>
        <BackupReminder onBackUp={() => selectUtility('backup-restore')} />
        <Welcome onSelect={selectUtility} favorites={favorites} />
      </>
    );
  }

  return (
    <div className={`app-shell ${theme}`}>
      <a className="skip-link" href="#app-main" onClick={(e) => { e.preventDefault(); if (mainRef.current) mainRef.current.focus(); }}>
        Skip to content
      </a>
      <header className="app-header">
        <button type="button" className="nav-toggle" onClick={() => setNavOpen((o) => !o)} aria-label="Toggle navigation">
          ☰
        </button>
        <button type="button" className="brand" onClick={goHome}>
          <img src={`${process.env.PUBLIC_URL}/logo.svg`} alt="" className="brand-logo" />
          <span className="brand-name">dxjsutils</span>
        </button>
        <div className="header-actions">
          <button type="button" className="header-btn" onClick={() => setPaletteOpen(true)} title="Search tools (Ctrl/Cmd+K)">
            🔍 <span className="header-btn-text">Search</span> <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          {current && (
            <button type="button" className="header-btn" onClick={resetTool} title="Clear inputs and start this tool fresh">
              ↺ <span className="header-btn-text">Reset</span>
            </button>
          )}
          {current && (
            <button type="button" className="header-btn" onClick={() => setHelpOpen(true)} title="Help for this tool (?)" aria-label="Help for this tool">
              ?
            </button>
          )}
          <label className="theme-switch" title="Toggle theme">
            <input
              type="checkbox"
              aria-label="Light theme"
              checked={theme === 'light'}
              onChange={(e) => changeTheme(e.target.checked ? 'light' : 'dark')}
            />
            <span className="theme-slider">
              <span className="theme-icon sun">☀️</span>
              <span className="theme-icon moon">🌙</span>
            </span>
          </label>
        </div>
      </header>
      <div className="app-body">
        <LeftNav
          view={route.view}
          currentUtilityId={currentUtilityId}
          onSelect={selectUtility}
          onHome={goHome}
          onHelp={goHelp}
          open={navOpen}
          onClose={() => setNavOpen(false)}
          favorites={favorites}
          recents={recents}
          onToggleFavorite={toggleFavorite}
        />
        <main className="app-main" id="app-main" tabIndex={-1} ref={mainRef}>{content}</main>
      </div>
      {helpOpen && (current ? (
        <HelpDrawer utility={current} onClose={() => setHelpOpen(false)} onOpenCenter={goHelp} />
      ) : null)}
      {paletteOpen && <CommandPalette onSelect={selectUtility} onClose={() => setPaletteOpen(false)} favorites={favorites} recents={recents} />}
      <SaveNotice />
    </div>
  );
}

export default App;
