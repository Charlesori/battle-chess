/* Original piece artwork for Battle Chess: the Ivory and Obsidian legions. */
(function () {
  'use strict';
  const BASE = '<path d="M20 92 v-3 a5 5 0 0 1 5-5 h50 a5 5 0 0 1 5 5 v3 z"/><rect x="27" y="77" width="46" height="8" rx="3"/>';
  const BODY = {
    p: '<path d="M35 78 Q39 62 43 57 h14 Q61 62 65 78 z"/><ellipse cx="50" cy="56" rx="13" ry="4"/><circle cx="50" cy="40" r="13"/>',
    r: '<path d="M33 78 L36 47 H64 L67 78 z"/><path d="M29 47 V25 H38 V32 H45.5 V25 H54.5 V32 H62 V25 H71 V47 z"/><path class="d" d="M38 58 H62 M36 68 H64 M50 47 V58 M44 58 V68 M56 58 V68"/>',
    n: '<path d="M30 78 C32 68 38 62 45 58 L38 57 C30 57 24 53 24 46 C24 41 28 37 35 35 L43 27 L42 15 L51 22 C65 22 76 35 74 54 C73 65 69 72 69 78 z"/><path class="d" d="M52 24 C60 30 64 40 63 52 M58 26 C66 34 69 44 68 56"/><circle class="e" cx="43" cy="35" r="3"/><circle class="e" cx="29" cy="47" r="1.8"/>',
    b: '<path d="M37 78 Q41 63 43 59 h14 Q59 63 63 78 z"/><ellipse cx="50" cy="58" rx="14" ry="4"/><path d="M50 19 C33 33 33 47 40 55 H60 C67 47 67 33 50 19 z"/><path class="d" d="M56 30 L45 44"/><circle cx="50" cy="15" r="4.5"/>',
    q: '<path d="M34 78 Q42 62 42 54 H58 Q58 62 66 78 z"/><ellipse cx="50" cy="53" rx="15" ry="4"/><path d="M29 30 L37 50 H63 L71 30 L61 40 L55 23 L50 37 L45 23 L39 40 z"/><circle cx="29" cy="28" r="4"/><circle cx="45" cy="21" r="4"/><circle cx="55" cy="21" r="4"/><circle cx="71" cy="28" r="4"/>',
    k: '<path d="M34 78 Q42 60 42 52 H58 Q58 60 66 78 z"/><ellipse cx="50" cy="51" rx="16" ry="4"/><path d="M33 48 Q31 31 50 31 Q69 31 67 48 z"/><path d="M47 9 h6 v7 h7 v6 h-7 v10 h-6 v-10 h-7 v-6 h7 z"/>',
  };
  const DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<linearGradient id="gw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#d9c7a3"/></linearGradient>' +
    '<linearGradient id="gb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4656"/><stop offset="1" stop-color="#16141c"/></linearGradient>' +
    '</defs></svg>';
  function svg(piece) {
    const white = piece < 'a', t = piece.toLowerCase();
    return '<svg viewBox="0 0 100 100" class="pc ' + (white ? 'w' : 'b') + '">' + '<g class="body">' + BODY[t] + BASE + '</g></svg>';
  }
  // Self-contained SVG (own gradient and colours) for use as an image.
  function svgStandalone(piece) {
    const white = piece < 'a', t = piece.toLowerCase();
    const fill = white ? 'url(#g)' : 'url(#g)', stroke = white ? '#3a2a1a' : '#d9b56a';
    const grad = white ? '<stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#d9c7a3"/>' : '<stop offset="0" stop-color="#4a4656"/><stop offset="1" stop-color="#16141c"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' + grad + '</linearGradient></defs>' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="3" stroke-linejoin="round">' + BODY[t].replace(/class="d"/g, 'fill="none"').replace(/class="e"/g, 'fill="' + stroke + '" stroke="none"') + BASE + '</g></svg>';
  }
  window.PIECES = { svg, svgStandalone, DEFS };
})();
