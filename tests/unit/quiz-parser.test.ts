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

  it("does NOT swallow next Roman-numeral section or reading passage into option D, and attaches passage to next questions", () => {
    const text = `
I. Read the following passage and mark the letter A, B, C, or D.
(Đọc đoạn văn sau và chọn phương án đúng.)
The ASEAN Youth Forum (AYF) is an influential platform that brings together young people from Southeast Asia to discuss important regional issues and develop essential skills for the future of their home countries.

Question 4. Thanks to these opportunities, many young people gain confidence (4) ____ their home countries.
A. on\tB. in\tC. at\tD. from

II. Read the following passage and mark the letter A, B, C, or D.
(Đọc đoạn văn sau và chọn phương án đúng.)
Environmental protection is becoming increasingly important in modern society. Many young people are joining environmental clubs to encourage people to protect nature and reduce pollution across the entire planet.

Question 5. Many young people are joining environmental clubs (5) ____ encourage people.
A. who\tB. which\tC. where\tD. when

VI. Mark the letter A, B, C or D to indicate the best arrangement.
Question 35. Dear Ngoc,
a. The cooking day will be on Sunday.
b. I've already bought all the ingredients.
c. I'm writing to invite you to my house.
Best wishes, Thanh
A. a-b-c  B. b-c-a  C. c-a-b  D. a-c-b

BẢNG ĐÁP ÁN (ANSWER KEY)
4 B  5 B  35 C
`;
    const qs = parseQuizContent(text);
    expect(qs).toHaveLength(3);

    // Q4 option D must be strictly "from", NOT swallowing section II
    expect(qs[0]?.options.find((o) => o.key === "D")?.text).toBe("from");
    expect(qs[0]?.passage).toContain("ASEAN Youth Forum");
    expect(qs[0]?.correctKey).toBe("B");

    // Q5 must receive Section II's passage
    expect(qs[1]?.passage).toContain("Environmental protection");
    expect(qs[1]?.options.find((o) => o.key === "D")?.text).toBe("when");
    expect(qs[1]?.correctKey).toBe("B");

    // Q35 lowercase a/b/c must remain inside prompt, NOT parsed as options; options are strictly A/B/C/D
    expect(qs[2]?.prompt).toContain("a. The cooking day");
    expect(qs[2]?.options).toHaveLength(4);
    expect(qs[2]?.options.map((o) => o.key)).toEqual(["A", "B", "C", "D"]);
    expect(qs[2]?.options[3]?.text).toBe("a-c-b");
    expect(qs[2]?.correctKey).toBe("C");
  });
});
