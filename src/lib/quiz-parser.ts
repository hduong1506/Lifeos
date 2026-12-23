export interface QuizOption {
  key: string; // "A", "B", "C", "D", ...
  text: string;
}

export type AnswerSource = "explicit" | "formatting" | "manual" | "none";

export interface QuizQuestion {
  id: string;
  number: number;
  prompt: string;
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

  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ");

  let mainText = normalized;
  let trailingAnswers = new Map<number, string>();

  const keyHeadingMatch = normalized.match(
    /\n\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO|\s+CHI\s+TIẾT)?|ANSWER\s+KEY)\s*:?\s*\n([\s\S]+)$/i,
  );
  if (keyHeadingMatch && keyHeadingMatch.index !== undefined) {
    const parsedKeys = parseAnswerKeyText(keyHeadingMatch[1] ?? "");
    if (parsedKeys.size >= 2) {
      trailingAnswers = parsedKeys;
      mainText = normalized.slice(0, keyHeadingMatch.index);
    }
  }

  const rawLines = mainText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const lines: string[] = [];
  for (const line of rawLines) {
    const expanded = line.replace(/\s{2,}(?=\*?[A-F][.)]\s+)/g, "\n");
    for (const part of expanded.split("\n")) {
      const trimmed = part.trim();
      if (trimmed) lines.push(trimmed);
    }
  }

  const questionStartRe = /^(?:(?:Câu|Bài|Question|Q)\s*(\d{1,4})\s*[:.)\-–]?\s*|(\d{1,4})\s*[.)]\s+)(.+)$/i;
  const optionStartRe = /^(\*?)([A-F])\s*[.)]\s*(.+)$/i;
  const inlineAnswerRe = /^(?:Đáp\s*án(?:\s*đúng)?|Chọn|Answer|Key)\s*[:\-–]?\s*([A-F])\b(.*)$/i;
  const explanationRe = /^(?:Giải\s*thích|Hướng\s*dẫn|Lời\s*giải|Explanation)\s*[:\-–]?\s*(.+)$/i;

  const questions: QuizQuestion[] = [];
  let current: QuizQuestion | null = null;
  let lastOptionIdx = -1;

  const flush = () => {
    if (!current) return;
    if (current.options.length >= 2) {
      if (!current.correctKey) {
        const fromKey = trailingAnswers.get(current.number);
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
      flush();
      const num = Number(qMatch[1] ?? qMatch[2] ?? questions.length + 1);
      current = {
        id: `q-${questions.length + 1}-${num}`,
        number: num,
        prompt: qMatch[3]!.trim(),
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
        current.prompt += ` ${line}`;
      }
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

    const optMatch = plain.match(/^([A-F])\s*[.)]\s*(.+)$/i);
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
