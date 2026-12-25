export interface QuizOption {
  key: string; // "A", "B", "C", "D", ...
  text: string;
}

export type AnswerSource = "explicit" | "formatting" | "manual" | "none";

export interface QuizQuestion {
  id: string;
  number: number;
  prompt: string;
  passage?: string;
  options: QuizOption[];
  correctKey: string | null;
  answerSource?: AnswerSource;
  explanation?: string;
}

/**
 * Parse a standalone answer key block (e.g. "1D 2A 3B 4C", "1. D\n2. A", "Câu 1: D", or tab-separated tables)
 * and return a map of question number -> option key.
 */
export function parseAnswerKeyText(text: string): Map<number, string> {
  const map = new Map<number, string>();
  const cleaned = text.replace(/\u00A0/g, " ");
  const pairRegex = /(?:Câu\s*)?(\d{1,4})\s*[:.)\-–\t ]+\s*([A-F])\b|(?:Câu\s*)?(\d{1,4})([A-F])\b/gi;
  let m: RegExpExecArray | null;
  while ((m = pairRegex.exec(cleaned)) !== null) {
    const num = Number(m[1] ?? m[3]);
    const key = (m[2] ?? m[4] ?? "").toUpperCase();
    if (num > 0 && key) map.set(num, key);
  }
  return map;
}

/** Apply an answer key string onto existing questions (matches by question.number or 1-based index). */
export function applyAnswerKey(questions: QuizQuestion[], keyText: string): { updated: QuizQuestion[]; matched: number } {
  const map = parseAnswerKeyText(keyText);
  let matched = 0;
  const updated = questions.map((q, idx) => {
    const found = map.get(q.number) ?? map.get(idx + 1);
    if (found && q.options.some((o) => o.key === found)) {
      matched += 1;
      return { ...q, correctKey: found, answerSource: "explicit" as const };
    }
    return q;
  });
  return { updated, matched };
}

/**
 * Extract structured multiple-choice questions from plain text + optional mammoth HTML.
 * Uses STRICT differential formatting detection so bolding all "A. B. C. D." letters
 * will NEVER falsely mark option A as the answer.
 */
export function parseQuizContent(rawText: string, html?: string): QuizQuestion[] {
  const htmlMarkedAnswers = html ? extractDifferentialAnswersFromHtml(html) : new Map<number, string>();
  const tableAnswers = html ? extractAnswerTablesFromHtml(html) : new Map<number, string>();

  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ");

  let mainText = normalized;
  let trailingAnswers = new Map<number, string>();

  const keyHeadingMatch = normalized.match(
    /\n\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO|\s+CHI\s+TIẾT)?|ANSWER\s+KEY)(?:\s*\([^)]*\))?\s*:?\s*\n([\s\S]+)$/i,
  );
  if (keyHeadingMatch && keyHeadingMatch.index !== undefined) {
    const parsedKeys = parseAnswerKeyText(keyHeadingMatch[1] ?? "");
    if (parsedKeys.size >= 2) {
      trailingAnswers = parsedKeys;
      mainText = normalized.slice(0, keyHeadingMatch.index);
    } else if (tableAnswers.size >= 2) {
      // Answer key is inside a Word table right below the heading; strip the trailing heading & table text
      mainText = normalized.slice(0, keyHeadingMatch.index);
    }
  }

  const rawLines = mainText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const lines: string[] = [];
  for (const line of rawLines) {
    // Split multiple options on the same line separated by tab(s) or 2+ spaces (strictly uppercase A-F)
    const expanded = line.replace(/(?:\t+|\s{2,})(?=\*?[A-F][.)]\s+)/g, "\n");
    for (const part of expanded.split("\n")) {
      const trimmed = part.trim();
      if (trimmed) lines.push(trimmed);
    }
  }

  const sectionHeadingRe =
    /^(?:(?:PHẦN|PART|SECTION)\s+(?:[IVXLC]+|\d+)\s*[.):\-–]?\s*.*|(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\s*[.):\-–]\s+.+)$/;
  const answerKeyLineRe =
    /^(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO|\s+CHI\s+TIẾT)?|ANSWER\s+KEY)(?:\s*\([^)]*\))?\s*:?$/i;
  const questionStartRe = /^(?:(?:Câu|Bài|Question|Q)\s*(\d{1,4})\s*[:.)\-–]?\s*|(\d{1,4})\s*[.)]\s+)(.+)$/i;
  // Strictly uppercase A-F so lowercase sentence-ordering items (a., b., c., d., e.) stay in the question prompt
  const optionStartRe = /^(\*?)([A-F])\s*[.)]\s*(.+)$/;
  const inlineAnswerRe = /^(?:Đáp\s*án(?:\s*đúng)?|Chọn|Answer|Key)\s*[:\-–]?\s*([A-F])\b(.*)$/i;
  const explanationRe = /^(?:Giải\s*thích|Hướng\s*dẫn|Lời\s*giải|Explanation)\s*[:\-–]?\s*(.+)$/i;
  const subItemLineRe = /^[a-f]\s*[.)]\s+/;

  const questions: QuizQuestion[] = [];
  let current: QuizQuestion | null = null;
  let lastOptionIdx = -1;
  let collectingPassage = false;
  let passageBuffer: string[] = [];
  let activePassage: string | undefined;

  const finalizePassage = () => {
    if (!collectingPassage) return;
    collectingPassage = false;
    // Ignore short 1-line parenthetical instructions; keep real reading passages
    const substantive = passageBuffer.filter((l) => !/^\([^)]+\)$/.test(l));
    const joined = substantive.join("\n\n").trim();
    activePassage = joined.length >= 160 ? joined : undefined;
    passageBuffer = [];
  };

  const flush = () => {
    if (!current) return;
    if (current.options.length >= 2) {
      if (!current.correctKey) {
        const fromKey = trailingAnswers.get(current.number) ?? tableAnswers.get(current.number);
        const fromHtml = htmlMarkedAnswers.get(current.number);
        if (fromKey && current.options.some((o) => o.key === fromKey)) {
          current.correctKey = fromKey;
          current.answerSource = "explicit";
        } else if (fromHtml && current.options.some((o) => o.key === fromHtml)) {
          current.correctKey = fromHtml;
          current.answerSource = "formatting";
        } else {
          current.answerSource = "none";
        }
      }
      questions.push(current);
    }
    current = null;
    lastOptionIdx = -1;
  };

  for (const line of lines) {
    // Stop cleanly if an answer key heading appears in the body
    if (answerKeyLineRe.test(line)) {
      flush();
      break;
    }

    // Section heading (e.g. "II. Read the following passage...", "V. Mark the letter...")
    // Flushes the previous question so its last option NEVER swallows the next section/passage
    if (sectionHeadingRe.test(line)) {
      flush();
      activePassage = undefined;
      passageBuffer = [];
      collectingPassage = true;
      continue;
    }

    const ansMatch = line.match(inlineAnswerRe);
    if (ansMatch && current) {
      current.correctKey = ansMatch[1]!.toUpperCase();
      current.answerSource = "explicit";
      const extra = ansMatch[2]?.trim();
      if (extra) current.explanation = [current.explanation, extra].filter(Boolean).join(" ");
      continue;
    }

    const expMatch = line.match(explanationRe);
    if (expMatch && current) {
      current.explanation = [current.explanation, expMatch[1]!.trim()].filter(Boolean).join(" ");
      continue;
    }

    const optMatch = line.match(optionStartRe);
    if (optMatch && current) {
      const isStarred = optMatch[1] === "*";
      const key = optMatch[2]!.toUpperCase();
      const text = optMatch[3]!.trim();
      current.options.push({ key, text });
      lastOptionIdx = current.options.length - 1;
      if (isStarred) {
        current.correctKey = key;
        current.answerSource = "explicit";
      }
      continue;
    }

    const qMatch = line.match(questionStartRe);
    if (qMatch) {
      finalizePassage();
      flush();
      const num = Number(qMatch[1] ?? qMatch[2] ?? questions.length + 1);
      current = {
        id: `q-${questions.length + 1}-${num}`,
        number: num,
        prompt: qMatch[3]!.trim(),
        ...(activePassage ? { passage: activePassage } : {}),
        options: [],
        correctKey: null,
        answerSource: "none",
      };
      continue;
    }

    if (current) {
      if (lastOptionIdx >= 0) {
        current.options[lastOptionIdx]!.text += ` ${line}`;
      } else {
        // Keep line breaks for sentence-ordering sub-items (a., b., c., d., e.) or closing salutations
        const sep = subItemLineRe.test(line) || subItemLineRe.test(current.prompt) || /^\(/.test(line) ? "\n" : " ";
        current.prompt += `${sep}${line}`;
      }
    } else if (collectingPassage) {
      passageBuffer.push(line);
    }
  }

  flush();
  return questions;
}

interface OptionStyle {
  key: string;
  hasUnderline: boolean;
  hasMark: boolean;
  isBodyBold: boolean;
  isLetterBold: boolean;
}

/**
 * Differential HTML detector:
 * Inspects ALL options of a question together and ONLY marks an option as the answer
 * if STRICTLY ONE option carries a distinguishing style (underline, highlight, full-body bold,
 * or bold letter when the other 3 letters are NOT bold).
 */
function extractDifferentialAnswersFromHtml(html: string): Map<number, string> {
  const result = new Map<number, string>();
  const paragraphs = html.match(/<(?:p|li)[^>]*>[\s\S]*?<\/(?:p|li)>/gi) ?? [];

  let currentNum = 0;
  let currentOpts: OptionStyle[] = [];

  const resolveCurrent = () => {
    if (!currentNum || currentOpts.length < 2) return;

    // Priority 1: exactly 1 option is highlighted (<mark>)
    const marked = currentOpts.filter((o) => o.hasMark);
    if (marked.length === 1) {
      result.set(currentNum, marked[0]!.key);
      return;
    }
    // Priority 2: exactly 1 option is underlined (<u>)
    const underlined = currentOpts.filter((o) => o.hasUnderline);
    if (underlined.length === 1) {
      result.set(currentNum, underlined[0]!.key);
      return;
    }
    // Priority 3: exactly 1 option has its body text bolded (not just the "A." prefix)
    const bodyBold = currentOpts.filter((o) => o.isBodyBold);
    if (bodyBold.length === 1) {
      result.set(currentNum, bodyBold[0]!.key);
      return;
    }
    // Priority 4: exactly 1 option has a bold letter while all others have non-bold letters
    const letterBold = currentOpts.filter((o) => o.isLetterBold);
    if (letterBold.length === 1) {
      result.set(currentNum, letterBold[0]!.key);
    }
  };

  for (const p of paragraphs) {
    const plain = p.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const qMatch = plain.match(/^(?:(?:Câu|Bài|Question|Q)\s*(\d{1,4})\s*[:.)\-–]?|(\d{1,4})\s*[.)])/i);
    if (qMatch) {
      resolveCurrent();
      currentNum = Number(qMatch[1] ?? qMatch[2]);
      currentOpts = [];
      continue;
    }
    if (!currentNum) continue;

    const optMatch = plain.match(/^([A-F])\s*[.)]\s*(.+)$/);
    if (!optMatch) continue;

    const key = optMatch[1]!.toUpperCase();
    const bodyText = optMatch[2]!.trim();

    const hasUnderline = /<u\b/i.test(p);
    const hasMark = /<mark\b/i.test(p);
    const isLetterBold = new RegExp(`<(?:strong|b)\\b[^>]*>\\s*${key}\\s*[.)]?`, "i").test(p);

    // Measure how much of the option's actual text is wrapped in <strong>/<b>
    const boldChunks = p.match(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi) ?? [];
    const boldText = boldChunks
      .map((c) => c.replace(/<[^>]+>/g, ""))
      .join(" ")
      .replace(/^[A-F]\s*[.)]\s*/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const isBodyBold = bodyText.length > 0 && boldText.length >= Math.max(2, bodyText.length * 0.65);

    currentOpts.push({ key, hasUnderline, hasMark, isBodyBold, isLetterBold });
  }

  resolveCurrent();
  return result;
}

/**
 * Parse Word answer key tables preserved by mammoth HTML (<table><tr><td>...</td></tr></table>).
 * Handles both:
 *  - Horizontal paired rows: Row 1 = [Câu, 1, 2, 3...], Row 2 = [Đáp án, D, A, B...]
 *  - Vertical paired columns: [1, D, 11, A, 21, B] or [1. D, 11. A]
 */
export function extractAnswerTablesFromHtml(html: string): Map<number, string> {
  const map = new Map<number, string>();
  const tables = html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) ?? [];

  const cleanCell = (raw: string) =>
    raw
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

  const asNum = (s: string): number | null => {
    const m = s.match(/^(?:Câu\s*)?(\d{1,4})[.:)]?$/i);
    return m ? Number(m[1]) : null;
  };

  const asLetter = (s: string): string | null => {
    const m = s.match(/^([A-F])[.)]?$/i);
    return m ? m[1]!.toUpperCase() : null;
  };

  for (const table of tables) {
    const rowMatches = table.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
    const grid: string[][] = rowMatches.map((tr) => {
      const cells = tr.match(/<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi) ?? [];
      return cells.map(cleanCell);
    });

    // Pass 1: Horizontal paired rows (e.g. Row r has numbers, Row r+1 has A-F letters)
    for (let r = 0; r < grid.length - 1; r++) {
      const top = grid[r]!;
      const bot = grid[r + 1]!;
      const len = Math.min(top.length, bot.length);
      let pairs = 0;
      const temp: [number, string][] = [];
      for (let c = 0; c < len; c++) {
        const n = asNum(top[c]!);
        const l = asLetter(bot[c]!);
        if (n !== null && l !== null) {
          pairs += 1;
          temp.push([n, l]);
        }
      }
      if (pairs >= 2) {
        for (const [n, l] of temp) map.set(n, l);
        r += 1; // skip the answer row we just consumed
        continue;
      }
    }

    // Pass 2: Vertical paired columns & combined cells (e.g. | 1 | D | 2 | A | or | 1. D | 2. A |)
    for (const row of grid) {
      for (let c = 0; c < row.length; c++) {
        const cell = row[c]!;
        const combined = cell.match(/^(?:Câu\s*)?(\d{1,4})\s*[:.)\-– ]+\s*([A-F])$/i) ?? cell.match(/^(\d{1,4})([A-F])$/i);
        if (combined) {
          map.set(Number(combined[1]), combined[2]!.toUpperCase());
          continue;
        }
        const n = asNum(cell);
        const nextL = c + 1 < row.length ? asLetter(row[c + 1]!) : null;
        if (n !== null && nextL !== null) {
          map.set(n, nextL);
          c += 1;
        }
      }
    }
  }

  return map;
}
