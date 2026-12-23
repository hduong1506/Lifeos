import { describe, expect, it } from "vitest";
import { applyAnswerKey, parseQuizContent } from "@/lib/quiz-parser";

describe("parseQuizContent (Word to Quiz)", () => {
  it("parses standard Vietnamese questions with starred answers", () => {
    const text = `
Câu 1: Thủ đô của Việt Nam là gì?
*A. Hà Nội
B. Đà Nẵng
C. Cần Thơ
D. Hải Phòng

Câu 2: 2 + 2 bằng mấy?
A. 3
*B. 4
C. 5
D. 6
`;
    const qs = parseQuizContent(text);
    expect(qs).toHaveLength(2);
    expect(qs[0]?.correctKey).toBe("A");
    expect(qs[1]?.correctKey).toBe("B");
  });

  it("does NOT falsely mark A when ALL four option letters A/B/C/D are bolded", () => {
    const text = `Câu 1: Lãnh thổ quốc gia là gì?\nA. Ý sai 1\nB. Ý sai 2\nC. Ý sai 3\nD. Ý đúng`;
    const html = `
      <p><strong>Câu 1:</strong> Lãnh thổ quốc gia là gì?</p>
      <p><strong>A.</strong> Ý sai 1</p>
      <p><strong>B.</strong> Ý sai 2</p>
      <p><strong>C.</strong> Ý sai 3</p>
      <p><strong>D.</strong> Ý đúng</p>
    `;
    const qs = parseQuizContent(text, html);
    expect(qs).toHaveLength(1);
    expect(qs[0]?.correctKey).toBeNull();
  });

  it("detects differential bold or underlined answer when only ONE option is styled", () => {
    const text = `Câu 1: Mặt trời mọc ở hướng nào?\nA. Tây\nB. Đông\nC. Nam\nD. Bắc`;
    const html = `
      <p>Câu 1: Mặt trời mọc ở hướng nào?</p>
      <p><strong>A.</strong> Tây</p>
      <p><strong>B. Đông</strong></p>
      <p><strong>C.</strong> Nam</p>
      <p><strong>D.</strong> Bắc</p>
    `;
    const qs = parseQuizContent(text, html);
    expect(qs).toHaveLength(1);
    expect(qs[0]?.correctKey).toBe("B");
  });

  it("applies bulk answer key text accurately", () => {
    const text = `Câu 1: Hỏi 1?\nA. 1\nB. 2\nC. 3\nD. 4\nCâu 2: Hỏi 2?\nA. 1\nB. 2\nC. 3\nD. 4`;
    const qs = parseQuizContent(text);
    const { updated, matched } = applyAnswerKey(qs, "1D 2B");
    expect(matched).toBe(2);
    expect(updated[0]?.correctKey).toBe("D");
    expect(updated[1]?.correctKey).toBe("B");
  });

  it("extracts answers from horizontal and vertical Word HTML answer tables", () => {
    const text = `Câu 1: Hỏi 1?\nA. 1\nB. 2\nC. 3\nD. 4\nCâu 2: Hỏi 2?\nA. 1\nB. 2\nC. 3\nD. 4\nCâu 3: Hỏi 3?\nA. 1\nB. 2\nC. 3\nD. 4`;
    const html = `
      <table>
        <tr><td>Câu</td><td>1</td><td>2</td></tr>
        <tr><td>Đáp án</td><td>D</td><td>A</td></tr>
      </table>
      <table>
        <tr><td>3</td><td>C</td></tr>
      </table>
    `;
    const qs = parseQuizContent(text, html);
    expect(qs[0]?.correctKey).toBe("D");
    expect(qs[1]?.correctKey).toBe("A");
    expect(qs[2]?.correctKey).toBe("C");
  });
});
