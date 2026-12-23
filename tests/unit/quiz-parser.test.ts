import { describe, expect, it } from "vitest";
import { parseQuizContent } from "@/lib/quiz-parser";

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
    expect(qs[0]?.prompt).toBe("Thủ đô của Việt Nam là gì?");
    expect(qs[0]?.options).toHaveLength(4);
    expect(qs[0]?.correctKey).toBe("A");
    expect(qs[1]?.correctKey).toBe("B");
  });

  it("extracts answers from a trailing answer key block and inline options", () => {
    const text = `
1. Chọn ngôn ngữ dùng cho Next.js:
A. Ruby   B. TypeScript   C. Rust   D. Go

2. Hệ quản trị CSDL của Supabase là gì?
A. MySQL   B. MongoDB   C. PostgreSQL   D. SQLite

ĐÁP ÁN:
1. B
2. C
`;
    const qs = parseQuizContent(text);
    expect(qs).toHaveLength(2);
    expect(qs[0]?.options).toHaveLength(4);
    expect(qs[0]?.correctKey).toBe("B");
    expect(qs[1]?.correctKey).toBe("C");
  });

  it("detects bold/underlined answers from mammoth HTML", () => {
    const text = `Câu 1: Mặt trời mọc ở hướng nào?\nA. Tây\nB. Đông\nC. Nam\nD. Bắc`;
    const html = `<p>Câu 1: Mặt trời mọc ở hướng nào?</p><p>A. Tây</p><p><strong>B. Đông</strong></p><p>C. Nam</p><p>D. Bắc</p>`;
    const qs = parseQuizContent(text, html);
    expect(qs).toHaveLength(1);
    expect(qs[0]?.correctKey).toBe("B");
  });
});
