"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  FileCheck2,
  FileUp,
  Grid2x2,
  KeyRound,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { ProgressBar } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { applyAnswerKey, parseQuizContent, type QuizQuestion } from "@/lib/quiz-parser";
import { cn, uid } from "@/lib/utils";

interface SavedQuiz {
  id: string;
  title: string;
  createdAt: string;
  verified?: boolean;
  questions: QuizQuestion[];
  bestScore?: { right: number; total: number };
}

const STORAGE_KEY = "lifeos-quizzes-v1";
const REVIEW_PAGE_SIZE = 20;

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
  const stripRef = useRef<HTMLDivElement>(null);

  const [quizzes, setQuizzes] = useState<SavedQuiz[]>([]);
  const [stage, setStage] = useState<Stage>("library");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState("");

  // Active quiz state
  const [activeId, setActiveId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [verified, setVerified] = useState(false);
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewOnlyMissing, setReviewOnlyMissing] = useState(false);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyText, setKeyText] = useState("");

  // Runner state
  const [instantMode, setInstantMode] = useState(true);
  const [shuffleOrder, setShuffleOrder] = useState(false);
  const [runQuestions, setRunQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [navFilter, setNavFilter] = useState<"all" | "unanswered" | "wrong">("all");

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

  // Auto-center the active question pill inside the single horizontal strip
  useEffect(() => {
    if (stage !== "playing" || !stripRef.current) return;
    const activeBtn = stripRef.current.querySelector<HTMLButtonElement>(`[data-qidx="${currentIndex}"]`);
    activeBtn?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [stage, currentIndex]);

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
      setVerified(false);
      setReviewPage(0);
      setReviewOnlyMissing(false);
      setStage("review");
      const withKeys = parsed.filter((q) => q.correctKey).length;
      toast({
        title: `Đã tách ${parsed.length} câu hỏi`,
        description:
          withKeys === parsed.length
            ? "Đã nhận diện đủ đáp án — hãy kiểm chứng trước khi làm bài."
            : withKeys > 0
              ? `Nhận diện được ${withKeys}/${parsed.length} đáp án. Bạn có thể dán bảng đáp án nhanh hoặc chọn tay.`
              : "File chưa đánh dấu đáp án đúng — hãy dán bảng đáp án nhanh hoặc chọn đáp án trước khi làm bài.",
        tone: withKeys > 0 ? "success" : "warning",
      });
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
    setVerified(false);
    setReviewPage(0);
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
    setVerified(true);
    setReviewPage(0);
    setStage("review");
  };

  const handleApplyKeyText = () => {
    const { updated, matched } = applyAnswerKey(questions, keyText);
    if (matched === 0) {
      toast({
        title: "Không khớp được đáp án nào",
        description: "Thử dán dạng: 1D 2A 3B 4C hoặc 1. D, 2. A...",
        tone: "warning",
      });
      return;
    }
    setQuestions(updated);
    setKeyModalOpen(false);
    setKeyText("");
    toast({ title: `Đã áp dụng đáp án cho ${matched}/${questions.length} câu`, tone: "success" });
  };

  const saveCurrentQuiz = (isVerified = verified): string => {
    const id = activeId ?? uid();
    const entry: SavedQuiz = {
      id,
      title: quizTitle.trim() || "Bộ đề chưa đặt tên",
      createdAt: new Date().toISOString(),
      verified: isVerified,
      questions,
      bestScore: quizzes.find((q) => q.id === id)?.bestScore,
    };
    const next = activeId ? quizzes.map((q) => (q.id === id ? entry : q)) : [entry, ...quizzes];
    persistQuizzes(next);
    setActiveId(id);
    return id;
  };

  const answeredKeyCount = useMemo(() => questions.filter((q) => q.correctKey).length, [questions]);
  const missingKeyCount = questions.length - answeredKeyCount;
  const canStartVerified = questions.length > 0 && missingKeyCount === 0 && verified;

  const startQuiz = (subset?: QuizQuestion[]) => {
    saveCurrentQuiz(verified);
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
    setNavMenuOpen(false);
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

  // Keyboard shortcuts during quiz runner
  useEffect(() => {
    if (stage !== "playing" || navMenuOpen) return;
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
  }, [stage, navMenuOpen, runQuestions, currentIndex, goTo, instantMode, answers]);

  const summary = useMemo(() => {
    const total = runQuestions.length;
    const answered = Object.keys(answers).length;
    const graded = runQuestions.filter((q) => q.correctKey);
    const correct = graded.filter((q) => answers[q.id] === q.correctKey).length;
    const wrongQuestions = graded.filter((q) => answers[q.id] && answers[q.id] !== q.correctKey);
    const pct = graded.length > 0 ? Math.round((correct / graded.length) * 100) : 0;
    return { total, answered, gradedCount: graded.length, correct, wrongQuestions, pct };
  }, [runQuestions, answers]);

  // Paginated review list (prevents DOM lag for 300+ question exams)
  const filteredReview = useMemo(
    () => (reviewOnlyMissing ? questions.filter((q) => !q.correctKey) : questions),
    [questions, reviewOnlyMissing],
  );
  const reviewTotalPages = Math.max(1, Math.ceil(filteredReview.length / REVIEW_PAGE_SIZE));
  const safeReviewPage = Math.min(reviewPage, reviewTotalPages - 1);
  const pagedReview = filteredReview.slice(safeReviewPage * REVIEW_PAGE_SIZE, (safeReviewPage + 1) * REVIEW_PAGE_SIZE);

  return (
    <PageTransition className="space-y-6 max-w-5xl mx-auto">
      {/* STAGE 1: LIBRARY & UPLOAD */}
      {stage === "library" && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Trắc nghiệm từ file Word</h2>
              <p className="text-sm text-muted mt-1">
                Tải file bài tập <span className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">.docx</span> lên → kiểm chứng đáp án → làm bài từng câu.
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
            <p className="text-xs text-muted mt-2 max-w-lg mx-auto leading-relaxed">
              Tự nhận diện câu hỏi, đáp án <span className="font-mono">A/B/C/D</span> và đáp án đúng có dấu hiệu riêng (gạch chân, bôi đậm riêng 1 ý, dấu <span className="font-mono">*</span>, hoặc bảng đáp án cuối file). Nếu file chưa có đáp án, bạn có thể dán bảng đáp án hàng loạt ở bước kiểm chứng.
            </p>
          </motion.div>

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
                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                        <Badge color="neutral">{q.questions.length} câu</Badge>
                        {q.verified ? (
                          <Badge color="success">Đã kiểm chứng</Badge>
                        ) : (
                          <Badge color="warning">Chưa kiểm chứng</Badge>
                        )}
                        {q.bestScore && (
                          <Badge color="accent">
                            {q.bestScore.right}/{q.bestScore.total}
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
                          setVerified(Boolean(q.verified));
                          setReviewPage(0);
                          setStage("review");
                        }}
                      >
                        Kiểm chứng / Sửa
                      </Button>
                      <Button
                        variant="primary"
                        size="xs"
                        className="flex-1"
                        disabled={!q.verified}
                        title={!q.verified ? "Cần kiểm chứng đáp án trước khi làm bài" : undefined}
                        onClick={() => {
                          setActiveId(q.id);
                          setQuizTitle(q.title);
                          setQuestions(q.questions);
                          setVerified(Boolean(q.verified));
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

      {/* STAGE 2: VERIFICATION & REVIEW GATE */}
      {stage === "review" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" size="sm" onClick={() => setStage("library")}>
              <ArrowLeft className="h-4 w-4" />
              Quay lại thư viện
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setKeyModalOpen(true)}>
                <KeyRound className="h-4 w-4" />
                Dán bảng đáp án
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={!canStartVerified}
                onClick={() => startQuiz()}
                title={!canStartVerified ? "Cần đủ đáp án và tick xác nhận kiểm chứng trước khi làm bài" : undefined}
              >
                <Play className="h-4 w-4" />
                Bắt đầu làm bài ({questions.length} câu)
              </Button>
            </div>
          </div>

          {/* Verification Gate Banner */}
          <div
            className={cn(
              "glass-panel p-5 border-l-4 space-y-3",
              missingKeyCount > 0 ? "border-l-warning" : verified ? "border-l-success" : "border-l-accent",
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {missingKeyCount > 0 ? (
                  <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className={cn("h-5 w-5 shrink-0 mt-0.5", verified ? "text-success" : "text-accent")} />
                )}
                <div>
                  <h3 className="text-sm font-semibold text-fg">
                    Kiểm chứng đáp án ({answeredKeyCount}/{questions.length} câu đã có đáp án)
                  </h3>
                  <p className="text-xs text-muted mt-0.5 leading-relaxed">
                    {missingKeyCount > 0
                      ? `Còn ${missingKeyCount} câu chưa có đáp án đúng. Hãy bấm "Dán bảng đáp án" (nhanh cho bộ đề dài) hoặc chọn trực tiếp A/B/C/D bên dưới.`
                      : "Tất cả câu hỏi đã có đáp án. Hãy kiểm tra lại vài câu tiêu biểu rồi xác nhận kiểm chứng để mở khóa nút Bắt đầu làm bài."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {missingKeyCount > 0 && (
                  <Button
                    variant={reviewOnlyMissing ? "subtle" : "secondary"}
                    size="xs"
                    onClick={() => {
                      setReviewOnlyMissing((v) => !v);
                      setReviewPage(0);
                    }}
                  >
                    {reviewOnlyMissing ? "Hiện tất cả" : `Chỉ hiện ${missingKeyCount} câu thiếu`}
                  </Button>
                )}
                {answeredKeyCount > 0 && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setQuestions((prev) => prev.map((q) => ({ ...q, correctKey: null, answerSource: "none" })));
                      setVerified(false);
                    }}
                  >
                    Xóa toàn bộ đáp án
                  </Button>
                )}
              </div>
            </div>

            {missingKeyCount === 0 && (
              <label className="flex items-center gap-2.5 pt-2 border-t border-line/70 text-xs font-medium text-fg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                Tôi đã kiểm chứng đáp án đúng cho bộ đề này và sẵn sàng cho làm bài.
              </label>
            )}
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

          {/* Pagination bar for large exams */}
          {reviewTotalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted px-1">
              <span>
                Trang <strong className="text-fg">{safeReviewPage + 1}</strong> / {reviewTotalPages} ({filteredReview.length} câu)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={safeReviewPage === 0}
                  onClick={() => setReviewPage((p) => Math.max(0, p - 1))}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Trước
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={safeReviewPage >= reviewTotalPages - 1}
                  onClick={() => setReviewPage((p) => Math.min(reviewTotalPages - 1, p + 1))}
                >
                  Sau
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {pagedReview.map((q) => (
              <div key={q.id} className="glass-panel p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-fg leading-relaxed whitespace-pre-line">
                    <span className="font-mono text-accent mr-2">Câu {q.number}.</span>
                    {q.prompt}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!q.correctKey && <Badge color="warning">Chưa chọn đáp án</Badge>}
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((x) => x.id !== q.id))}
                      className="text-muted hover:text-danger p-1"
                      title="Xóa câu này"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {q.passage && (
                  <details className="rounded-xl border border-line bg-sunken/40 px-3.5 py-2 text-xs text-muted">
                    <summary className="cursor-pointer font-medium text-fg/90 select-none">
                      Đoạn văn đọc hiểu đi kèm
                    </summary>
                    <p className="mt-2 whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto pr-1">
                      {q.passage}
                    </p>
                  </details>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt) => {
                    const isCorrect = q.correctKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id ? { ...item, correctKey: opt.key, answerSource: "manual" } : item,
                            ),
                          );
                        }}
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
          <div className="space-y-4 max-w-3xl mx-auto">
            {/* Top Bar with Compact Menu Button */}
            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => setStage("review")}>
                <ArrowLeft className="h-4 w-4" />
                Thoát
              </Button>

              <Button variant="secondary" size="sm" onClick={() => setNavMenuOpen(true)}>
                <Grid2x2 className="h-4 w-4 text-accent" />
                <span className="font-mono text-xs">
                  Câu {currentIndex + 1} / {runQuestions.length}
                </span>
                <span className="text-2xs text-muted hidden sm:inline">
                  ({summary.answered} đã làm)
                </span>
              </Button>

              <Button variant="primary" size="sm" onClick={finishQuiz}>
                Nộp bài
              </Button>
            </div>

            <ProgressBar value={progress} />

            {/* Single Compact Horizontal Question Strip (no more 15-row wall!) */}
            <div
              ref={stripRef}
              className="flex items-center gap-1.5 overflow-x-auto pb-1.5 flex-nowrap scroll-smooth"
            >
              {runQuestions.map((item, i) => {
                const ans = answers[item.id];
                const isRight = instantMode && ans && item.correctKey && ans === item.correctKey;
                const isWrong = instantMode && ans && item.correctKey && ans !== item.correctKey;
                return (
                  <button
                    key={item.id}
                    data-qidx={i}
                    type="button"
                    onClick={() => goTo(i)}
                    className={cn(
                      "h-8 min-w-[34px] px-2 rounded-xl font-mono text-xs font-medium border shrink-0 transition-all",
                      i === currentIndex && "ring-2 ring-accent/50 border-accent scale-105",
                      isRight
                        ? "bg-success/15 border-success/40 text-success"
                        : isWrong
                          ? "bg-danger/15 border-danger/40 text-danger"
                          : ans
                            ? "bg-accent/15 border-accent/40 text-accent"
                            : "bg-surface/75 border-line text-muted hover:text-fg",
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
                  initial={{ opacity: 0, x: direction * 32 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -32 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
                >
                  <div className="space-y-3">
                    <span className="text-2xs font-mono uppercase tracking-wider text-accent">
                      Câu hỏi {currentIndex + 1}
                    </span>
                    {q.passage && (
                      <details
                        open
                        className="rounded-2xl border border-line bg-sunken/45 px-4 py-3 text-xs sm:text-sm text-muted"
                      >
                        <summary className="cursor-pointer font-medium text-accent select-none text-xs uppercase tracking-wider">
                          Đoạn văn đọc hiểu (bấm để thu gọn / mở rộng)
                        </summary>
                        <div className="mt-2.5 whitespace-pre-line leading-relaxed text-fg/90 max-h-52 overflow-y-auto pr-2">
                          {q.passage}
                        </div>
                      </details>
                    )}
                    <h3 className="text-lg sm:text-xl font-semibold text-fg leading-relaxed whitespace-pre-line">
                      {q.prompt}
                    </h3>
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

            {summary.gradedCount > 0 && (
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

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted px-1">
              {summary.wrongQuestions.length > 0
                ? `Các câu làm sai (${summary.wrongQuestions.length})`
                : "Chi tiết bài làm"}
            </h3>
            {(summary.wrongQuestions.length > 0 ? summary.wrongQuestions : runQuestions.slice(0, 30)).map((q) => {
              const picked = answers[q.id];
              const isRight = q.correctKey && picked === q.correctKey;
              return (
                <div key={q.id} className="glass-panel p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-fg">
                      <span className="font-mono text-accent mr-1.5">Câu {q.number}.</span>
                      {q.prompt}
                    </p>
                    {q.correctKey && <Badge color={isRight ? "success" : "danger"}>{isRight ? "Đúng" : "Sai"}</Badge>}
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

      {/* Modal: Paste Bulk Answer Key */}
      <Modal
        open={keyModalOpen}
        onClose={() => setKeyModalOpen(false)}
        title="Dán bảng đáp án hàng loạt"
        description="Hỗ trợ mọi định dạng: 1D 2A 3B 4C, 1. D 2. A, Câu 1: D hoặc copy trực tiếp từ bảng Word/Excel."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setKeyModalOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" onClick={handleApplyKeyText} disabled={!keyText.trim()}>
              Áp dụng đáp án
            </Button>
          </>
        }
      >
        <Textarea
          rows={8}
          value={keyText}
          onChange={(e) => setKeyText(e.target.value)}
          placeholder={"Ví dụ:\n1D 2A 3B 4C 5A\nhoặc:\nCâu 1: D\nCâu 2: A\nCâu 3: B"}
        />
      </Modal>

      {/* Modal: Compact Question Navigator Menu */}
      <Modal
        open={navMenuOpen}
        onClose={() => setNavMenuOpen(false)}
        title={`Danh sách câu hỏi (${summary.answered}/${runQuestions.length} đã làm)`}
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `Tất cả (${runQuestions.length})`],
                ["unanswered", `Chưa làm (${runQuestions.length - summary.answered})`],
                ["wrong", `Làm sai (${summary.wrongQuestions.length})`],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                size="xs"
                variant={navFilter === id ? "primary" : "secondary"}
                onClick={() => setNavFilter(id)}
              >
                {label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5 max-h-[55vh] overflow-y-auto pr-1">
            {runQuestions.map((item, i) => {
              const ans = answers[item.id];
              const isRight = instantMode && ans && item.correctKey && ans === item.correctKey;
              const isWrong = instantMode && ans && item.correctKey && ans !== item.correctKey;
              if (navFilter === "unanswered" && ans) return null;
              if (navFilter === "wrong" && !isWrong) return null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    goTo(i);
                    setNavMenuOpen(false);
                  }}
                  className={cn(
                    "h-9 rounded-xl font-mono text-xs font-medium border transition-all",
                    i === currentIndex && "ring-2 ring-accent border-accent",
                    isRight
                      ? "bg-success/15 border-success/40 text-success"
                      : isWrong
                        ? "bg-danger/15 border-danger/40 text-danger"
                        : ans
                          ? "bg-accent/15 border-accent/40 text-accent"
                          : "bg-sunken/50 border-line text-muted hover:text-fg",
                  )}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
}
