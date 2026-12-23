import { NextResponse, type NextRequest } from "next/server";
import mammoth from "mammoth";
import { parseQuizContent } from "@/lib/quiz-parser";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const formData = await request.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "invalid_form" }, { status: 400 });

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "file_too_large" }, { status: 413 });
  }

  const name = file.name.toLowerCase();
  const title = file.name.replace(/\.(docx|txt)$/i, "");

  try {
    if (name.endsWith(".docx")) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const [rawRes, htmlRes] = await Promise.all([
        mammoth.extractRawText({ buffer }),
        mammoth.convertToHtml({ buffer }),
      ]);
      const questions = parseQuizContent(rawRes.value, htmlRes.value);
      return NextResponse.json({ title, questions, rawLength: rawRes.value.length });
    }

    if (name.endsWith(".txt")) {
      const text = await file.text();
      const questions = parseQuizContent(text);
      return NextResponse.json({ title, questions, rawLength: text.length });
    }

    return NextResponse.json({ error: "unsupported_format" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "parse_failed" }, { status: 422 });
  }
}
