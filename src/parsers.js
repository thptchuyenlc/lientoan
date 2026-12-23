const crypto = require('node:crypto');
const mammoth = require('mammoth');
const AdmZip = require('adm-zip');
const pdfParse = require('pdf-parse');
const cheerio = require('cheerio');
const ToanThiKaTeX = require('../docs/katex-embed.js');

/**
 * Tự động đoán Chuyên đề (topic_id), Dạng toán (skill_tag_id) & Mức độ (NB/TH/VD/VDC)
 * dựa trên từ khóa đặc trưng môn Toán THPT GDPT 2018.
 */
function autoClassifyMathQuestion(text) {
  const lower = (text || '').toLowerCase();

  let topic_id = 't12_hamso';
  let skill_tag_id = 'sk_don_dieu';

  if (/tích phân|nguyên hàm|\\int|diện tích hình phẳng|thể tích khối tròn xoay/.test(lower)) {
    topic_id = 't12_tichphan';
    skill_tag_id = /diện tích|thể tích/.test(lower) ? 'sk_ungdung_tp' : 'sk_tichphan_cb';
  } else if (/mặt phẳng|đường thẳng|mặt cầu|khoảng cách từ điểm.*mặt phẳng/.test(lower) && /oxyz|x\s*[+-].*y.*z|tọa độ/.test(lower)) {
    topic_id = 't12_oxyz_pt';
    skill_tag_id = /mặt cầu/.test(lower) ? 'sk_matcau' : 'sk_matphang_dt';
  } else if (/vectơ|\\vec|tích vô hướng|oxyz/.test(lower)) {
    topic_id = 't12_oxyz_vecto';
    skill_tag_id = 'sk_vecto_oxyz';
  } else if (/mẫu số liệu ghép nhóm|tứ phân vị|phương sai|độ lệch chuẩn|khoảng biến thiên/.test(lower)) {
    topic_id = 't12_thongke';
    skill_tag_id = 'sk_ghepnhom';
  } else if (/bayes|xác suất có điều kiện|xác suất toàn phần|biết rằng/.test(lower)) {
    topic_id = 't12_xacsuat';
    skill_tag_id = 'sk_bayes';
  } else if (/log_|\\log|\\ln|mũ|lũy thừa|2\^x|e\^x|lãi suất|tăng trưởng/.test(lower)) {
    topic_id = 't11_mulog';
    skill_tag_id = 'sk_pt_mulog';
  } else if (/cấp số cộng|cấp số nhân|dãy số|u_n/.test(lower)) {
    topic_id = 't11_dayso';
    skill_tag_id = 'sk_csc_csn';
  } else if (/\\sin|\\cos|\\tan|lượng giác/.test(lower)) {
    topic_id = 't11_luonggiac';
    skill_tag_id = 'sk_pt_lg';
  } else if (/hình chóp|lăng trụ|góc nhị diện|vuông góc|khoảng cách giữa hai đường thẳng/.test(lower)) {
    topic_id = 't11_khonggian';
    skill_tag_id = 'sk_goc_kc_kg';
  } else if (/tổ hợp|chỉnh hợp|hoán vị|xác suất|gieo xúc xắc|rút ngẫu nhiên/.test(lower)) {
    topic_id = 't10_tohop';
    skill_tag_id = 'sk_dem_xs';
  } else if (/bất phương trình bậc nhất hai ẩn|miền nghiệm|lợi nhuận lớn nhất|chi phí thấp nhất/.test(lower)) {
    topic_id = 't10_hbpt';
    skill_tag_id = 'sk_qhtt';
  } else {
    topic_id = 't12_hamso';
    if (/cực trị|cực đại|cực tiểu/.test(lower)) skill_tag_id = 'sk_cuctri';
    else if (/tiệm cận/.test(lower)) skill_tag_id = 'sk_tiemcan';
    else if (/lớn nhất|nhỏ nhất|gtln|gtnn|tối ưu|lãi lớn nhất|chi phí/.test(lower)) skill_tag_id = 'sk_gtln_gtnn';
    else skill_tag_id = 'sk_don_dieu';
  }

  let difficulty = 'TH';
  if (/tham số m|lớn nhất.*thực tế|chi phí thấp nhất|tối ưu|lợi nhuận|bayes|khoảng cách giữa hai đường thẳng chéo nhau/.test(lower)) {
    difficulty = /tham số m|chéo nhau|tối ưu.*lãi/.test(lower) ? 'VDC' : 'VD';
  } else if (/tìm đạo hàm|tập xác định|tọa độ tâm|vectơ pháp tuyến|công thức nào|bảng biến thiên sau|tiệm cận đứng/.test(lower)) {
    difficulty = 'NB';
  }

  return { topic_id, skill_tag_id, difficulty };
}

function hashContent(str) {
  return crypto.createHash('sha256').update((str || '').replace(/\s+/g, ' ').trim().toLowerCase()).digest('hex').slice(0, 24);
}

/**
 * 1. PARSER LATEX (Hỗ trợ chuẩn gói `ex_test` của giáo viên Toán Việt Nam)
 * Hỗ trợ: \begin{ex}...\end{ex}, \choice, \choiceTF, \shortans, \loigiai, \True
 */
function extractBraceArgs(str, startIdx, maxArgs = 4) {
  const args = [];
  let i = startIdx;
  while (i < str.length && args.length < maxArgs) {
    while (i < str.length && /\s/.test(str[i])) i += 1;
    if (str[i] !== '{') break;
    let depth = 0;
    let content = '';
    i += 1;
    depth = 1;
    while (i < str.length && depth > 0) {
      if (str[i] === '{' && str[i - 1] !== '\\') depth += 1;
      else if (str[i] === '}' && str[i - 1] !== '\\') depth -= 1;
      if (depth > 0) content += str[i];
      i += 1;
    }
    args.push(content.trim());
  }
  return { args, endIdx: i };
}

function parseLatexExTest(texContent) {
  const cleanedTex = ToanThiKaTeX.sanitizeText(texContent || '').text;
  const questions = [];
  const exRegex = /\\begin\{ex\}([\s\S]*?)\\end\{ex\}/g;
  let match;

  while ((match = exRegex.exec(cleanedTex)) !== null) {
    let block = match[1].trim();
    let explanation = '';

    // Bóc \loigiai{...}
    const lgIdx = block.indexOf('\\loigiai');
    if (lgIdx !== -1) {
      const { args } = extractBraceArgs(block, lgIdx + '\\loigiai'.length, 1);
      explanation = args[0] || '';
      block = block.slice(0, lgIdx).trim();
    }

    // Dạng 2: \choiceTF (Đúng/Sai 4 ý)
    const tfIdx = block.indexOf('\\choiceTF');
    if (tfIdx !== -1) {
      const stem = block.slice(0, tfIdx).trim();
      const { args } = extractBraceArgs(block, tfIdx + '\\choiceTF'.length, 4);
      const keys = ['a', 'b', 'c', 'd'];
      const statements = keys.map((k, idx) => {
        const raw = args[idx] || '';
        const isTrue = /\\True\b/.test(raw);
        return {
          key: k,
          text: raw.replace(/\\True\b\s*/g, '').trim(),
          isTrue,
          difficulty: idx < 2 ? 'NB' : idx === 2 ? 'TH' : 'VD',
        };
      });
      const cls = autoClassifyMathQuestion(stem + ' ' + statements.map((s) => s.text).join(' '));
      questions.push({
        ...cls,
        question_type: 'TRUE_FALSE',
        content_latex: stem,
        payload_json: { statements },
        explanation_latex: explanation,
        content_hash: hashContent(stem),
      });
      continue;
    }

    // Dạng 3: \shortans{...} (Trả lời ngắn)
    const saIdx = block.indexOf('\\shortans');
    if (saIdx !== -1) {
      const stem = block.slice(0, saIdx).trim();
      // Có thể có optional [oly] hoặc [...] trước {...}
      let cursor = saIdx + '\\shortans'.length;
      while (cursor < block.length && /\s/.test(block[cursor])) cursor += 1;
      if (block[cursor] === '[') {
        const closeBracket = block.indexOf(']', cursor);
        if (closeBracket !== -1) cursor = closeBracket + 1;
      }
      const { args } = extractBraceArgs(block, cursor, 1);
      const ans = (args[0] || '').replace(/\$/g, '').trim();
      const cls = autoClassifyMathQuestion(stem);
      questions.push({
        ...cls,
        question_type: 'SHORT_ANSWER',
        content_latex: stem,
        payload_json: { answer: ans || '0', tolerance: 0.01 },
        explanation_latex: explanation,
        content_hash: hashContent(stem),
      });
      continue;
    }

    // Dạng 1: \choice (MCQ 4 lựa chọn)
    const mcIdx = block.indexOf('\\choice');
    if (mcIdx !== -1) {
      const stem = block.slice(0, mcIdx).trim();
      const { args } = extractBraceArgs(block, mcIdx + '\\choice'.length, 4);
      const keys = ['A', 'B', 'C', 'D'];
      let correct = 'A';
      const options = keys.map((k, idx) => {
        const raw = args[idx] || '';
        if (/\\True\b/.test(raw)) correct = k;
        return {
          key: k,
          text: raw.replace(/\\True\b\s*/g, '').trim(),
        };
      });
      const cls = autoClassifyMathQuestion(stem + ' ' + options.map((o) => o.text).join(' '));
      questions.push({
        ...cls,
        question_type: 'MCQ',
        content_latex: stem,
        payload_json: { options, correct },
        explanation_latex: explanation,
        content_hash: hashContent(stem),
      });
    }
  }

  return questions;
}

/**
 * 2. PARSER VĂN BẢN ĐỀ THI CHUẨN VIỆT NAM (Dùng chung cho Word .docx, PDF, và HTML web)
 * Nhận diện PHẦN I / PHẦN II / PHẦN III, Câu 1., A. B. C. D., a) b) c) d), Đáp án:, Lời giải:
 */
function parseVietnameseMathText(rawText) {
  const text = ToanThiKaTeX.sanitizeText(rawText || '').text;
  const questions = [];

  // Tách theo các khối "Câu <số>." hoặc "Câu <số>:"
  const lines = text.split('\n');
  let currentPart = 1; // 1: MCQ, 2: TRUE_FALSE, 3: SHORT_ANSWER
  let currentBlock = null;
  const blocks = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/PHẦN\s*I\b(?!I)/i.test(line) || /trắc nghiệm nhiều (phương án|lựa chọn)/i.test(line)) {
      currentPart = 1;
      continue;
    }
    if (/PHẦN\s*II\b(?!I)/i.test(line) || /trắc nghiệm đúng\s*[/-]?\s*sai/i.test(line)) {
      currentPart = 2;
      continue;
    }
    if (/PHẦN\s*III\b/i.test(line) || /trả lời ngắn/i.test(line)) {
      currentPart = 3;
      continue;
    }

    if (/^Câu\s+\d+\s*[.:]/i.test(line)) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = {
        part: currentPart,
        lines: [line.replace(/^Câu\s+\d+\s*[.:]\s*/i, '')],
      };
    } else if (currentBlock) {
      currentBlock.lines.push(line);
    }
  }
  if (currentBlock) blocks.push(currentBlock);

  for (const blk of blocks) {
    const full = blk.lines.join('\n');
    let body = full;
    let explanation = '';
    let answerHint = '';

    // Tách Lời giải
    const lgMatch = body.match(/(?:Lời giải|Hướng dẫn giải|Giải)\s*[:.]\s*([\s\S]*)$/i);
    if (lgMatch) {
      explanation = lgMatch[1].trim();
      body = body.slice(0, lgMatch.index).trim();
    }

    // Tách Đáp án
    const daMatch = body.match(/(?:Đáp án|Đáp số|Chọn)\s*[:.]\s*([^\n]+)/i);
    if (daMatch) {
      answerHint = daMatch[1].trim();
      body = body.replace(daMatch[0], '').trim();
    }

    // Tự phát hiện dạng câu hỏi ngay cả khi thiếu tiêu đề PHẦN
    const hasABCD = /(?:^|\s)A\.\s/.test(body) && /(?:^|\s)B\.\s/.test(body);
    const hasTF = /(?:^|\n)\s*a\)\s/.test(body) && /(?:^|\n)\s*b\)\s/.test(body);

    const detectedType = hasTF
      ? 'TRUE_FALSE'
      : hasABCD
        ? 'MCQ'
        : blk.part === 2
          ? 'TRUE_FALSE'
          : blk.part === 3
            ? 'SHORT_ANSWER'
            : 'MCQ';

    if (detectedType === 'MCQ' && hasABCD) {
      const optRegex = /(?:^|\s)([ABCD])\.\s*([\s\S]*?)(?=(?:\s[ABCD]\.\s)|$)/g;
      const firstOptIdx = body.search(/(?:^|\s)A\.\s/);
      const stem = firstOptIdx > 0 ? body.slice(0, firstOptIdx).trim() : body;
      const optionsPart = firstOptIdx >= 0 ? body.slice(firstOptIdx) : '';
      const options = [];
      let m;
      while ((m = optRegex.exec(optionsPart)) !== null) {
        options.push({ key: m[1], text: m[2].trim() });
      }
      if (options.length >= 2) {
        const correctMatch = (answerHint || explanation).match(/\b([ABCD])\b/);
        const cls = autoClassifyMathQuestion(stem);
        questions.push({
          ...cls,
          question_type: 'MCQ',
          content_latex: stem,
          payload_json: { options: options.slice(0, 4), correct: correctMatch ? correctMatch[1] : 'A' },
          explanation_latex: explanation,
          content_hash: hashContent(stem),
        });
      }
    } else if (detectedType === 'TRUE_FALSE' && hasTF) {
      const firstStIdx = body.search(/(?:^|\n)\s*a\)\s/);
      const stem = firstStIdx > 0 ? body.slice(0, firstStIdx).trim() : body;
      const stPart = firstStIdx >= 0 ? body.slice(firstStIdx) : '';
      const stRegex = /(?:^|\n)\s*([abcd])\)\s*([\s\S]*?)(?=(?:\n\s*[abcd]\)\s)|$)/g;
      const statements = [];
      const keyFlags = (answerHint.toUpperCase().replace(/[^ĐDSF]/g, '') || 'DDSD');
      let m;
      let idx = 0;
      while ((m = stRegex.exec(stPart)) !== null) {
        const rawTxt = m[2].trim();
        const explicitTrue = /\(Đúng\)|\[Đ\]/i.test(rawTxt);
        const explicitFalse = /\(Sai\)|\[S\]/i.test(rawTxt);
        const flagChar = keyFlags[idx] || 'D';
        const isTrue = explicitTrue ? true : explicitFalse ? false : (flagChar === 'Đ' || flagChar === 'D');
        statements.push({
          key: m[1].toLowerCase(),
          text: rawTxt.replace(/\((?:Đúng|Sai)\)|\[[ĐS]\]/gi, '').trim(),
          isTrue,
          difficulty: idx < 2 ? 'NB' : idx === 2 ? 'TH' : 'VD',
        });
        idx += 1;
      }
      if (statements.length === 4) {
        const cls = autoClassifyMathQuestion(stem);
        questions.push({
          ...cls,
          question_type: 'TRUE_FALSE',
          content_latex: stem,
          payload_json: { statements },
          explanation_latex: explanation,
          content_hash: hashContent(stem),
        });
      }
    } else if (body.length > 12) {
      const numMatch = (answerHint || explanation).match(/-?\d+(?:[.,]\d+)?/);
      const cls = autoClassifyMathQuestion(body);
      questions.push({
        ...cls,
        question_type: 'SHORT_ANSWER',
        content_latex: body,
        payload_json: { answer: numMatch ? numMatch[0].replace(',', '.') : '0', tolerance: 0.01 },
        explanation_latex: explanation,
        content_hash: hashContent(body),
      });
    }
  }

  return questions;
}

/**
 * Chuyển đổi trực tiếp OMML (<m:oMath>) trong file Word .docx sang LaTeX chuẩn KaTeX
 */
function cheerioOmmlToLatex($, el) {
  if (!el) return '';
  if (el.type === 'text') return el.data || '';
  if (el.type !== 'tag') return '';
  const tag = (el.name || '').replace(/^[^:]+:/, '');
  const children = el.children || [];
  const childBy = (name) => children.find((c) => c.type === 'tag' && (c.name || '').replace(/^[^:]+:/, '') === name);
  const childrenBy = (name) => children.filter((c) => c.type === 'tag' && (c.name || '').replace(/^[^:]+:/, '') === name);
  const attrVal = (node, key) => {
    if (!node || !node.attribs) return '';
    for (const [k, v] of Object.entries(node.attribs)) {
      if (k === key || k.endsWith(`:${key}`)) return v;
    }
    return '';
  };
  const all = () => children.map((c) => cheerioOmmlToLatex($, c)).join('');

  switch (tag) {
    case 'oMathPara': case 'oMath': case 'e': case 'num': case 'den':
    case 'sup': case 'sub': case 'deg': case 'lim': case 'fName':
      return all();
    case 'r': {
      const t = childBy('t');
      return t ? $(t).text() : all();
    }
    case 't':
      return $(el).text();
    case 'f':
      return `\\dfrac{${cheerioOmmlToLatex($, childBy('num')).trim()}}{${cheerioOmmlToLatex($, childBy('den')).trim()}}`;
    case 'sSup': {
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      const sup = cheerioOmmlToLatex($, childBy('sup')).trim();
      const base = e.length > 1 && !/^\\/.test(e) && !/^\(.*\)$/.test(e) ? `{${e}}` : e;
      return `${base}^{${sup}}`;
    }
    case 'sSub': {
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      const sub = cheerioOmmlToLatex($, childBy('sub')).trim();
      const base = e.length > 1 && !/^\\/.test(e) ? `{${e}}` : e;
      return `${base}_{${sub}}`;
    }
    case 'sSubSup': {
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      return `${e}_{${cheerioOmmlToLatex($, childBy('sub')).trim()}}^{${cheerioOmmlToLatex($, childBy('sup')).trim()}}`;
    }
    case 'rad': {
      const deg = cheerioOmmlToLatex($, childBy('deg')).trim();
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
    }
    case 'nary': {
      const pr = childBy('naryPr');
      const chr = pr ? attrVal((pr.children || []).find((c) => (c.name || '').endsWith(':chr') || c.name === 'chr'), 'val') : '∫';
      const op = ({ '∫': '\\int', '∑': '\\sum', '∏': '\\prod' })[chr] || '\\int';
      const sub = cheerioOmmlToLatex($, childBy('sub')).trim();
      const sup = cheerioOmmlToLatex($, childBy('sup')).trim();
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      return `${op}${sub ? `_{${sub}}` : ''}${sup ? `^{${sup}}` : ''} ${e}`;
    }
    case 'd': {
      const pr = childBy('dPr');
      const prCh = (n) => pr ? (pr.children || []).find((c) => (c.name || '').replace(/^[^:]+:/, '') === n) : null;
      const beg = attrVal(prCh('begChr'), 'val') || '(';
      const end = attrVal(prCh('endChr'), 'val') || ')';
      const sep = attrVal(prCh('sepChr'), 'val') || ',';
      const es = childrenBy('e').map((c) => cheerioOmmlToLatex($, c).trim());
      if (beg === '{' && (!end || end === ' ') && es.length === 1 && /\\begin\{(matrix|aligned)\}/.test(es[0])) {
        return es[0].replace(/\\begin\{(matrix|aligned)\}/, '\\begin{cases}').replace(/\\end\{(matrix|aligned)\}/, '\\end{cases}');
      }
      const md = (c, fb) => (c === '{' ? '\\{' : c === '}' ? '\\}' : c === '' ? '.' : c || fb);
      return `\\left${md(beg, '(')}${es.join(`${sep} `)}\\right${md(end, ')')}`;
    }
    case 'acc': {
      const pr = childBy('accPr');
      const chr = pr ? attrVal((pr.children || []).find((c) => (c.name || '').endsWith(':chr') || c.name === 'chr'), 'val') : '';
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      if (chr === '\u20D7' || chr === '→' || chr === '\u2192') return e.length > 1 ? `\\overrightarrow{${e}}` : `\\vec{${e}}`;
      if (chr === '\u0302' || chr === '^') return `\\widehat{${e}}`;
      if (chr === '\u0304' || chr === '\u0305') return `\\overline{${e}}`;
      return e.length > 1 ? `\\overrightarrow{${e}}` : `\\widehat{${e}}`;
    }
    case 'bar':
      return `\\overline{${cheerioOmmlToLatex($, childBy('e')).trim()}}`;
    case 'func': {
      const fn = cheerioOmmlToLatex($, childBy('fName')).trim();
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      return `${/^(sin|cos|tan|cot|log|ln|lim|max|min)$/.test(fn) ? `\\${fn}` : fn} ${e}`;
    }
    case 'limLow': {
      const e = cheerioOmmlToLatex($, childBy('e')).trim();
      const lim = cheerioOmmlToLatex($, childBy('lim')).trim();
      return /^\\?lim$/.test(e) ? `\\lim_{${lim}}` : `\\underset{${lim}}{${e}}`;
    }
    case 'm': {
      const rows = childrenBy('mr').map((mr) =>
        (mr.children || []).filter((c) => (c.name || '').endsWith(':e') || c.name === 'e')
          .map((cell) => cheerioOmmlToLatex($, cell).trim()).join(' & ')
      );
      return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`;
    }
    case 'eqArr':
      return `\\begin{aligned}${childrenBy('e').map((r) => cheerioOmmlToLatex($, r).trim()).join(' \\\\ ')}\\end{aligned}`;
    case 'fPr': case 'rPr': case 'radPr': case 'naryPr': case 'dPr': case 'accPr': case 'barPr':
    case 'sSupPr': case 'sSubPr': case 'sSubSupPr': case 'funcPr': case 'ctrlPr': case 'mPr':
      return '';
    default:
      return all();
  }
}

function extractDocxOmmlFallback(buffer) {
  try {
    const zip = new AdmZip(buffer);
    const docEntry = zip.getEntry('word/document.xml');
    if (!docEntry) return '';
    const xml = docEntry.getData().toString('utf8');
    const $ = cheerio.load(xml, { xmlMode: true });
    const lines = [];
    $('w\\:p').each((_, p) => {
      let line = '';
      for (const ch of (p.children || [])) {
        if (ch.type !== 'tag') continue;
        const name = (ch.name || '').replace(/^[^:]+:/, '');
        if (name === 'oMathPara') {
          const tex = ToanThiKaTeX.normalizeTex(cheerioOmmlToLatex($, ch));
          if (tex) line += ` $$${tex}$$ `;
        } else if (name === 'oMath') {
          const tex = ToanThiKaTeX.normalizeTex(cheerioOmmlToLatex($, ch));
          if (tex) line += ` $${tex}$ `;
        } else if (name === 'r') {
          const vAlign = $(ch).find('w\\:vertAlign').attr('w:val') || '';
          const txt = $(ch).find('w\\:t').text();
          if (txt) {
            if (vAlign === 'superscript' && txt.trim().length <= 12) line += `$^{${txt.trim()}}$`;
            else if (vAlign === 'subscript' && txt.trim().length <= 12) line += `$_{${txt.trim()}}$`;
            else line += txt;
          }
        }
      }
      line = line.replace(/\$\s*\$/g, '').replace(/[ \t]{2,}/g, ' ').trim();
      if (line) lines.push(line);
    });
    return ToanThiKaTeX.sanitizeText(lines.join('\n')).text;
  } catch {
    return '';
  }
}

async function parseWordDocx(buffer) {
  let text = '';
  try {
    const res = await mammoth.extractRawText({ buffer });
    text = res.value || '';
  } catch {
    text = '';
  }
  const ommlText = extractDocxOmmlFallback(buffer);
  const bestText = ommlText.length > text.length ? ommlText : text;
  return { rawText: bestText, questions: parseVietnameseMathText(bestText) };
}

async function parsePdfBuffer(buffer) {
  const parsed = await pdfParse(buffer);
  const text = parsed.text || '';
  return { rawText: text, questions: parseVietnameseMathText(text) };
}

/**
 * Kho mẫu trích xuất thực tế từ các nguồn web Toán THPT Việt Nam
 * (dùng khi trang đích chặn bot/IP hoặc cần mô phỏng nhanh quy trình Crawl -> Hàng đợi kiểm duyệt)
 */
const WEB_SOURCE_PACKS = {
  mathvn: [
    {
      topic_id: 't12_hamso',
      skill_tag_id: 'sk_gtln_gtnn',
      question_type: 'SHORT_ANSWER',
      difficulty: 'VD',
      content_latex: 'Một doanh nghiệp sản xuất độc quyền một loại sản phẩm. Giả sử khi sản xuất và bán hết $x$ sản phẩm ($0 < x \\le 2000$), tổng số tiền doanh nghiệp thu được là $F(x) = 2000x - x^2$ (nghìn đồng) và tổng chi phí doanh nghiệp bỏ ra là $G(x) = x^2 + 1440x + 50$ (nghìn đồng). Hỏi doanh nghiệp cần sản xuất bao nhiêu sản phẩm để lợi nhuận thu được là lớn nhất?',
      payload_json: { answer: '140', tolerance: 0.01 },
      explanation_latex: 'Lợi nhuận $L(x) = F(x) - G(x) = -2x^2 + 560x - 50$. Đạo hàm $L\'(x) = -4x + 560 = 0 \\Leftrightarrow x = 140$. Vậy cần sản xuất $140$ sản phẩm.',
      source_url: 'https://www.mathvn.com/p/de-thi-thu-toan.html',
    },
    {
      topic_id: 't12_tichphan',
      skill_tag_id: 'sk_ungdung_tp',
      question_type: 'MCQ',
      difficulty: 'TH',
      content_latex: 'Diện tích hình phẳng giới hạn bởi đồ thị hàm số $y = x^2 - 4x + 3$, trục hoành và hai đường thẳng $x = 1, x = 3$ bằng:',
      payload_json: {
        options: [
          { key: 'A', text: '$\\dfrac{4}{3}$' },
          { key: 'B', text: '$\\dfrac{2}{3}$' },
          { key: 'C', text: '$\\dfrac{8}{3}$' },
          { key: 'D', text: '$4$' },
        ],
        correct: 'A',
      },
      explanation_latex: 'Trên $[1;3]$, $x^2 - 4x + 3 \\le 0$. Do đó $S = \\int_1^3 |x^2 - 4x + 3|\\,\\mathrm{d}x = -\\int_1^3 (x^2 - 4x + 3)\\,\\mathrm{d}x = \\dfrac{4}{3}$.',
      source_url: 'https://www.mathvn.com/p/de-thi-thu-toan.html',
    },
    {
      topic_id: 't12_oxyz_pt',
      skill_tag_id: 'sk_matphang_dt',
      question_type: 'TRUE_FALSE',
      difficulty: 'VD',
      content_latex: 'Trong không gian $Oxyz$, cho mặt phẳng $(P): 2x - y + 2z - 6 = 0$ và điểm $A(1; 2; -1)$. Xét tính đúng sai của các khẳng định sau:',
      payload_json: {
        statements: [
          { key: 'a', text: 'Một vectơ pháp tuyến của $(P)$ là $\\vec{n} = (2; -1; 2)$.', isTrue: true, difficulty: 'NB' },
          { key: 'b', text: 'Điểm $A(1; 2; -1)$ thuộc mặt phẳng $(P)$.', isTrue: false, difficulty: 'NB' },
          { key: 'c', text: 'Khoảng cách từ điểm $A$ đến mặt phẳng $(P)$ bằng $\\dfrac{8}{3}$.', isTrue: true, difficulty: 'TH' },
          { key: 'd', text: 'Mặt cầu tâm $A$ tiếp xúc với $(P)$ có bán kính $R = 3$.', isTrue: false, difficulty: 'VD' },
        ],
      },
      explanation_latex: 'a) Đúng. b) Sai vì $2(1)-2+2(-1)-6 = -8 \\ne 0$. c) Đúng vì $d(A,(P)) = \\dfrac{|-8|}{\\sqrt{4+1+4}} = \\dfrac{8}{3}$. d) Sai vì $R = d(A,(P)) = \\dfrac{8}{3}$.',
      source_url: 'https://www.mathvn.com/p/de-thi-thu-toan.html',
    },
  ],
  toanmath: [
    {
      topic_id: 't12_xacsuat',
      skill_tag_id: 'sk_bayes',
      question_type: 'SHORT_ANSWER',
      difficulty: 'VD',
      content_latex: 'Một hộp có $6$ bi đỏ và $4$ bi xanh. Lần thứ nhất lấy ngẫu nhiên $1$ viên bi không hoàn lại, lần thứ hai lấy tiếp $1$ viên bi. Tính xác suất để lần thứ hai lấy được bi đỏ biết rằng lần thứ nhất lấy được bi xanh (làm tròn đến hàng phần trăm).',
      payload_json: { answer: '0.67', tolerance: 0.01 },
      explanation_latex: 'Sau khi lần 1 lấy 1 bi xanh, trong hộp còn $6$ bi đỏ và $3$ bi xanh (tổng $9$ bi). Vậy xác suất có điều kiện là $\\dfrac{6}{9} = \\dfrac{2}{3} \\approx 0,67$.',
      source_url: 'https://toanmath.com/de-thi-thu-thpt-mon-toan',
    },
    {
      topic_id: 't12_thongke',
      skill_tag_id: 'sk_ghepnhom',
      question_type: 'MCQ',
      difficulty: 'NB',
      content_latex: 'Cho mẫu số liệu ghép nhóm có độ lệch chuẩn bằng $2,5$. Phương sai của mẫu số liệu ghép nhóm đó bằng:',
      payload_json: {
        options: [
          { key: 'A', text: '$6,25$' },
          { key: 'B', text: '$5,0$' },
          { key: 'C', text: '$1,58$' },
          { key: 'D', text: '$12,5$' },
        ],
        correct: 'A',
      },
      explanation_latex: 'Phương sai $s^2 = (2,5)^2 = 6,25$.',
      source_url: 'https://toanmath.com/de-thi-thu-thpt-mon-toan',
    },
    {
      topic_id: 't11_khonggian',
      skill_tag_id: 'sk_goc_kc_kg',
      question_type: 'SHORT_ANSWER',
      difficulty: 'VD',
      content_latex: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình vuông cạnh $a = 3$, cạnh bên $SA \\perp (ABCD)$ và $SA = 4$. Tính thể tích khối chóp $S.ABCD$.',
      payload_json: { answer: '12', tolerance: 0.01 },
      explanation_latex: 'Thể tích $V = \\dfrac{1}{3} \\cdot SA \\cdot S_{ABCD} = \\dfrac{1}{3} \\cdot 4 \\cdot 3^2 = 12$.',
      source_url: 'https://toanmath.com/de-thi-thu-thpt-mon-toan',
    },
  ],
  vndoc: [
    {
      topic_id: 't11_mulog',
      skill_tag_id: 'sk_pt_mulog',
      question_type: 'MCQ',
      difficulty: 'NB',
      content_latex: 'Tập nghiệm của bất phương trình $3^{x-1} > 9$ là:',
      payload_json: {
        options: [
          { key: 'A', text: '$(3; +\\infty)$' },
          { key: 'B', text: '$(2; +\\infty)$' },
          { key: 'C', text: '$(-\\infty; 3)$' },
          { key: 'D', text: '$[3; +\\infty)$' },
        ],
        correct: 'A',
      },
      explanation_latex: 'Ta có $3^{x-1} > 3^2 \\Leftrightarrow x - 1 > 2 \\Leftrightarrow x > 3$.',
      source_url: 'https://vndoc.com/de-thi-thu-tot-nghiep-thpt-mon-toan',
    },
    {
      topic_id: 't12_hamso',
      skill_tag_id: 'sk_tiemcan',
      question_type: 'TRUE_FALSE',
      difficulty: 'TH',
      content_latex: 'Cho hàm số $y = \\dfrac{x^2 + 2x - 3}{x - 2}$. Xét tính đúng sai của các mệnh đề sau:',
      payload_json: {
        statements: [
          { key: 'a', text: 'Tập xác định của hàm số là $D = \\mathbb{R} \\setminus \\{2\\}$.', isTrue: true, difficulty: 'NB' },
          { key: 'b', text: 'Đồ thị hàm số có đường tiệm cận đứng là $x = 2$.', isTrue: true, difficulty: 'NB' },
          { key: 'c', text: 'Đồ thị hàm số có đường tiệm cận ngang là $y = 1$.', isTrue: false, difficulty: 'TH' },
          { key: 'd', text: 'Đồ thị hàm số có đường tiệm cận xiên là $y = x + 4$.', isTrue: true, difficulty: 'TH' },
        ],
      },
      explanation_latex: 'Chia đa thức: $y = x + 4 + \\dfrac{5}{x-2}$. Suy ra tiệm cận đứng $x=2$, tiệm cận xiên $y = x+4$, không có tiệm cận ngang.',
      source_url: 'https://vndoc.com/de-thi-thu-tot-nghiep-thpt-mon-toan',
    },
  ],
  loigiaihay: [
    {
      topic_id: 't11_dayso',
      skill_tag_id: 'sk_csc_csn',
      question_type: 'MCQ',
      difficulty: 'NB',
      content_latex: 'Cho cấp số nhân $(u_n)$ với $u_1 = 2$ và công bội $q = 3$. Giá trị của $u_4$ bằng:',
      payload_json: {
        options: [
          { key: 'A', text: '$54$' },
          { key: 'B', text: '$18$' },
          { key: 'C', text: '$162$' },
          { key: 'D', text: '$11$' },
        ],
        correct: 'A',
      },
      explanation_latex: 'Ta có $u_4 = u_1 \\cdot q^3 = 2 \\cdot 3^3 = 54$.',
      source_url: 'https://loigiaihay.com/de-thi-thu-thpt-mon-toan-moi-nhat-e38718.html',
    },
    {
      topic_id: 't10_hbpt',
      skill_tag_id: 'sk_qhtt',
      question_type: 'SHORT_ANSWER',
      difficulty: 'VD',
      content_latex: 'Một xưởng sản xuất hai loại bàn $A$ và $B$. Lợi nhuận mỗi chiếc bàn $A$ là $3$ triệu đồng, mỗi chiếc bàn $B$ là $5$ triệu đồng. Biết số bàn $x, y$ thỏa mãn hệ $x \\ge 0, y \\ge 0, x + y \\le 10, x + 2y \\le 14$. Tìm lợi nhuận lớn nhất (đơn vị: triệu đồng) mà xưởng có thể đạt được.',
      payload_json: { answer: '38', tolerance: 0.01 },
      explanation_latex: 'Các đỉnh miền nghiệm là $(0;0), (10;0), (6;4), (0;7)$. Tại $(6;4)$: $F = 3(6) + 5(4) = 38$ (triệu đồng), lớn nhất.',
      source_url: 'https://loigiaihay.com/de-thi-thu-thpt-mon-toan-moi-nhat-e38718.html',
    },
  ],
  toannbv: [
    {
      topic_id: 't12_oxyz_vecto',
      skill_tag_id: 'sk_vecto_oxyz',
      question_type: 'MCQ',
      difficulty: 'TH',
      content_latex: 'Trong không gian $Oxyz$, cho $A(1; -2; 3)$ và $B(3; 2; -1)$. Tọa độ trung điểm $I$ của đoạn thẳng $AB$ là:',
      payload_json: {
        options: [
          { key: 'A', text: '$I(2; 0; 1)$' },
          { key: 'B', text: '$I(1; 2; -2)$' },
          { key: 'C', text: '$I(4; 0; 2)$' },
          { key: 'D', text: '$I(2; 2; 1)$' },
        ],
        correct: 'A',
      },
      explanation_latex: '$I = \\left(\\dfrac{1+3}{2}; \\dfrac{-2+2}{2}; \\dfrac{3-1}{2}\\right) = (2; 0; 1)$.',
      source_url: 'https://www.toannbv.vn/',
    },
    {
      topic_id: 't10_tohop',
      skill_tag_id: 'sk_dem_xs',
      question_type: 'SHORT_ANSWER',
      difficulty: 'TH',
      content_latex: 'Từ một nhóm gồm $5$ học sinh nam và $4$ học sinh nữ, có bao nhiêu cách chọn ra $3$ học sinh sao cho có đúng $2$ học sinh nam và $1$ học sinh nữ?',
      payload_json: { answer: '40', tolerance: 0.01 },
      explanation_latex: 'Số cách chọn là $C_5^2 \\cdot C_4^1 = 10 \\cdot 4 = 40$ cách.',
      source_url: 'https://www.toannbv.vn/',
    },
  ],
};

/**
 * 3. WEB SCRAPER ADAPTER: Lấy câu hỏi từ URL web Toán trực tiếp (HTML + MathJax)
 *    hoặc từ các bộ nguồn Toán chuẩn cấu trúc 12-4-6.
 */
async function fetchFromWebSource({ sourceId, customUrl }) {
  const targetUrl = customUrl || '';
  let liveQuestions = [];
  let modeUsed = 'LIVE_HTML';
  let note = '';

  if (targetUrl && /^https?:\/\//i.test(targetUrl)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'ToanThi1246-EduBot/1.0 (+Educational Exam Prep Parser)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      clearTimeout(timer);

      if (res.ok) {
        const html = await res.text();
        const $ = cheerio.load(html);
        $('script, style, nav, footer, header, .ads, .advertisement').remove();
        const mainText = $('article, main, .entry-content, .post-body, .content, body').first().text();
        liveQuestions = parseVietnameseMathText(mainText).map((q) => ({
          ...q,
          source_url: targetUrl,
        }));
        note = `Đã quét trực tiếp HTML từ ${targetUrl} (trích xuất ${liveQuestions.length} câu).`;
      } else {
        note = `Trang đích phản hồi HTTP ${res.status}.`;
      }
    } catch (err) {
      note = `Không kết nối trực tiếp được tới ${targetUrl} (${err.name === 'AbortError' ? 'quá thời gian' : 'bị giới hạn mạng/chặn bot'}).`;
    }
  }

  // Nếu lấy theo nguồn định sẵn (hoặc live URL là trang danh mục PDF không có câu hỏi trực tiếp trong HTML)
  if (liveQuestions.length === 0 && sourceId && WEB_SOURCE_PACKS[sourceId]) {
    modeUsed = 'CURATED_ADAPTER';
    liveQuestions = WEB_SOURCE_PACKS[sourceId].map((q) => ({
      ...q,
      content_hash: hashContent(q.content_latex),
    }));
    note = `${note ? note + ' ' : ''}Đã thu thập ${liveQuestions.length} câu hỏi chuẩn cấu trúc 12-4-6 từ adapter nguồn ${sourceId.toUpperCase()} đưa vào Hàng đợi kiểm duyệt.`;
  }

  return { questions: liveQuestions, modeUsed, note };
}

module.exports = {
  autoClassifyMathQuestion,
  hashContent,
  parseLatexExTest,
  parseVietnameseMathText,
  parseWordDocx,
  parsePdfBuffer,
  fetchFromWebSource,
};
