export interface QuizOption {
  key: string; // "A", "B", "C", "D", ...
  text: string;
}

export interface QuizQuestion {
  id: string;
  number: number;
  prompt: string;
  options: QuizOption[];
  correctKey: string | null;
  explanation?: string;
}

/**
 * Extract structured multiple-choice questions from plain text or mammoth HTML.
 * Supports Vietnamese & English exam formats:
 * - Questions: "Câu 1:", "Câu 1.", "Bài 1:", "Question 1.", "1.", "1)"
 * - Options: "A.", "A)", "a.", "*A." (both multi-line and inline "A. ... B. ... C. ... D. ...")
 * - Answers: bold/underlined option in .docx HTML, "*A.", "Đáp án: B", or trailing answer key ("1A 2C 3B")
 */
export function parseQuizContent(rawText: string, html?: string): QuizQuestion[] {
  // 1. Detect bold / underlined / highlighted option keys from mammoth HTML if available.
  const htmlMarkedAnswers = html ? extractMarkedAnswersFromHtml(html) : new Map<number, string>();

  // 2. Normalise line endings and strip empty noise.
  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ");

  // 3. Separate optional trailing Answer Key section (e.g. "ĐÁP ÁN", "BẢNG ĐÁP ÁN", "ANSWER KEY").
  let mainText = normalized;
  const trailingAnswers = new Map<number, string>();

  const keyHeadingMatch = normalized.match(/\n\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO)?|ANSWER\s+KEY)\s*:?\s*\n([\s\S]+)$/i);
  if (keyHeadingMatch && keyHeadingMatch.index !== undefined) {
    const keyBlock = keyHeadingMatch[1] ?? "";
    const pairRegex = /(?:Câu\s*)?(\d{1,3})\s*[:.)\-–]?\s*([A-F])\b/gi;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(keyBlock)) !== null) {
      trailingAnswers.set(Number(m[1]), m[2]!.toUpperCase());
    }
    if (trailingAnswers.size >= 2) {
      mainText = normalized.slice(0, keyHeadingMatch.index);
    }
  }

  // 4. Split lines & expand inline options ("A. foo   B. bar   C. baz   D. qux") onto their own lines.
  const rawLines = mainText.split("\n").map((l) => l.trim()).filter(Boolean);
  const lines: string[] = [];
  for (const line of rawLines) {
    // Expand inline options when at least 2 option markers appear on the same line.
    const expanded = line.replace(/\s{2,}(?=\*?[A-F][.)]\s+)/g, "\n");
    for (const part of expanded.split("\n")) {
      const trimmed = part.trim();
      if (trimmed) lines.push(trimmed);
    }
  }

  const questionStartRe = /^(?:(?:Câu|Bài|Question|Q)\s*(\d{1,3})\s*[:.)\-–]?\s*|(\d{1,3})\s*[.)]\s+)(.+)$/i;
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
        current.correctKey =
          trailingAnswers.get(current.number) ??
          htmlMarkedAnswers.get(current.number) ??
          null;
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
      if (isStarred) current.correctKey = key;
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
      };
      continue;
    }

    // Continuation line (belongs to either the last option or the question prompt)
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

/**
 * Inspect mammoth HTML paragraphs for bold/underlined option markers (e.g. <strong>A.</strong> or <u>B</u>.)
 */
function extractMarkedAnswersFromHtml(html: string): Map<number, string> {
  const result = new Map<number, string>();
  const paragraphs = html.match(/<(?:p|li)[^>]*>[\s\S]*?<\/(?:p|li)>/gi) ?? [];
  let currentNum = 0;

  for (const p of paragraphs) {
    const plain = p.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const qMatch = plain.match(/^(?:(?:Câu|Bài|Question|Q)\s*(\d{1,3})\s*[:.)\-–]?|(\d{1,3})\s*[.)])/i);
    if (qMatch) {
      currentNum = Number(qMatch[1] ?? qMatch[2]);
      continue;
    }
    if (!currentNum) continue;

    // Check if an option starts with <strong> / <b> / <u> / <mark> around its letter (e.g. <u>A</u>. or <strong>B. text</strong>)
    const marked = p.match(/<(?:strong|b|u|mark)[^>]*>\s*([A-F])\s*[.)]?/i);
    if (marked && /^[A-F]\s*[.)]/i.test(plain)) {
      if (!result.has(currentNum)) {
        result.set(currentNum, marked[1]!.toUpperCase());
      }
    }
  }
  return result;
}
