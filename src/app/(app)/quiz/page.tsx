"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  FileCheck2,
  FileUp,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { parseQuizContent, type QuizQuestion } from "@/lib/quiz-parser";
import { cn, uid } from "@/lib/utils";

interface SavedQuiz {
  id: string;
  title: string;
  createdAt: string;
  questions: QuizQuestion[];
  bestScore?: { right: number; total: number };
}

const STORAGE_KEY = "lifeos-quizzes-v1";

const SAMPLE_TEXT = `Câu 1: Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là thành phố nào?
*A. Hà Nội
B. Thành phố Hồ Chí Minh
C. Đà Nẵng
D. Huế

Câu 2: Trong thiết kế giao diện hiện đại, nguyên tắc nào giúp người dùng tập trung tốt nhất?
A. Dùng thật nhiều màu phát sáng và hiệu ứng nhấp nháy
*B. Phân cấp thông tin rõ ràng, khoảng trống hợp lý và ít thao tác thừa
C. Đặt tất cả nút bấm lên cùng một hàng không phân nhóm
D. Ẩn toàn bộ nhãn nút

Câu 3: Phương pháp Pomodoro tiêu chuẩn gồm bao nhiêu phút làm việc tập trung liên tục?
A. 15 phút
*B. 25 phút
C. 45 phút
D. 60 phút

Câu 4: Trong PostgreSQL, cơ chế nào bảo vệ từng dòng dữ liệu theo đúng người dùng đăng nhập?
A. Foreign Key
B. Trigger Only
*C. Row Level Security (RLS)
D. Materialized View`;

type Stage = "library" | "review" | "playing" | "result";

export default function QuizPage() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [quizzes, setQuizzes] = useState<SavedQuiz[]>([]);
  const [stage, setStage] = useState<Stage>("library");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState("");

  // Active quiz being edited or played
  const [activeId, setActiveId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);

  // Runner state
  const [instantMode, setInstantMode] = useState(true);
  const [shuffleOrder, setShuffleOrder] = useState(false);
  const [runQuestions, setRunQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setQuizzes(JSON.parse(raw) as SavedQuiz[]);
    } catch {
      /* ignore */
    }
  }, []);

  const persistQuizzes = useCallback((next: SavedQuiz[]) => {
    setQuizzes(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const handleFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".docx") && !lower.endsWith(".txt")) {
      toast({ title: "Chỉ hỗ trợ file Word (.docx) hoặc .txt", tone: "error" });
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/quiz/parse", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: "Không thể đọc file Word này", description: "Hãy kiểm tra định dạng .docx và thử lại.", tone: "error" });
        return;
      }
      const parsed = (data.questions ?? []) as QuizQuestion[];
      if (parsed.length === 0) {
        toast({
          title: "Chưa nhận diện được câu hỏi trắc nghiệm",
          description: "Đảm bảo câu hỏi bắt đầu bằng 'Câu 1:' hoặc '1.' và các đáp án A. B. C. D.",
          tone: "warning",
        });
        return;
      }
      setActiveId(null);
      setQuizTitle(data.title || file.name.replace(/\.(docx|txt)$/i, ""));
      setQuestions(parsed);
      setStage("review");
      toast({ title: `Đã tách thành công ${parsed.length} câu hỏi!`, tone: "success" });
    } catch {
      toast({ title: "Lỗi kết nối khi xử lý file", tone: "error" });
    } finally {
      setUploading(false);
    }
  };

  const handleParsePasted = () => {
    const parsed = parseQuizContent(pasteText);
    if (parsed.length === 0) {
      toast({
        title: "Không tìm thấy câu hỏi hợp lệ",
        description: "Mỗi câu cần có dạng 'Câu 1: ...' và tối thiểu 2 lựa chọn A. B.",
        tone: "warning",
      });
      return;
    }
    setActiveId(null);
    setQuizTitle("Bộ đề mới");
    setQuestions(parsed);
    setPasteMode(false);
    setPasteText("");
    setStage("review");
    toast({ title: `Đã nhận diện ${parsed.length} câu hỏi`, tone: "success" });
  };

  const loadSample = () => {
    const parsed = parseQuizContent(SAMPLE_TEXT);
    setActiveId(null);
    setQuizTitle("Đề mẫu trải nghiệm LifeOS");
    setQuestions(parsed);
    setStage("review");
  };

  const saveCurrentQuiz = (): string => {
    const id = activeId ?? uid();
    const entry: SavedQuiz = {
      id,
      title: quizTitle.trim() || "Bộ đề chưa đặt tên",
      createdAt: new Date().toISOString(),
      questions,
      bestScore: quizzes.find((q) => q.id === id)?.bestScore,
    };
    const next = activeId ? quizzes.map((q) => (q.id === id ? entry : q)) : [entry, ...quizzes];
    persistQuizzes(next);
    setActiveId(id);
    return id;
  };

  const startQuiz = (subset?: QuizQuestion[]) => {
    saveCurrentQuiz();
    const list = [...(subset ?? questions)];
    if (shuffleOrder) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j]!, list[i]!];
      }
    }
    setRunQuestions(list);
    setAnswers({});
    setCurrentIndex(0);
    setDirection(1);
    setStage("playing");
  };

  const finishQuiz = () => {
    const graded = runQuestions.filter((q) => q.correctKey);
    const right = graded.filter((q) => answers[q.id] === q.correctKey).length;
    if (activeId && graded.length > 0) {
      const next = quizzes.map((q) => {
        if (q.id !== activeId) return q;
        const prevRatio = q.bestScore ? q.bestScore.right / q.bestScore.total : -1;
        const curRatio = right / graded.length;
        return curRatio >= prevRatio ? { ...q, bestScore: { right, total: graded.length } } : q;
      });
      persistQuizzes(next);
    }
    setStage("result");
  };

  const goTo = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= runQuestions.length) return;
      setDirection(nextIdx > currentIndex ? 1 : -1);
      setCurrentIndex(nextIdx);
    },
    [currentIndex, runQuestions.length],
  );

  // Keyboard shortcuts during quiz runner (A/B/C/D, 1/2/3/4, ArrowLeft/ArrowRight)
  useEffect(() => {
    if (stage !== "playing") return;
    const currentQ = runQuestions[currentIndex];
    if (!currentQ) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(currentIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(currentIndex - 1);
      } else {
        const upper = e.key.toUpperCase();
        const byLetter = currentQ.options.find((o) => o.key === upper);
        const numIdx = Number(e.key) - 1;
        const byNum = numIdx >= 0 && numIdx < currentQ.options.length ? currentQ.options[numIdx] : undefined;
        const picked = byLetter ?? byNum;
        if (picked) {
          if (instantMode && answers[currentQ.id]) return;
          setAnswers((prev) => ({ ...prev, [currentQ.id]: picked.key }));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, runQuestions, currentIndex, goTo, instantMode, answers]);

  const summary = useMemo(() => {
    const total = runQuestions.length;
    const answered = Object.keys(answers).length;
    const graded = runQuestions.filter((q) => q.correctKey);
    const correct = graded.filter((q) => answers[q.id] === q.correctKey).length;
    const wrongQuestions = graded.filter((q) => answers[q.id] && answers[q.id] !== q.correctKey);
    const pct = graded.length > 0 ? Math.round((correct / graded.length) * 100) : 0;
    return { total, answered, gradedCount: graded.length, correct, wrongQuestions, pct };
  }, [runQuestions, answers]);

  return (
    <PageTransition className="space-y-6 max-w-5xl mx-auto">
      {/* STAGE 1: LIBRARY & UPLOAD */}
      {stage === "library" && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Trắc nghiệm từ file Word</h2>
              <p className="text-sm text-muted mt-1">
                Tải file bài tập <span className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">.docx</span> lên — hệ thống tự tách câu hỏi và tạo bài thi tương tác từng câu.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setPasteMode((v) => !v)}>
                <ClipboardPaste className="h-4 w-4" />
                Dán văn bản
              </Button>
              <Button variant="subtle" size="sm" onClick={loadSample}>
                <Sparkles className="h-4 w-4" />
                Thử đề mẫu
              </Button>
            </div>
          </div>

          {/* Drag & Drop Glass Zone */}
          <motion.div
            whileHover={{ scale: 1.003 }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              "glass-panel rounded-3xl p-10 text-center cursor-pointer border-2 border-dashed transition-all",
              dragging ? "border-accent bg-accent/10 scale-[1.01]" : "border-line-strong hover:border-accent/60",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = "";
              }}
            />
            <div className="h-14 w-14 rounded-2xl bg-accent/12 text-accent flex items-center justify-center mx-auto mb-4">
              <FileUp className="h-7 w-7" />
            </div>
            <h3 className="text-base font-semibold text-fg">
              {uploading ? "Đang phân tích file Word..." : "Kéo thả file Word (.docx) vào đây hoặc bấm để chọn"}
            </h3>
            <p className="text-xs text-muted mt-2 max-w-md mx-auto leading-relaxed">
              Tự động nhận diện câu hỏi (<span className="font-mono">Câu 1:</span>, <span className="font-mono">1.</span>),
              đáp án <span className="font-mono">A. B. C. D.</span> và đáp án đúng được bôi đậm, gạch chân, đánh dấu <span className="font-mono">*</span> hoặc bảng đáp án cuối file.
            </p>
          </motion.div>

          {/* Optional Paste Text Box */}
          <AnimatePresence>
            {pasteMode && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="glass-panel p-5 space-y-3 overflow-hidden"
              >
                <Label>Dán nội dung câu hỏi trắc nghiệm</Label>
                <Textarea
                  rows={7}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={"Câu 1: Nội dung câu hỏi...\n*A. Đáp án đúng (thêm dấu * trước chữ cái)\nB. Đáp án sai\nC. Đáp án sai\nD. Đáp án sai"}
                />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setPasteMode(false)}>
                    Hủy
                  </Button>
                  <Button variant="primary" size="sm" onClick={handleParsePasted} disabled={!pasteText.trim()}>
                    Tạo bộ đề
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Saved Quizzes */}
          {quizzes.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Bộ đề đã lưu ({quizzes.length})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {quizzes.map((q) => (
                  <div key={q.id} className="glass-panel glass-panel-hover p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-fg leading-snug line-clamp-2">{q.title}</h4>
                        <button
                          type="button"
                          onClick={() => persistQuizzes(quizzes.filter((x) => x.id !== q.id))}
                          className="text-muted hover:text-danger p-1 rounded-lg"
                          aria-label="Xóa bộ đề"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2 mt-2.5">
                        <Badge color="neutral">{q.questions.length} câu</Badge>
                        {q.bestScore && (
                          <Badge color="success">
                            Cao nhất: {q.bestScore.right}/{q.bestScore.total}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="xs"
                        className="flex-1"
                        onClick={() => {
                          setActiveId(q.id);
                          setQuizTitle(q.title);
                          setQuestions(q.questions);
                          setStage("review");
                        }}
                      >
                        Xem / Sửa
                      </Button>
                      <Button
                        variant="primary"
                        size="xs"
                        className="flex-1"
                        onClick={() => {
                          setActiveId(q.id);
                          setQuizTitle(q.title);
                          setQuestions(q.questions);
                          setRunQuestions(q.questions);
                          setAnswers({});
                          setCurrentIndex(0);
                          setStage("playing");
                        }}
                      >
                        <Play className="h-3 w-3" />
                        Làm bài
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* STAGE 2: REVIEW & CONFIGURE */}
      {stage === "review" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" size="sm" onClick={() => setStage("library")}>
              <ArrowLeft className="h-4 w-4" />
              Quay lại thư viện
            </Button>
            <Button variant="primary" size="md" onClick={() => startQuiz()}>
              <Play className="h-4 w-4" />
              Bắt đầu làm bài ({questions.length} câu)
            </Button>
          </div>

          <div className="glass-panel p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="md:col-span-2">
              <Label>Tên bộ đề</Label>
              <Input value={quizTitle} onChange={(e) => setQuizTitle(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-3 pb-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={instantMode}
                  onChange={(e) => setInstantMode(e.target.checked)}
                  className="accent-accent"
                />
                Chấm ngay từng câu
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shuffleOrder}
                  onChange={(e) => setShuffleOrder(e.target.checked)}
                  className="accent-accent"
                />
                <Shuffle className="h-3.5 w-3.5 text-muted" />
                Trộn câu
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted px-1">
            <span>
              Đã nhận diện đáp án đúng cho{" "}
              <strong className="text-fg">
                {questions.filter((q) => q.correctKey).length}/{questions.length}
              </strong>{" "}
              câu. Bấm vào chữ cái <span className="font-mono">A/B/C/D</span> bên dưới để chọn hoặc đổi đáp án đúng.
            </span>
          </div>

          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div key={q.id} className="glass-panel p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-fg leading-relaxed">
                    <span className="font-mono text-accent mr-2">Câu {idx + 1}.</span>
                    {q.prompt}
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => prev.filter((x) => x.id !== q.id))}
                    className="text-muted hover:text-danger p-1 shrink-0"
                    title="Xóa câu này"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt) => {
                    const isCorrect = q.correctKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.map((item) => (item.id === q.id ? { ...item, correctKey: opt.key } : item)),
                          )
                        }
                        className={cn(
                          "flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-left text-xs transition-all",
                          isCorrect
                            ? "bg-success/12 border-success/50 text-fg font-medium"
                            : "bg-sunken/40 border-line hover:border-line-strong text-muted hover:text-fg",
                        )}
                      >
                        <span
                          className={cn(
                            "h-5 w-5 rounded-md font-mono text-2xs flex items-center justify-center shrink-0 mt-0.5",
                            isCorrect ? "bg-success text-white" : "bg-surface border border-line text-fg",
                          )}
                        >
                          {opt.key}
                        </span>
                        <span className="flex-1 leading-relaxed">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STAGE 3: INTERACTIVE QUIZ RUNNER */}
      {stage === "playing" && runQuestions[currentIndex] && (() => {
        const q = runQuestions[currentIndex]!;
        const picked = answers[q.id];
        const showFeedback = instantMode && Boolean(picked) && Boolean(q.correctKey);
        const progress = ((currentIndex + 1) / runQuestions.length) * 100;

        return (
          <div className="space-y-5 max-w-3xl mx-auto">
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" size="sm" onClick={() => setStage("review")}>
                <ArrowLeft className="h-4 w-4" />
                Thoát
              </Button>
              <span className="text-xs font-mono text-muted">
                Câu <strong className="text-fg">{currentIndex + 1}</strong> / {runQuestions.length}
              </span>
              <Button variant="primary" size="sm" onClick={finishQuiz}>
                Nộp bài
              </Button>
            </div>

            <ProgressBar value={progress} />

            {/* Question Navigator Pills */}
            <div className="flex flex-wrap gap-1.5">
              {runQuestions.map((item, i) => {
                const ans = answers[item.id];
                const isRight = instantMode && ans && item.correctKey && ans === item.correctKey;
                const isWrong = instantMode && ans && item.correctKey && ans !== item.correctKey;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTo(i)}
                    className={cn(
                      "h-7 min-w-[28px] px-2 rounded-lg font-mono text-2xs font-medium border transition-all",
                      i === currentIndex && "ring-2 ring-accent/50 border-accent",
                      isRight
                        ? "bg-success/15 border-success/40 text-success"
                        : isWrong
                          ? "bg-danger/15 border-danger/40 text-danger"
                          : ans
                            ? "bg-accent/15 border-accent/40 text-accent"
                            : "bg-surface/70 border-line text-muted hover:text-fg",
                    )}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            {/* Animated Question Card */}
            <div className="relative overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={q.id}
                  initial={{ opacity: 0, x: direction * 36 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -36 }}
                  transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
                >
                  <div className="space-y-2">
                    <span className="text-2xs font-mono uppercase tracking-wider text-accent">
                      Câu hỏi {currentIndex + 1}
                    </span>
                    <h3 className="text-lg sm:text-xl font-semibold text-fg leading-relaxed">{q.prompt}</h3>
                  </div>

                  <div className="space-y-2.5">
                    {q.options.map((opt) => {
                      const isPicked = picked === opt.key;
                      const isCorrectOpt = q.correctKey === opt.key;
                      let stateStyle = "bg-surface/80 border-line hover:border-accent/60 hover:bg-surface";
                      if (showFeedback) {
                        if (isCorrectOpt) stateStyle = "bg-success/12 border-success text-fg";
                        else if (isPicked && !isCorrectOpt) stateStyle = "bg-danger/12 border-danger text-fg";
                        else stateStyle = "bg-surface/40 border-line opacity-60";
                      } else if (isPicked) {
                        stateStyle = "bg-accent/12 border-accent text-fg ring-1 ring-accent/30";
                      }

                      return (
                        <motion.button
                          key={opt.key}
                          type="button"
                          whileTap={{ scale: 0.985 }}
                          disabled={instantMode && Boolean(picked)}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                          className={cn(
                            "w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border text-left transition-all",
                            stateStyle,
                          )}
                        >
                          <span
                            className={cn(
                              "h-8 w-8 rounded-xl font-mono text-xs font-semibold flex items-center justify-center shrink-0 transition-colors",
                              showFeedback && isCorrectOpt
                                ? "bg-success text-white"
                                : showFeedback && isPicked && !isCorrectOpt
                                  ? "bg-danger text-white"
                                  : isPicked
                                    ? "bg-accent text-accent-fg"
                                    : "bg-sunken text-fg",
                            )}
                          >
                            {opt.key}
                          </span>
                          <span className="flex-1 text-sm sm:text-base leading-snug">{opt.text}</span>
                          {showFeedback && isCorrectOpt && <CheckCircle2 className="h-5 w-5 text-success shrink-0" />}
                          {showFeedback && isPicked && !isCorrectOpt && <XCircle className="h-5 w-5 text-danger shrink-0" />}
                        </motion.button>
                      );
                    })}
                  </div>

                  {showFeedback && q.explanation && (
                    <div className="p-3.5 rounded-2xl bg-sunken/70 border border-line text-xs text-muted leading-relaxed">
                      <strong className="text-fg">Giải thích:</strong> {q.explanation}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Controls */}
            <div className="flex items-center justify-between">
              <Button variant="secondary" size="md" onClick={() => goTo(currentIndex - 1)} disabled={currentIndex === 0}>
                <ArrowLeft className="h-4 w-4" />
                Câu trước
              </Button>
              {currentIndex < runQuestions.length - 1 ? (
                <Button variant="primary" size="md" onClick={() => goTo(currentIndex + 1)}>
                  Câu tiếp theo
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="primary" size="md" onClick={finishQuiz}>
                  <Check className="h-4 w-4" />
                  Hoàn thành & Chấm điểm
                </Button>
              )}
            </div>
          </div>
        );
      })()}

      {/* STAGE 4: RESULT SUMMARY */}
      {stage === "result" && (
        <div className="space-y-6 max-w-3xl mx-auto">
          <div className="glass-panel rounded-3xl p-8 text-center space-y-5">
            <div className="inline-flex h-14 w-14 rounded-2xl bg-accent/15 text-accent items-center justify-center">
              <FileCheck2 className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{quizTitle}</h2>
              <p className="text-sm text-muted mt-1">
                Bạn đã hoàn thành {summary.answered}/{summary.total} câu hỏi.
              </p>
            </div>

            {summary.gradedCount > 0 ? (
              <div className="flex items-center justify-center gap-8 py-2">
                <div>
                  <p className="text-4xl font-bold font-mono text-accent">{summary.pct}%</p>
                  <p className="text-xs text-muted mt-1">Điểm số</p>
                </div>
                <div className="h-10 w-px bg-line" />
                <div>
                  <p className="text-4xl font-bold font-mono text-success">
                    {summary.correct}/{summary.gradedCount}
                  </p>
                  <p className="text-xs text-muted mt-1">Câu đúng</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">Bộ đề chưa gắn đáp án đúng nên chưa tính điểm tự động.</p>
            )}

            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setStage("library")}>
                Về thư viện đề
              </Button>
              <Button variant="secondary" size="sm" onClick={() => startQuiz()}>
                <RotateCcw className="h-3.5 w-3.5" />
                Làm lại toàn bộ
              </Button>
              {summary.wrongQuestions.length > 0 && (
                <Button variant="primary" size="sm" onClick={() => startQuiz(summary.wrongQuestions)}>
                  Ôn lại {summary.wrongQuestions.length} câu sai
                </Button>
              )}
            </div>
          </div>

          {/* Detailed review */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted px-1">Chi tiết từng câu</h3>
            {runQuestions.map((q, i) => {
              const picked = answers[q.id];
              const isRight = q.correctKey && picked === q.correctKey;
              return (
                <div key={q.id} className="glass-panel p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-fg">
                      <span className="font-mono text-accent mr-1.5">Câu {i + 1}.</span>
                      {q.prompt}
                    </p>
                    {q.correctKey && (
                      <Badge color={isRight ? "success" : "danger"}>{isRight ? "Đúng" : "Sai"}</Badge>
                    )}
                  </div>
                  <div className="text-xs space-y-1">
                    {q.options.map((opt) => {
                      const isCorrectOpt = q.correctKey === opt.key;
                      const isPicked = picked === opt.key;
                      return (
                        <div
                          key={opt.key}
                          className={cn(
                            "px-3 py-1.5 rounded-lg flex items-center gap-2",
                            isCorrectOpt
                              ? "bg-success/12 text-success font-medium"
                              : isPicked
                                ? "bg-danger/12 text-danger"
                                : "text-muted",
                          )}
                        >
                          <span className="font-mono font-semibold">{opt.key}.</span>
                          <span>{opt.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </PageTransition>
  );
}
