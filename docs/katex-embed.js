/**
 * ToánThi 12–4–6 — Bộ nhúng KaTeX chuẩn Toán THPT Việt Nam (v1.0)
 * Tự động nạp KaTeX v0.16.21, chuẩn hóa ký tự lỗi từ Word / MathType / PDF / LaTeX ex_test,
 * hỗ trợ giải mã trực tiếp công thức Word Equation (OMML .docx) sang LaTeX chuẩn KaTeX.
 *
 * Cách nhúng nhanh lên bất kỳ website nào:
 *   <script src="https://thptchuyenlc.github.io/lientoan/katex-embed.js" data-auto-render="true"></script>
 *
 * API công khai: window.ToanThiKaTeX
 *   - renderToHTML(text)
 *   - renderElement(el)
 *   - sanitizeText(rawText) -> { text, stats }
 *   - normalizeTex(tex)
 *   - validate(rawText) -> { formulaCount, errorCount, errors }
 *   - extractDocx(fileOrArrayBuffer) -> Promise<{ text, ommlCount, hasOleMathType, underlinedAnswers }>
 */
(function (global) {
  'use strict';

  const KATEX_CSS = 'https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css';
  const KATEX_JS = 'https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.js';

  // Macro chuẩn Toán THPT Việt Nam (ex_test, MathType, đề thi Bộ GD&ĐT)
  const VN_MACROS = {
    '\\vv': '\\overrightarrow{#1}',
    '\\vecto': '\\overrightarrow{#1}',
    '\\goc': '\\widehat{#1}',
    '\\heva': '\\left\\{\\begin{aligned}#1\\end{aligned}\\right.',
    '\\hoac': '\\left[\\begin{aligned}#1\\end{aligned}\\right.',
    '\\tg': '\\tan',
    '\\cotg': '\\cot',
    '\\arctg': '\\arctan',
    '\\arccotg': '\\operatorname{arccot}',
    '\\R': '\\mathbb{R}',
    '\\N': '\\mathbb{N}',
    '\\Z': '\\mathbb{Z}',
    '\\Q': '\\mathbb{Q}',
    '\\C': '\\mathbb{C}',
    '\\dx': '\\,\\mathrm{d}x',
    '\\dt': '\\,\\mathrm{d}t',
    '\\du': '\\,\\mathrm{d}u',
    '\\dy': '\\,\\mathrm{d}y',
    '\\Ckn': 'C_{#2}^{#1}',
    '\\Akn': 'A_{#2}^{#1}',
  };

  const SUP_MAP = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
    'ⁿ': 'n', 'ˣ': 'x', 'ʸ': 'y', 'ⁱ': 'i', 'ᵏ': 'k',
  };

  const SUB_MAP = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
    'ₐ': 'a', 'ₑ': 'e', 'ₒ': 'o', 'ₓ': 'x', 'ₙ': 'n', 'ₖ': 'k', 'ᵢ': 'i', 'ⱼ': 'j',
  };

  const UNICODE_TEX_MAP = [
    [/\u2212/g, '-'],
    [/\u2013|\u2014/g, '-'],
    [/\u2032|\u2019|\u00b4/g, "'"],
    [/\u2033/g, "''"],
    [/\u2264/g, '\\le '],
    [/\u2265/g, '\\ge '],
    [/\u2260/g, '\\ne '],
    [/\u2248/g, '\\approx '],
    [/\u2261/g, '\\equiv '],
    [/\u00b1/g, '\\pm '],
    [/\u2213/g, '\\mp '],
    [/\u00d7/g, '\\times '],
    [/\u00f7/g, '\\div '],
    [/\u00b7|\u22c5/g, '\\cdot '],
    [/\u221e/g, '\\infty '],
    [/\u03c0/g, '\\pi '],
    [/\u03b1/g, '\\alpha '],
    [/\u03b2/g, '\\beta '],
    [/\u03b3/g, '\\gamma '],
    [/\u03b4/g, '\\delta '],
    [/\u03c6/g, '\\varphi '],
    [/\u03d5/g, '\\phi '],
    [/\u03b8/g, '\\theta '],
    [/\u03c9/g, '\\omega '],
    [/\u03bb/g, '\\lambda '],
    [/\u0394/g, '\\Delta '],
    [/\u03a9/g, '\\Omega '],
    [/\u2200/g, '\\forall '],
    [/\u2203/g, '\\exists '],
    [/\u2208/g, '\\in '],
    [/\u2209/g, '\\notin '],
    [/\u2282/g, '\\subset '],
    [/\u2286/g, '\\subseteq '],
    [/\u2229/g, '\\cap '],
    [/\u222a/g, '\\cup '],
    [/\u2205/g, '\\varnothing '],
    [/\u21d4/g, '\\Leftrightarrow '],
    [/\u21d2/g, '\\Rightarrow '],
    [/\u2192/g, '\\to '],
    [/\u2190/g, '\\leftarrow '],
    [/\u22a5/g, '\\perp '],
    [/\u2225/g, '\\parallel '],
    [/\u2220/g, '\\angle '],
    [/\u25b3/g, '\\triangle '],
    [/\u00b0/g, '^{\\circ}'],
    [/\u211d/g, '\\mathbb{R}'],
    [/\u2124/g, '\\mathbb{Z}'],
    [/\u2115/g, '\\mathbb{N}'],
    [/\u211a/g, '\\mathbb{Q}'],
    [/\u2102/g, '\\mathbb{C}'],
    [/\u222b/g, '\\int '],
    [/\u2211/g, '\\sum '],
    [/\u220f/g, '\\prod '],
  ];

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[m]));
  }

  function readBalanced(str, start) {
    let i = start;
    while (i < str.length && /\s/.test(str[i])) i++;
    if (str[i] !== '{') return { content: '', end: i };
    let depth = 0, out = '';
    while (i < str.length) {
      const ch = str[i];
      const escaped = i > 0 && str[i - 1] === '\\' && (i < 2 || str[i - 2] !== '\\');
      if (ch === '{' && !escaped) {
        if (depth > 0) out += ch;
        depth++;
      } else if (ch === '}' && !escaped) {
        depth--;
        if (depth === 0) return { content: out, end: i + 1 };
        out += ch;
      } else {
        out += ch;
      }
      i++;
    }
    return { content: out, end: i };
  }

  function replaceUnicodeSupSub(str) {
    let out = str;
    // Superscripts: x² -> x^{2}, 2ˣ⁻¹ -> 2^{x-1}
    out = out.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣʸⁱᵏ]+)/g, (m) => {
      const mapped = Array.from(m).map((c) => SUP_MAP[c] || c).join('');
      return mapped.length === 1 ? `^${mapped}` : `^{${mapped}}`;
    });
    // Subscripts: log₂ -> log_2, u₁ -> u_1
    out = out.replace(/([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₙₖᵢⱼ]+)/g, (m) => {
      const mapped = Array.from(m).map((c) => SUB_MAP[c] || c).join('');
      return mapped.length === 1 ? `_${mapped}` : `_{${mapped}}`;
    });
    return out;
  }

  function balanceTexBracesAndDelims(tex) {
    let s = tex;
    // Balance curly braces ignoring escaped \{ and \}
    let depth = 0;
    let rebuilt = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const escaped = i > 0 && s[i - 1] === '\\' && (i < 2 || s[i - 2] !== '\\');
      if (ch === '{' && !escaped) {
        depth++;
        rebuilt += ch;
      } else if (ch === '}' && !escaped) {
        if (depth > 0) {
          depth--;
          rebuilt += ch;
        }
        // drop stray unmatched }
      } else {
        rebuilt += ch;
      }
    }
    if (depth > 0) rebuilt += '}'.repeat(depth);
    s = rebuilt;

    // Balance \left and \right
    const leftCount = (s.match(/\\left(?![a-zA-Z])/g) || []).length;
    const rightCount = (s.match(/\\right(?![a-zA-Z])/g) || []).length;
    if (leftCount > rightCount) {
      s += ' \\right.'.repeat(leftCount - rightCount);
    } else if (rightCount > leftCount) {
      let extra = rightCount - leftCount;
      s = s.replace(/\\right\s*(?:\.|\\?[\]\)\}\|])/g, (m) => {
        if (extra > 0) { extra--; return m.replace(/^\\right\s*\.?/, ''); }
        return m;
      });
    }
    return s;
  }

  /**
   * Chuẩn hóa một biểu thức toán (bên trong $...$, $$...$$, \(...\), \[...\])
   */
  function normalizeTex(rawTex, counters) {
    let s = String(rawTex || '')
      .replace(/[\uFEFF\u200B-\u200D\u2060\u00AD]/g, '')
      .replace(/[\u00A0\u2002-\u200A\u202F]/g, ' ')
      .trim();

    const before = s;

    // Fix accidental double-escaped commands (e.g. \\dfrac -> \dfrac) while keeping \\ line breaks
    s = s.replace(/\\\\(d?frac|tfrac|sqrt|int|sum|lim|log|ln|sin|cos|tan|cot|vec|overrightarrow|overline|widehat|bar|left|right|begin|end|le|ge|ne|pm|times|cdot|infty|pi|alpha|beta|gamma|Delta|Omega|to|Rightarrow|Leftrightarrow|in|notin|subset|cap|cup|perp|parallel|mathbb|mathrm|text|heva|hoac|vv|goc|True)(?![a-zA-Z])/g, '\\$1');

    // Strip \allowdisplaybreaks, \break, stray \noindent inside math
    s = s.replace(/\\(allowdisplaybreaks|noindent|centering|medskip|smallskip|bigskip)(?![a-zA-Z])/g, '');

    // Replace Unicode superscripts/subscripts
    const afterSupSub = replaceUnicodeSupSub(s);
    if (afterSupSub !== s && counters) counters.unicodeMath++;
    s = afterSupSub;

    // Replace √(...) or √2 with \sqrt{...}
    s = s.replace(/√\s*\(([^()]+)\)/g, '\\sqrt{$1}')
         .replace(/√\s*([a-zA-Z0-9]+)/g, '\\sqrt{$1}');

    // Replace Unicode math operators & Greek letters
    for (const [re, rep] of UNICODE_TEX_MAP) {
      if (re.test(s)) {
        if (counters) counters.unicodeMath++;
        s = s.replace(re, rep);
      }
    }

    // Vietnamese LaTeX legacy commands -> KaTeX native
    const vnFixes = [
      [/\\mathbbm\{([A-Z])\}/g, '\\mathbb{$1}'],
      [/\\mathscr\{([A-Z])\}/g, '\\mathcal{$1}'],
      [/\\xrightarrow(?![a-zA-Z\[{])/g, '\\to '],
      [/\\parallel(?![a-zA-Z])/g, '\\parallel'],
      [/\\hoac\s*\{/g, '\\hoac{'],
      [/\\heva\s*\{/g, '\\heva{'],
      [/\\vv\s*\{/g, '\\vv{'],
      [/\\vecto\s*\{/g, '\\vecto{'],
      [/\\goc\s*\{/g, '\\goc{'],
    ];
    for (const [re, rep] of vnFixes) {
      if (re.test(s)) {
        if (counters && /hoac|heva|vv|vecto|goc|mathbbm|mathscr/.test(re.source)) counters.vnMacros++;
        s = s.replace(re, rep);
      }
    }

    // Escape bare % inside math (e.g. 5% -> 5\%)
    s = s.replace(/(^|[^\\])%/g, '$1\\%');

    // Fix Vietnamese log/sin/cos typed without backslash when immediately followed by _ or ^
    s = s.replace(/(^|[^\\a-zA-Z])(log|ln|sin|cos|tan|cot|lim)(?=[_^])/g, '$1\\$2');

    // Balance braces & \left / \right
    const balanced = balanceTexBracesAndDelims(s);
    if (balanced !== s && counters) counters.unbalancedDelims++;
    s = balanced.trim();

    if (s !== before && counters) counters.totalFixed++;
    return s;
  }

  /**
   * Chuẩn hóa toàn bộ văn bản đề thi (Word copy-paste, MathType, PDF, LaTeX ex_test)
   * Trả về { text, stats } để dùng ngay không phải sửa lỗi ký tự!
   */
  function sanitizeText(rawInput) {
    const stats = {
      invisibleChars: 0,
      unicodeMath: 0,
      vnMacros: 0,
      bareLatex: 0,
      unbalancedDelims: 0,
      texWrappersCleaned: 0,
      totalFixed: 0,
    };

    let text = String(rawInput ?? '');

    // 1. Clean invisible / broken Word / PDF / Zalo characters
    const invisibleRe = /[\uFEFF\u200B-\u200D\u2060\u00AD]/g;
    const invMatches = text.match(invisibleRe);
    if (invMatches) stats.invisibleChars += invMatches.length;
    text = text
      .replace(/\r\n?/g, '\n')
      .replace(invisibleRe, '')
      .replace(/[\u00A0\u2002-\u200A\u202F]/g, ' ')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'");

    // 2. If full LaTeX document (.tex), strip preamble & non-math wrappers cleanly
    if (/\\documentclass|\\begin\{document\}|\\begin\{ex\}/.test(text)) {
      const docMatch = text.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
      if (docMatch) {
        text = docMatch[1];
        stats.texWrappersCleaned++;
      }
      // Remove full-line LaTeX comments (%) while preserving \%
      text = text.replace(/^[ \t]*%.*$/gm, '');
      // Replace tikzpicture blocks with clean notice
      text = text.replace(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g, () => {
        stats.texWrappersCleaned++;
        return '[Hình vẽ minh họa]';
      });
      // Unwrap \immini{text}{figure} -> text
      let guard = 0;
      while (/\\immini(?:\[[^\]]*\])?\s*\{/.test(text) && guard++ < 30) {
        const m = text.match(/\\immini(?:\[[^\]]*\])?\s*\{/);
        const idx = m.index;
        const b1 = text.indexOf('{', idx);
        const first = readBalanced(text, b1);
        const second = readBalanced(text, first.end);
        text = text.slice(0, idx) + first.content.trim() + text.slice(second.end);
        stats.texWrappersCleaned++;
      }
      // Unwrap text formatting wrappers outside math
      const unwrapCmds = ['textbf', 'textit', 'emph', 'underline', 'textrm', 'textsf'];
      for (const cmd of unwrapCmds) {
        let g = 0;
        const reCmd = new RegExp(`\\\\${cmd}\\s*\\{`);
        while (reCmd.test(text) && g++ < 60) {
          const m = text.match(reCmd);
          const idx = m.index;
          const b = text.indexOf('{', idx);
          const arg = readBalanced(text, b);
          text = text.slice(0, idx) + arg.content + text.slice(arg.end);
          stats.texWrappersCleaned++;
        }
      }
      text = text
        .replace(/\\begin\{(center|flushleft|flushright|enumerate|itemize)\}/g, '\n')
        .replace(/\\end\{(center|flushleft|flushright|enumerate|itemize)\}/g, '\n')
        .replace(/\\item\b\s*/g, '\n- ')
        .replace(/\\(noindent|centering|newpage|clearpage|allowdisplaybreaks|quad|qquad)(?![a-zA-Z])/g, ' ');
    }

    // 3. Extract existing math segments to protect them while fixing plain prose
    const mathTokens = [];
    const holdMath = (delimOpen, inner, delimClose) => {
      const normalized = normalizeTex(inner, stats);
      const id = mathTokens.length;
      mathTokens.push(`${delimOpen}${normalized}${delimClose}`);
      return `\uE100${id}\uE101`;
    };

    const mathRe = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;
    text = text.replace(mathRe, (_, d1, d2, i1, i2) => {
      if (d1 !== undefined) return holdMath('$$', d1, '$$');
      if (d2 !== undefined) return holdMath('$$', d2, '$$');
      if (i1 !== undefined) return holdMath('$', i1, '$');
      return holdMath('$', i2, '$');
    });

    // 4. Auto-wrap bare LaTeX formulas pasted WITHOUT $...$ (e.g. \dfrac{1}{2}, \int_0^1, \sqrt{x+1}, \vv{AB})
    const bareCmdRe = /\\(dfrac|frac|tfrac|sqrt|int|sum|lim|overrightarrow|vv|vecto|vec|widehat|goc|overline|bar|heva|hoac|mathbb)\b(?:\[[^\]]*\])?(?:_\{[^}]*\}|_[a-zA-Z0-9])?(?:\^\{[^}]*\}|\^[a-zA-Z0-9])?(?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}){1,2}/g;
    text = text.replace(bareCmdRe, (m) => {
      stats.bareLatex++;
      return holdMath('$', m, '$');
    });

    // 5. Auto-convert Unicode superscript/subscript expressions pasted from Word/PDF outside $...$
    // e.g. x³ - 3x² + 2, log₂(x-1), 2ˣ⁻¹ = 8, u₁ + u₂ = 5
    const uniExprRe = /(?:(?:\b(?:log|ln|sin|cos|tan|cot)\s*[₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹]+|\b[a-zA-Z0-9\)]+[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣʸⁱᵏ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₙₖᵢⱼ]+)(?:\s*[+\-−=<>≤≥≠±×·/]\s*[a-zA-Z0-9().,⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣʸⁱᵏ₀₁₂₃₄₅₆₇₈₉]+)*)/g;
    text = text.replace(uniExprRe, (m) => {
      // Skip Vietnamese ordinal/date edge cases
      if (/^[0-9]+$/.test(m)) return m;
      stats.unicodeMath++;
      return holdMath('$', m, '$');
    });

    // Auto-convert standalone √(...) or √2 outside math
    text = text.replace(/√\s*\(([^()]+)\)|√\s*([a-zA-Z0-9]+)/g, (m) => {
      stats.unicodeMath++;
      return holdMath('$', m, '$');
    });

    // Auto-convert standalone Unicode math symbols outside math (≤, ≥, ≠, ∞, ±, ℝ, ∀, ∃, ∈, ⊥, ∥, ⇒, ⇔, π, Δ, °)
    const standaloneSymRe = /([≤≥≠±∞∀∃∈∉⊂∩∪⇒⇔⊥∥ℝℤℕℚℂπΔΩαβγφθωλ]+)/g;
    text = text.replace(standaloneSymRe, (m) => {
      stats.unicodeMath++;
      return holdMath('$', m, '$');
    });

    // 6. Restore protected math segments
    text = text.replace(/\uE100(\d+)\uE101/g, (_, idx) => mathTokens[Number(idx)] || '');

    // Clean excessive blank lines
    text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    stats.totalFixed = stats.invisibleChars + stats.unicodeMath + stats.vnMacros + stats.bareLatex + stats.unbalancedDelims + stats.texWrappersCleaned;
    return { text, stats };
  }

  /**
   * Render một chuỗi toán bằng KaTeX chính thức (kèm macro Toán Việt Nam)
   */
  function renderTex(tex, displayMode) {
    const cleanTex = normalizeTex(tex);
    if (global.katex && typeof global.katex.renderToString === 'function') {
      try {
        return global.katex.renderToString(cleanTex, {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: false,
          trust: false,
          macros: Object.assign({}, VN_MACROS),
        });
      } catch (_) {
        // fallback below
      }
    }
    return `<span class="toanthi-katex-fallback">${escHtml(cleanTex)}</span>`;
  }

  /**
   * Render văn bản chứa hỗn hợp tiếng Việt & công thức sang HTML KaTeX
   */
  function renderToHTML(raw) {
    const input = String(raw ?? '');
    const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(input)) !== null) {
      if (m.index > last) out += escHtml(input.slice(last, m.index));
      const displayTex = m[1] ?? m[2];
      const inlineTex = m[3] ?? m[4];
      out += renderTex(displayTex !== undefined ? displayTex : inlineTex, displayTex !== undefined);
      last = re.lastIndex;
    }
    if (last < input.length) out += escHtml(input.slice(last));
    return out;
  }

  /**
   * Kiểm tra tự động toàn bộ công thức trong văn bản bằng KaTeX strict error check
   */
  function validate(raw) {
    const input = String(raw ?? '');
    const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;
    let formulaCount = 0;
    const errors = [];
    let m;
    while ((m = re.exec(input)) !== null) {
      formulaCount++;
      const displayTex = m[1] ?? m[2];
      const tex = normalizeTex(displayTex !== undefined ? displayTex : (m[3] ?? m[4]));
      if (global.katex && typeof global.katex.renderToString === 'function') {
        try {
          global.katex.renderToString(tex, {
            displayMode: displayTex !== undefined,
            throwOnError: true,
            strict: false,
            trust: false,
            macros: Object.assign({}, VN_MACROS),
          });
        } catch (err) {
          errors.push({ tex, message: err && err.message ? err.message : String(err) });
        }
      }
    }
    return { formulaCount, errorCount: errors.length, errors };
  }

  /* ==================== BROWSER-NATIVE .DOCX + OMML TO LATEX ==================== */

  function readUint16LE(view, off) { return view.getUint16(off, true); }
  function readUint32LE(view, off) { return view.getUint32(off, true); }

  async function inflateRawBytes(bytes) {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    throw new Error('Trình duyệt không hỗ trợ DecompressionStream để giải nén .docx');
  }

  async function readZipEntries(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const u8 = new Uint8Array(arrayBuffer);
    // Locate EOCD signature 0x06054b50 from end
    let eocd = -1;
    const minOff = Math.max(0, u8.length - 65557);
    for (let i = u8.length - 22; i >= minOff; i--) {
      if (readUint32LE(view, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd === -1) throw new Error('Tệp .docx không hợp lệ (không tìm thấy cấu trúc ZIP).');

    const cdCount = readUint16LE(view, eocd + 10);
    const cdOffset = readUint32LE(view, eocd + 16);
    const dec = new TextDecoder('utf-8');
    const entries = new Map();

    let ptr = cdOffset;
    for (let k = 0; k < cdCount && ptr + 46 <= u8.length; k++) {
      if (readUint32LE(view, ptr) !== 0x02014b50) break;
      const method = readUint16LE(view, ptr + 10);
      const compSize = readUint32LE(view, ptr + 20);
      const nameLen = readUint16LE(view, ptr + 28);
      const extraLen = readUint16LE(view, ptr + 30);
      const commentLen = readUint16LE(view, ptr + 32);
      const localOff = readUint32LE(view, ptr + 42);
      const name = dec.decode(u8.subarray(ptr + 46, ptr + 46 + nameLen));
      entries.set(name, { name, method, compSize, localOff });
      ptr += 46 + nameLen + extraLen + commentLen;
    }

    async function getText(name) {
      const ent = entries.get(name);
      if (!ent) return null;
      const lo = ent.localOff;
      if (readUint32LE(view, lo) !== 0x04034b50) return null;
      const lNameLen = readUint16LE(view, lo + 26);
      const lExtraLen = readUint16LE(view, lo + 28);
      const dataStart = lo + 30 + lNameLen + lExtraLen;
      const compBytes = u8.subarray(dataStart, dataStart + ent.compSize);
      const rawBytes = ent.method === 0 ? compBytes : ent.method === 8 ? await inflateRawBytes(compBytes) : compBytes;
      return dec.decode(rawBytes);
    }

    return { entries, getText };
  }

  function childByLocalName(el, name) {
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType === 1 && c.localName === name) return c;
    }
    return null;
  }

  function childrenByLocalName(el, name) {
    const out = [];
    for (let i = 0; i < el.childNodes.length; i++) {
      const c = el.childNodes[i];
      if (c.nodeType === 1 && c.localName === name) out.push(c);
    }
    return out;
  }

  function getAttrVal(el, attrName) {
    if (!el || !el.attributes) return '';
    for (let i = 0; i < el.attributes.length; i++) {
      const a = el.attributes[i];
      if (a.localName === attrName || a.name === attrName) return a.value;
    }
    return '';
  }

  function ommlToLatex(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';

    const tag = node.localName;
    const allChildren = () => {
      let s = '';
      for (let i = 0; i < node.childNodes.length; i++) s += ommlToLatex(node.childNodes[i]);
      return s;
    };

    switch (tag) {
      case 'oMathPara':
      case 'oMath':
      case 'e':
      case 'num':
      case 'den':
      case 'sup':
      case 'sub':
      case 'deg':
      case 'lim':
      case 'fName':
        return allChildren();

      case 'r': {
        const t = childByLocalName(node, 't');
        return t ? (t.textContent || '') : allChildren();
      }
      case 't':
        return node.textContent || '';

      case 'f': {
        const num = ommlToLatex(childByLocalName(node, 'num')).trim();
        const den = ommlToLatex(childByLocalName(node, 'den')).trim();
        return `\\dfrac{${num}}{${den}}`;
      }

      case 'sSup': {
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        const sup = ommlToLatex(childByLocalName(node, 'sup')).trim();
        const base = e.length > 1 && !/^\\/.test(e) && !/^\(.*\)$/.test(e) ? `{${e}}` : e;
        return `${base}^{${sup}}`;
      }

      case 'sSub': {
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        const sub = ommlToLatex(childByLocalName(node, 'sub')).trim();
        const base = e.length > 1 && !/^\\/.test(e) ? `{${e}}` : e;
        return `${base}_{${sub}}`;
      }

      case 'sSubSup': {
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        const sub = ommlToLatex(childByLocalName(node, 'sub')).trim();
        const sup = ommlToLatex(childByLocalName(node, 'sup')).trim();
        return `${e}_{${sub}}^{${sup}}`;
      }

      case 'rad': {
        const deg = ommlToLatex(childByLocalName(node, 'deg')).trim();
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
      }

      case 'nary': {
        const pr = childByLocalName(node, 'naryPr');
        const chrEl = pr ? childByLocalName(pr, 'chr') : null;
        const chr = getAttrVal(chrEl, 'val') || '∫';
        const opMap = { '∫': '\\int', '∬': '\\iint', '∑': '\\sum', '∏': '\\prod', '⋃': '\\bigcup', '⋂': '\\bigcap' };
        const op = opMap[chr] || '\\int';
        const sub = ommlToLatex(childByLocalName(node, 'sub')).trim();
        const sup = ommlToLatex(childByLocalName(node, 'sup')).trim();
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        return `${op}${sub ? `_{${sub}}` : ''}${sup ? `^{${sup}}` : ''} ${e}`;
      }

      case 'd': {
        const pr = childByLocalName(node, 'dPr');
        const beg = getAttrVal(pr ? childByLocalName(pr, 'begChr') : null, 'val') || '(';
        const end = getAttrVal(pr ? childByLocalName(pr, 'endChr') : null, 'val') || ')';
        const sep = getAttrVal(pr ? childByLocalName(pr, 'sepChr') : null, 'val') || ',';
        const es = childrenByLocalName(node, 'e').map((c) => ommlToLatex(c).trim());
        const mapDelim = (ch, fallback) => {
          if (ch === '{') return '\\{';
          if (ch === '}') return '\\}';
          if (ch === '') return '.';
          return ch || fallback;
        };
        // Detect cases / system of equations: begChr="{" and empty endChr
        if (beg === '{' && (!end || end === ' ') && es.length === 1 && /\\begin\{(matrix|aligned)\}/.test(es[0])) {
          return es[0].replace(/\\begin\{(matrix|aligned)\}/, '\\begin{cases}').replace(/\\end\{(matrix|aligned)\}/, '\\end{cases}');
        }
        return `\\left${mapDelim(beg, '(')}${es.join(`${sep} `)}\\right${mapDelim(end, ')')}`;
      }

      case 'acc': {
        const pr = childByLocalName(node, 'accPr');
        const chr = getAttrVal(pr ? childByLocalName(pr, 'chr') : null, 'val') || '';
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        if (chr === '\u20D7' || chr === '→' || chr === '\u2192') return e.length > 1 ? `\\overrightarrow{${e}}` : `\\vec{${e}}`;
        if (chr === '\u0302' || chr === '^' || chr === 'ˆ') return `\\widehat{${e}}`;
        if (chr === '\u0304' || chr === '\u0305' || chr === '¯') return `\\overline{${e}}`;
        if (chr === '\u0303' || chr === '~') return `\\tilde{${e}}`;
        return e.length > 1 ? `\\overrightarrow{${e}}` : `\\widehat{${e}}`;
      }

      case 'bar': {
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        return `\\overline{${e}}`;
      }

      case 'func': {
        const fn = ommlToLatex(childByLocalName(node, 'fName')).trim();
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        const known = /^(sin|cos|tan|cot|log|ln|lim|max|min|det|arcsin|arccos|arctan)$/;
        const cmd = known.test(fn) ? `\\${fn}` : fn;
        return `${cmd} ${e}`;
      }

      case 'limLow': {
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        const lim = ommlToLatex(childByLocalName(node, 'lim')).trim();
        if (/^\\?lim$/.test(e)) return `\\lim_{${lim}}`;
        return `\\underset{${lim}}{${e}}`;
      }

      case 'limUpp': {
        const e = ommlToLatex(childByLocalName(node, 'e')).trim();
        const lim = ommlToLatex(childByLocalName(node, 'lim')).trim();
        return `\\overset{${lim}}{${e}}`;
      }

      case 'm': {
        const rows = childrenByLocalName(node, 'mr').map((mr) =>
          childrenByLocalName(mr, 'e').map((cell) => ommlToLatex(cell).trim()).join(' & ')
        );
        return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`;
      }

      case 'eqArr': {
        const rows = childrenByLocalName(node, 'e').map((r) => ommlToLatex(r).trim());
        return `\\begin{aligned}${rows.join(' \\\\ ')}\\end{aligned}`;
      }

      case 'fPr':
      case 'rPr':
      case 'radPr':
      case 'naryPr':
      case 'dPr':
      case 'accPr':
      case 'barPr':
      case 'sSupPr':
      case 'sSubPr':
      case 'sSubSupPr':
      case 'funcPr':
      case 'ctrlPr':
      case 'mPr':
        return '';

      default:
        return allChildren();
    }
  }

  async function extractDocx(fileOrBuffer) {
    const ab = fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer
      : typeof fileOrBuffer.arrayBuffer === 'function'
        ? await fileOrBuffer.arrayBuffer()
        : fileOrBuffer.buffer;

    const { entries, getText } = await readZipEntries(ab);
    const xmlStr = await getText('word/document.xml');
    if (!xmlStr) throw new Error('Không tìm thấy nội dung word/document.xml trong tệp .docx.');

    // Check for legacy MathType binary OLE embeddings
    let hasOleMathType = false;
    for (const name of entries.keys()) {
      if (/^word\/embeddings\/oleObject/i.test(name)) { hasOleMathType = true; break; }
    }
    if (/Equation\.DSMT|MathType/i.test(xmlStr)) hasOleMathType = true;

    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const paras = doc.getElementsByTagNameNS('*', 'p');

    let ommlCount = 0;
    const outLines = [];

    for (let i = 0; i < paras.length; i++) {
      const p = paras[i];
      let line = '';
      for (let j = 0; j < p.childNodes.length; j++) {
        const ch = p.childNodes[j];
        if (ch.nodeType !== 1) continue;
        if (ch.localName === 'oMathPara') {
          const tex = normalizeTex(ommlToLatex(ch));
          if (tex) { line += ` $$${tex}$$ `; ommlCount++; }
        } else if (ch.localName === 'oMath') {
          const tex = normalizeTex(ommlToLatex(ch));
          if (tex) { line += ` $${tex}$ `; ommlCount++; }
        } else if (ch.localName === 'r') {
          const rPr = childByLocalName(ch, 'rPr');
          const vAlign = rPr ? getAttrVal(childByLocalName(rPr, 'vertAlign'), 'val') : '';
          let runText = '';
          for (let k = 0; k < ch.childNodes.length; k++) {
            const rc = ch.childNodes[k];
            if (rc.nodeType !== 1) continue;
            if (rc.localName === 't') runText += rc.textContent || '';
            else if (rc.localName === 'tab') runText += '  ';
            else if (rc.localName === 'br') runText += '\n';
          }
          if (runText) {
            if (vAlign === 'superscript' && runText.trim().length <= 12) {
              line += `$^{${runText.trim()}}$`;
            } else if (vAlign === 'subscript' && runText.trim().length <= 12) {
              line += `$_{${runText.trim()}}$`;
            } else {
              line += runText;
            }
          }
        } else if (ch.localName === 'hyperlink') {
          const ts = ch.getElementsByTagNameNS('*', 't');
          for (let k = 0; k < ts.length; k++) line += ts[k].textContent || '';
        }
      }
      // Merge adjacent $x$$^{2}$ -> $x^{2}$
      line = line.replace(/\$\s*\$/g, '').replace(/[ \t]{2,}/g, ' ').trim();
      if (line) outLines.push(line);
    }

    const joined = outLines.join('\n');
    const sanitized = sanitizeText(joined);
    return {
      text: sanitized.text,
      stats: sanitized.stats,
      ommlCount,
      hasOleMathType,
    };
  }

  /* ==================== AUTO-LOAD KATEX & DOM RENDERER ==================== */

  function ensureKaTeXLoaded(callback) {
    if (global.katex && typeof global.katex.renderToString === 'function') {
      if (callback) callback();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      if (typeof document === 'undefined') { resolve(); return; }
      if (!document.querySelector('link[href*="katex"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = KATEX_CSS;
        link.crossOrigin = 'anonymous';
        document.head.appendChild(link);
      }
      const existingScript = document.querySelector('script[src*="katex"]');
      if (existingScript) {
        existingScript.addEventListener('load', () => { if (callback) callback(); resolve(); });
        return;
      }
      const script = document.createElement('script');
      script.src = KATEX_JS;
      script.crossOrigin = 'anonymous';
      script.onload = () => { if (callback) callback(); resolve(); };
      script.onerror = () => { if (callback) callback(); resolve(); };
      document.head.appendChild(script);
    });
  }

  function renderElement(rootEl) {
    const target = rootEl || (typeof document !== 'undefined' ? document.body : null);
    if (!target) return;
    ensureKaTeXLoaded(() => {
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const p = node.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          const tag = p.tagName;
          if (/^(SCRIPT|STYLE|TEXTAREA|INPUT|CODE|PRE|NOSCRIPT)$/.test(tag)) return NodeFilter.FILTER_REJECT;
          if (p.closest('.katex, [data-toanthi-katex="1"]')) return NodeFilter.FILTER_REJECT;
          const v = node.nodeValue || '';
          return /(\$|\\\(|\\\[)/.test(v) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      const nodes = [];
      let cur;
      while ((cur = walker.nextNode())) nodes.push(cur);
      for (const n of nodes) {
        const span = document.createElement('span');
        span.setAttribute('data-toanthi-katex', '1');
        span.innerHTML = renderToHTML(n.nodeValue);
        n.parentNode.replaceChild(span, n);
      }
    });
  }

  const api = {
    version: '1.0.0',
    MACROS: VN_MACROS,
    normalizeTex,
    sanitizeText,
    renderTex,
    renderToHTML,
    validate,
    extractDocx,
    ensureKaTeXLoaded,
    renderElement,
  };

  global.ToanThiKaTeX = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  // Auto-render when embedded with data-auto-render="true"
  if (typeof document !== 'undefined') {
    const curScript = document.currentScript;
    if (curScript && curScript.getAttribute('data-auto-render') === 'true') {
      const boot = () => renderElement(document.body);
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
      else boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
