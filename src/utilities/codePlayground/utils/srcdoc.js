// Build the HTML for the sandboxed preview frame. Console output and errors are forwarded to the
// parent with postMessage, tagged with a per-run token so other frames cannot spoof messages.
//
// Error line numbers are shown relative to the user's JavaScript. In a normal document (the
// downloaded file) the browser counts lines from the top of the document, so the offset of the
// user's script is subtracted. The live preview is written with document.write, where Chromium
// counts lines from the start of each script, so pass { scriptRelativeLines: true } there.
export function buildSrcdoc(code, token, { scriptRelativeLines = false } = {}) {
  // The user's script starts on the last line of the head, after the bridge, CSS and HTML.
  const offset = scriptRelativeLines ? 0 : head(code, token, 0).split('\n').length - 1;
  return build(code, token, offset);
}

function build({ html, css, js }, token, jsLine) {
  // Keep user code from closing the script tag early.
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  return `${head({ html, css }, token, jsLine)}${safeJs}\n</script></body></html>`;
}

function head({ html, css }, token, jsLine) {
  const bridge = `
(function () {
  var T = ${JSON.stringify(token)};
  var JS_LINE = ${jsLine};
  function fmt(v) {
    if (v instanceof Error) return v.name + ': ' + v.message;
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); }
  }
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
    var orig = console[level];
    console[level] = function () {
      var args = Array.prototype.slice.call(arguments);
      try { parent.postMessage({ __pg: T, level: level, text: args.map(fmt).join(' ') }, '*'); } catch (e) {}
      orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (e) {
    parent.postMessage({ __pg: T, level: 'error', text: (e.message || 'Error') + (e.lineno > JS_LINE ? ' (line ' + (e.lineno - JS_LINE) + ' of your JavaScript)' : '') }, '*');
  });
  window.addEventListener('unhandledrejection', function (e) {
    parent.postMessage({ __pg: T, level: 'error', text: 'Unhandled promise rejection: ' + fmt(e.reason) }, '*');
  });
})();`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css.replace(/<\/style/gi, '<\\/style')}</style><script>${bridge}</script></head><body>${html}<script>`;
}
