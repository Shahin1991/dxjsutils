import React, { lazy, startTransition, Suspense, useEffect, useRef, useState } from 'react';
import { LeftNav } from './components/LeftNav';
import { Welcome } from './components/Welcome';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AVAILABLE_UTILITIES } from './config/utilities';
import { HelpCenter, HelpDrawer } from './components/HelpPanel';
import { InstructionBanner } from './components/InstructionBanner';
import { CommandPalette } from './components/CommandPalette';
import { OpenWith } from './components/OpenWith';
import { SaveNotice } from './components/SaveNotice';
import { BackupReminder } from './components/BackupReminder';
import { askToPersist, readJSON, writeJSON } from './utils/storage';
import { collectBackup } from './utilities/backupRestore/utils/backup';
import { handoffOrigin, offer } from './utils/handoff';
import { detectFiles, detectText, isTextFile } from './utils/detect';
import { dropOnZone, offerFiles } from './utils/pendingFiles';
import { parseLocation, pathRouting, urlFor } from './utils/route';
import { registerLoader } from './utils/preload';
import { ToolIdContext, clearToolState, seedToolState } from './utils/toolState';

const HowItWorksPage = lazy(() => import('./components/HowItWorks').then((m) => ({ default: m.HowItWorksPage })));
const ToolHow = lazy(() => import('./components/HowItWorks').then((m) => ({ default: m.ToolHow })));

const lz = (id, loader) => lazy(registerLoader(id, loader));

// Static import paths are required so webpack can split each utility into its own chunk.
const UTILITY_COMPONENTS = {
  "calculator": lz("calculator", () => import('./utilities/calculator/Calculator').then((m) => ({ default: m.Calculator }))),
  "calendar": lz("calendar", () => import('./utilities/calendar/Calendar').then((m) => ({ default: m.Calendar }))),
  "useful-links": lz("useful-links", () => import('./utilities/usefulLinks/UsefulLinks').then((m) => ({ default: m.UsefulLinks }))),
  "date-diff-calculator": lz("date-diff-calculator", () => import('./utilities/dateDiffCalculator/DateDiffCalculator').then((m) => ({ default: m.DateDiffCalculator }))),
  "timezone-converter": lz("timezone-converter", () => import('./utilities/timezoneConverter/TimezoneConverter').then((m) => ({ default: m.TimezoneConverter }))),
  "markdown-editor": lz("markdown-editor", () => import('./utilities/markdownEditor/MarkdownEditor').then((m) => ({ default: m.MarkdownEditor }))),
  "currency-converter": lz("currency-converter", () => import('./utilities/currencyConverter/CurrencyConverter').then((m) => ({ default: m.CurrencyConverter }))),
  "world-clock": lz("world-clock", () => import('./utilities/worldClock/WorldClock').then((m) => ({ default: m.WorldClock }))),
  "regex-tester": lz("regex-tester", () => import('./utilities/regexTester/RegexTester').then((m) => ({ default: m.RegexTester }))),
  "string-tools": lz("string-tools", () => import('./utilities/stringTools/StringTools').then((m) => ({ default: m.StringTools }))),
  "uuid-generator": lz("uuid-generator", () => import('./utilities/uuidGenerator/UuidGenerator').then((m) => ({ default: m.UuidGenerator }))),
  "json-viewer": lz("json-viewer", () => import('./utilities/jsonViewer/JsonViewer').then((m) => ({ default: m.JsonViewer }))),
  "cron-parser": lz("cron-parser", () => import('./utilities/cronParser/CronParser').then((m) => ({ default: m.CronParser }))),
  "yaml-comparator": lz("yaml-comparator", () => import('./utilities/yamlComparator/YamlComparator').then((m) => ({ default: m.YamlComparator }))),
  "yaml-sorter": lz("yaml-sorter", () => import('./utilities/yamlSorter/YamlSorter').then((m) => ({ default: m.YamlSorter }))),
  "code-formatter": lz("code-formatter", () => import('./utilities/codeFormatter/CodeFormatter').then((m) => ({ default: m.CodeFormatter }))),
  "curl-decoder": lz("curl-decoder", () => import('./utilities/curlDecoder/CurlDecoder').then((m) => ({ default: m.CurlDecoder }))),
  "curl-builder": lz("curl-builder", () => import('./utilities/curlBuilder/CurlBuilder').then((m) => ({ default: m.CurlBuilder }))),
  "csv-viewer": lz("csv-viewer", () => import('./utilities/csvViewer/CsvViewer').then((m) => ({ default: m.CsvViewer }))),
  "unix-timestamp": lz("unix-timestamp", () => import('./utilities/unixTimestamp/UnixTimestamp').then((m) => ({ default: m.UnixTimestamp }))),
  "cidr-calculator": lz("cidr-calculator", () => import('./utilities/cidrCalculator/CidrCalculator').then((m) => ({ default: m.CidrCalculator }))),
  "color-converter": lz("color-converter", () => import('./utilities/colorConverter/ColorConverter').then((m) => ({ default: m.ColorConverter }))),
  "number-system-converter": lz("number-system-converter", () => import('./utilities/numberSystemConverter/NumberSystemConverter').then((m) => ({ default: m.NumberSystemConverter }))),
  "dns-lookup": lz("dns-lookup", () => import('./utilities/dnsLookup/DnsLookup').then((m) => ({ default: m.DnsLookup }))),
  "cert-inspector": lz("cert-inspector", () => import('./utilities/certInspector/CertInspector').then((m) => ({ default: m.CertInspector }))),
  "http-tester": lz("http-tester", () => import('./utilities/httpTester/HttpTester').then((m) => ({ default: m.HttpTester }))),
  "http-mock-server": lz("http-mock-server", () => import('./utilities/httpMockServer/HttpMockServer').then((m) => ({ default: m.HttpMockServer }))),
  "fake-data-generator": lz("fake-data-generator", () => import('./utilities/fakeDataGenerator/FakeDataGenerator').then((m) => ({ default: m.FakeDataGenerator }))),
  "base64": lz("base64", () => import('./utilities/base64/Base64Tool').then((m) => ({ default: m.Base64Tool }))),
  "hash-generator": lz("hash-generator", () => import('./utilities/hashGenerator/HashGenerator').then((m) => ({ default: m.HashGenerator }))),
  "jwt-decoder": lz("jwt-decoder", () => import('./utilities/jwtDecoder/JwtDecoder').then((m) => ({ default: m.JwtDecoder }))),
  "card-validator": lz("card-validator", () => import('./utilities/cardValidator/CardValidator').then((m) => ({ default: m.CardValidator }))),
  "cheatsheet": lz("cheatsheet", () => import('./utilities/cheatsheet/Cheatsheet').then((m) => ({ default: m.Cheatsheet }))),
  "image-tools": lz("image-tools", () => import('./utilities/imageTools/ImageTools').then((m) => ({ default: m.ImageTools }))),
  "qr-code-generator": lz("qr-code-generator", () => import('./utilities/qrCodeGenerator/QrCodeGenerator').then((m) => ({ default: m.QrCodeGenerator }))),
  "text-diff": lz("text-diff", () => import('./utilities/textDiff/TextDiff').then((m) => ({ default: m.TextDiff }))),
  "url-tools": lz("url-tools", () => import('./utilities/urlTools/UrlTools').then((m) => ({ default: m.UrlTools }))),
  "json-converter": lz("json-converter", () => import('./utilities/jsonConverter/JsonConverter').then((m) => ({ default: m.JsonConverter }))),
  "password-generator": lz("password-generator", () => import('./utilities/passwordGenerator/PasswordGenerator').then((m) => ({ default: m.PasswordGenerator }))),
  "expense-manager": lz("expense-manager", () => import('./utilities/expenseManager/ExpenseManager').then((m) => ({ default: m.ExpenseManager }))),
  "due-dates": lz("due-dates", () => import('./utilities/dueDates/DueDates').then((m) => ({ default: m.DueDates }))),
  "finance-calculator": lz("finance-calculator", () => import('./utilities/financeCalculator/FinanceCalculator').then((m) => ({ default: m.FinanceCalculator }))),
  "text-stats": lz("text-stats", () => import('./utilities/textStats/TextStats').then((m) => ({ default: m.TextStats }))),
  "unit-converter": lz("unit-converter", () => import('./utilities/unitConverter/UnitConverter').then((m) => ({ default: m.UnitConverter }))),
  "percentage-calculator": lz("percentage-calculator", () => import('./utilities/percentageCalculator/PercentageCalculator').then((m) => ({ default: m.PercentageCalculator }))),
  "stopwatch": lz("stopwatch", () => import('./utilities/stopwatch/Stopwatch').then((m) => ({ default: m.Stopwatch }))),
  "working-days": lz("working-days", () => import('./utilities/workingDays/WorkingDays').then((m) => ({ default: m.WorkingDays }))),
  "line-tools": lz("line-tools", () => import('./utilities/lineTools/LineTools').then((m) => ({ default: m.LineTools }))),
  "json-to-typescript": lz("json-to-typescript", () => import('./utilities/jsonToTypescript/JsonToTypescript').then((m) => ({ default: m.JsonToTypescript }))),
  "chmod-calculator": lz("chmod-calculator", () => import('./utilities/chmodCalculator/ChmodCalculator').then((m) => ({ default: m.ChmodCalculator }))),
  "text-encoders": lz("text-encoders", () => import('./utilities/textEncoders/TextEncoders').then((m) => ({ default: m.TextEncoders }))),
  "hmac-generator": lz("hmac-generator", () => import('./utilities/hmacGenerator/HmacGenerator').then((m) => ({ default: m.HmacGenerator }))),
  "text-encryption": lz("text-encryption", () => import('./utilities/textEncryption/TextEncryption').then((m) => ({ default: m.TextEncryption }))),
  "http-status-codes": lz("http-status-codes", () => import('./utilities/httpStatusCodes/HttpStatusCodes').then((m) => ({ default: m.HttpStatusCodes }))),
  "pdf-tools": lz("pdf-tools", () => import('./utilities/pdfTools/PdfTools').then((m) => ({ default: m.PdfTools }))),
  "spreadsheet-viewer": lz("spreadsheet-viewer", () => import('./utilities/spreadsheetViewer/SpreadsheetViewer').then((m) => ({ default: m.SpreadsheetViewer }))),
  "meeting-planner": lz("meeting-planner", () => import('./utilities/meetingPlanner/MeetingPlanner').then((m) => ({ default: m.MeetingPlanner }))),
  "chart-maker": lz("chart-maker", () => import('./utilities/chartMaker/ChartMaker').then((m) => ({ default: m.ChartMaker }))),
  "mind-map": lz("mind-map", () => import('./utilities/mindMap/MindMap').then((m) => ({ default: m.MindMap }))),
  "diagram-editor": lz("diagram-editor", () => import('./utilities/diagramEditor/DiagramEditor').then((m) => ({ default: m.DiagramEditor }))),
  "json-diff": lz("json-diff", () => import('./utilities/jsonDiff/JsonDiff').then((m) => ({ default: m.JsonDiff }))),
  "jsonpath-tester": lz("jsonpath-tester", () => import('./utilities/jsonPathTester/JsonPathTester').then((m) => ({ default: m.JsonPathTester }))),
  "code-playground": lz("code-playground", () => import('./utilities/codePlayground/CodePlayground').then((m) => ({ default: m.CodePlayground }))),
  "jwt-encoder": lz("jwt-encoder", () => import('./utilities/jwtEncoder/JwtEncoder').then((m) => ({ default: m.JwtEncoder }))),
  "backup-restore": lz("backup-restore", () => import('./utilities/backupRestore/BackupRestore').then((m) => ({ default: m.BackupRestore }))),
  "file-encryption": lz("file-encryption", () => import('./utilities/fileEncryption/FileEncryption').then((m) => ({ default: m.FileEncryption }))),
  "file-checksum": lz("file-checksum", () => import('./utilities/fileChecksum/FileChecksum').then((m) => ({ default: m.FileChecksum }))),
  "totp-generator": lz("totp-generator", () => import('./utilities/totpGenerator/TotpGenerator').then((m) => ({ default: m.TotpGenerator }))),
  "bcrypt-tool": lz("bcrypt-tool", () => import('./utilities/bcryptTool/BcryptTool').then((m) => ({ default: m.BcryptTool }))),
  "metar-decoder": lz("metar-decoder", () => import('./utilities/metarDecoder/MetarDecoder').then((m) => ({ default: m.MetarDecoder }))),
  "scam-check": lz("scam-check", () => import('./utilities/scamCheck/ScamCheck').then((m) => ({ default: m.ScamCheck }))),
  "function-grapher": lz("function-grapher", () => import('./utilities/functionGrapher/FunctionGrapher').then((m) => ({ default: m.FunctionGrapher }))),
  "flashcards": lz("flashcards", () => import('./utilities/flashcards/Flashcards').then((m) => ({ default: m.Flashcards }))),
  "unit-price": lz("unit-price", () => import('./utilities/unitPrice/UnitPrice').then((m) => ({ default: m.UnitPrice }))),
  "uae-gratuity": lz("uae-gratuity", () => import('./utilities/uaeGratuity/UaeGratuity').then((m) => ({ default: m.UaeGratuity }))),
  "hijri-prayer-times": lz("hijri-prayer-times", () => import('./utilities/hijriPrayer/HijriPrayer').then((m) => ({ default: m.HijriPrayer }))),
  "document-reader": lz("document-reader", () => import('./utilities/documentReader/DocumentReader').then((m) => ({ default: m.DocumentReader }))),
  "barcode-reader": lz("barcode-reader", () => import('./utilities/barcodeReader/BarcodeReader').then((m) => ({ default: m.BarcodeReader }))),
  "boarding-pass": lz("boarding-pass", () => import('./utilities/boardingPass/BoardingPass').then((m) => ({ default: m.BoardingPass }))),
  "pdf-sign": lz("pdf-sign", () => import('./utilities/pdfSign/PdfSign').then((m) => ({ default: m.PdfSign }))),
  "pdf-redact": lz("pdf-redact", () => import('./utilities/pdfRedact/PdfRedact').then((m) => ({ default: m.PdfRedact }))),
  "scan-cleanup": lz("scan-cleanup", () => import('./utilities/scanCleanup/ScanCleanup').then((m) => ({ default: m.ScanCleanup }))),
  "image-metadata": lz("image-metadata", () => import('./utilities/imageMetadata/ImageMetadata').then((m) => ({ default: m.ImageMetadata }))),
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

const isTool = (id) => AVAILABLE_UTILITIES.some((u) => u.id === id) && Boolean(UTILITY_COMPONENTS[id]);

function initialRoute() {
  const fromUrl = parseLocation(isTool);
  if (fromUrl.view !== 'home' || window.location.hash) return fromUrl;
  const last = readJSON('lastUtility', null);
  return last && UTILITY_COMPONENTS[last] && AVAILABLE_UTILITIES.some((u) => u.id === last) ? { view: 'utility', id: last } : fromUrl;
}

function App() {
  const [theme, setTheme] = useState(readTheme);
  const [route, setRoute] = useState(initialRoute);
  const [navOpen, setNavOpen] = useState(isDesktopWidth);
  const [utilityKey, setUtilityKey] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [handoffFrom, setHandoffFrom] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [openWith, setOpenWith] = useState(null); // { found, text } or { found, files }
  const [dragging, setDragging] = useState(false);
  const [favorites, setFavorites] = useState(() => readJSON('favorites', []));
  const [recents, setRecents] = useState(() => readJSON('recents', []));
  const [usage, setUsage] = useState(() => readJSON('usage', {}));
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
  useEffect(() => writeJSON('usage', usage), [usage]);

  // Keep the URL and remembered tool in sync with the current view.
  useEffect(() => {
    const { pathname, hash } = window.location;
    const target = urlFor(route);
    if (pathRouting()) {
      if (pathname + hash !== target) {
        // An old "#/tool" link already points at this view: tidy it up without a new history entry.
        const at = parseLocation(isTool);
        const same = at.view === route.view && at.id === route.id;
        window.history[same ? 'replaceState' : 'pushState'](null, '', target);
      }
    } else if (route.view === 'home' ? hash : hash !== target) {
      window.history.pushState(null, '', target);
    }
    if (route.view !== 'utility') setHandoffFrom(null);
    if (route.view === 'utility') {
      writeJSON('lastUtility', route.id);
      setHandoffFrom(handoffOrigin(route.id));
      setUsage((u) => ({ ...u, [route.id]: (u[route.id] || 0) + 1 }));
      setRecents((r) => [route.id, ...r.filter((x) => x !== route.id)].slice(0, 8));
    }
  }, [route]);

  // Browser back/forward.
  useEffect(() => {
    const onPop = () => {
      setRoute(parseLocation(isTool));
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
        if (parseLocation(isTool).view === 'utility') setHelpOpen(true);
        else setRoute({ view: 'help', id: null });
        return;
      }
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPaletteOpen(true);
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
  const goHow = () => navigate({ view: 'how-it-works', id: null });
  const resetTool = () => {
    clearToolState(currentUtilityId);
    setUtilityKey((k) => k + 1);
  };

  // Paste on Home, or drop a file anywhere: work out what it is and offer the tools that can use it.
  const offerText = (text) => {
    const found = detectText(text);
    if (found) setOpenWith({ found, text });
    return Boolean(found);
  };
  const offerDropped = async (files) => {
    if (files.length === 1 && isTextFile(files[0]) && offerText(await files[0].text())) return;
    setOpenWith({ found: detectFiles(files), files });
  };
  const openSuggestion = ({ id, seed, offer: payload }) => {
    if (seed) seedToolState(id, seed);
    if (payload) offer(id, payload);
    if (openWith.files) offerFiles(id, openWith.files);
    setOpenWith(null);
    selectUtility(id);
  };
  const pasteFromClipboard = async () => {
    let text = '';
    try {
      text = window.electron?.readClipboard ? await window.electron.readClipboard() : await navigator.clipboard.readText();
    } catch (e) {
      // Permission refused, or the browser has no clipboard reading: explained below.
    }
    if (typeof text !== 'string' || !text.trim()) {
      setOpenWith({ found: { what: 'an empty clipboard', tools: [] }, text: `Nothing to read. Copy something first, or click the search box and press ${isMac ? '⌘V' : 'Ctrl+V'}.` });
    } else setOpenWith({ found: detectText(text, { always: true }), text });
  };

  const inputHandlers = useRef({});
  inputHandlers.current = { offerText, offerDropped, home: route.view === 'home', busy: Boolean(openWith) || paletteOpen };
  useEffect(() => {
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const onPaste = (e) => {
      const h = inputHandlers.current;
      const t = e.target;
      const otherField = /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName) && t.dataset.smartPaste === undefined;
      if (!h.home || h.busy || otherField || !e.clipboardData) return;
      const files = [...e.clipboardData.files];
      if (files.length) {
        e.preventDefault();
        h.offerDropped(files);
      } else if (h.offerText(e.clipboardData.getData('text/plain'))) e.preventDefault();
    };
    // Without these, dropping a file beside a drop zone makes the browser leave the app to show the file.
    const onDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (e) => !e.relatedTarget && setDragging(false);
    const onDrop = (e) => {
      setDragging(false);
      if (e.defaultPrevented || !hasFiles(e)) return; // a drop zone already took it
      e.preventDefault();
      const files = [...e.dataTransfer.files];
      if (files.length && !dropOnZone(files)) inputHandlers.current.offerDropped(files);
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const current = AVAILABLE_UTILITIES.find((u) => u.id === currentUtilityId);
  const ActiveUtility = currentUtilityId ? UTILITY_COMPONENTS[currentUtilityId] : null;

  // Each view gets its own window title, and focus moves to the content when the
  // view changes so keyboard and screen-reader users land where the new tool is.
  const mainRef = useRef(null);
  const firstView = useRef(true);
  const viewTitle = route.view === 'help' ? 'Help' : route.view === 'how-it-works' ? 'How it works' : current ? current.name : 'Home';
  useEffect(() => {
    // On the website, titles and the canonical URL match the prerendered pages.
    if (!pathRouting()) document.title = `${viewTitle} - dxjsutils`;
    else {
      if (current) document.title = `${current.name} - Free online tool | dxjsutils`;
      else if (route.view === 'how-it-works') document.title = 'How it works without uploading your data | dxjsutils';
      else document.title = route.view === 'help' ? 'Help - dxjsutils' : 'dxjsutils - Free online tools that run in your browser';
      const slug = current ? current.id : route.view === 'how-it-works' ? 'how-it-works' : '';
      document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${window.location.origin}/${slug}`);
    }
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    if (mainRef.current) mainRef.current.focus({ preventScroll: true });
  }, [viewTitle, current, route.view]);

  const fromTool = handoffFrom && current ? AVAILABLE_UTILITIES.find((u) => u.id === handoffFrom) : null;
  const isFav = current ? favorites.includes(current.id) : false;
  const paletteActions = [
    { id: 'theme', icon: theme === 'dark' ? '☀️' : '🌙', label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`, run: () => changeTheme(theme === 'dark' ? 'light' : 'dark') },
    ...(current
      ? [
          { id: 'reset', icon: '↺', label: `Reset ${current.name}`, run: resetTool },
          { id: 'tool-help', icon: '?', label: `Help for ${current.name}`, run: () => setHelpOpen(true) },
          { id: 'favorite', icon: isFav ? '☆' : '★', label: `${isFav ? 'Remove' : 'Add'} ${current.name} ${isFav ? 'from' : 'to'} favorites`, run: () => toggleFavorite(current.id) },
        ]
      : []),
    { id: 'help-center', icon: '📖', label: 'Open the Help Center', run: goHelp },
    { id: 'home', icon: '🏠', label: 'Go to Home', run: goHome },
    { id: 'backup', icon: '💾', label: 'Back up my data', run: () => selectUtility('backup-restore') },
  ];

  // Menu commands from Electron reuse the palette's actions, so the two never drift apart.
  const menuHandlers = useRef({});
  menuHandlers.current = { ...Object.fromEntries(paletteActions.map((a) => [a.id, a.run])), palette: () => setPaletteOpen(true) };
  useEffect(
    () =>
      window.electron?.onMenuCommand?.((command) => {
        const run = menuHandlers.current[command] || (command === 'tool-help' ? menuHandlers.current['help-center'] : null);
        if (run) run();
      }),
    []
  );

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
        {fromTool && (
          <div className="handoff-notice" role="status">
            <span>
              From <strong>{fromTool.name}</strong>: your data is ready here.
            </span>
            <button type="button" onClick={() => selectUtility(fromTool.id)}>← Back to {fromTool.name}</button>
            <button type="button" onClick={() => setHandoffFrom(null)} aria-label="Dismiss">✕</button>
          </div>
        )}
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
        <Suspense fallback={null}>
          <ToolHow key={`how-${currentUtilityId}`} utility={current} onOpenPage={goHow} />
        </Suspense>
      </div>
    );
  } else if (route.view === 'how-it-works') {
    content = (
      <ErrorBoundary key="how-it-works" onReset={goHome}>
        <Suspense fallback={<div className="loading"><div className="spinner" /><span>Loading…</span></div>}>
          <HowItWorksPage onSelect={selectUtility} />
        </Suspense>
      </ErrorBoundary>
    );
  } else {
    content = (
      <>
        <BackupReminder onBackUp={() => selectUtility('backup-restore')} />
        <Welcome onSelect={selectUtility} onHow={goHow} onPasteButton={pasteFromClipboard} onFiles={offerDropped} favorites={favorites} recents={recents} />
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
          onHow={goHow}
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
      {paletteOpen && <CommandPalette onSelect={selectUtility} onClose={() => setPaletteOpen(false)} favorites={favorites} recents={recents} usage={usage} actions={paletteActions} />}
      {openWith && <OpenWith {...openWith} onOpen={openSuggestion} onClose={() => setOpenWith(null)} />}
      {dragging && <div className="drop-hint"><span>Drop it anywhere</span></div>}
      <SaveNotice />
    </div>
  );
}

export default App;
