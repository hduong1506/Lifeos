"use client";

import { useEffect, useMemo, useState } from "react";
import { Brain, Cpu, Database, Globe, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type LabTab = "algorithms" | "structures" | "network" | "neural";

export function SimulationLab() {
  const [tab, setTab] = useState<LabTab>("algorithms");

  const tabs: Array<{ id: LabTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "algorithms", label: "Thuật toán", icon: Cpu },
    { id: "structures", label: "Cấu trúc dữ liệu", icon: Database },
    { id: "network", label: "Mạng máy tính", icon: Globe },
    { id: "neural", label: "Mạng nơ-ron", icon: Brain },
  ];

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-fg">Phòng mô phỏng tương tác</h2>
            <p className="text-xs text-muted mt-0.5">
              Trực quan hóa thuật toán, cấu trúc dữ liệu, luồng mạng và lan truyền tiến mạng nơ-ron theo từng bước.
            </p>
          </div>
          <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-surface border border-line p-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors",
                    tab === t.id ? "bg-violet/15 text-violet" : "text-muted hover:text-fg",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "algorithms" && <SortingSim />}
        {tab === "structures" && <DataStructuresSim />}
        {tab === "network" && <NetworkFlowSim />}
        {tab === "neural" && <NeuralNetSim />}
      </div>
    </div>
  );
}

/* ── A. Algorithms: Bubble Sort Step-by-Step ─────────────────────────── */
interface SortFrame {
  arr: number[];
  comparing: [number, number] | null;
  sortedFrom: number;
  note: string;
}

function buildBubbleSortFrames(initial: number[]): SortFrame[] {
  const arr = [...initial];
  const frames: SortFrame[] = [{ arr: [...arr], comparing: null, sortedFrom: arr.length, note: "Mảng ban đầu sẵn sàng sắp xếp." }];
  for (let i = 0; i < arr.length; i++) {
    for (let j = 0; j < arr.length - i - 1; j++) {
      frames.push({
        arr: [...arr],
        comparing: [j, j + 1],
        sortedFrom: arr.length - i,
        note: `So sánh phần tử [${j}] = ${arr[j]} và [${j + 1}] = ${arr[j + 1]}`,
      });
      if (arr[j]! > arr[j + 1]!) {
        [arr[j], arr[j + 1]] = [arr[j + 1]!, arr[j]!];
        frames.push({
          arr: [...arr],
          comparing: [j, j + 1],
          sortedFrom: arr.length - i,
          note: `Hoán đổi ${arr[j + 1]} và ${arr[j]} vì ${arr[j + 1]} > ${arr[j]}`,
        });
      }
    }
  }
  frames.push({ arr: [...arr], comparing: null, sortedFrom: 0, note: "Hoàn tất! Mảng đã được sắp xếp tăng dần." });
  return frames;
}

function SortingSim() {
  const [seed, setSeed] = useState<number[]>([42, 18, 75, 29, 91, 12, 64, 37]);
  const frames = useMemo(() => buildBubbleSortFrames(seed), [seed]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(350);

  useEffect(() => {
    if (!playing) return;
    if (step >= frames.length - 1) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => setStep((s) => Math.min(frames.length - 1, s + 1)), speedMs);
    return () => clearTimeout(id);
  }, [playing, step, frames.length, speedMs]);

  const current = frames[step] ?? frames[0]!;
  const maxVal = Math.max(...seed, 100);

  return (
    <div className="glass-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-fg">Bubble Sort (Sắp xếp nổi bọt)</h3>
          <p className="text-xs text-muted mt-0.5">{current.note}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" size="xs" onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Tạm dừng" : "Chạy"}
          </Button>
          <Button
            variant="secondary"
            size="xs"
            disabled={step >= frames.length - 1}
            onClick={() => {
              setPlaying(false);
              setStep((s) => Math.min(frames.length - 1, s + 1));
            }}
          >
            <SkipForward className="h-3.5 w-3.5" />
            1 bước
          </Button>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => {
              setPlaying(false);
              setStep(0);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chạy lại
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setPlaying(false);
              setStep(0);
              setSeed(Array.from({ length: 8 }, () => Math.floor(Math.random() * 88) + 10));
            }}
          >
            Ngẫu nhiên
          </Button>
        </div>
      </div>

      <div className="h-56 flex items-end justify-center gap-3 px-4 pt-6 pb-2 bg-sunken/50 rounded-2xl border border-line">
        {current.arr.map((val, idx) => {
          const isComparing = current.comparing?.includes(idx);
          const isSorted = idx >= current.sortedFrom;
          return (
            <div key={idx} className="flex-1 max-w-[60px] flex flex-col items-center gap-1.5">
              <span className="font-mono text-xs text-fg">{val}</span>
              <div
                className={cn(
                  "w-full rounded-t-xl transition-all duration-200",
                  isComparing ? "bg-violet" : isSorted ? "bg-success" : "bg-accent/75",
                )}
                style={{ height: `${Math.max(16, (val / maxVal) * 160)}px` }}
              />
              <span className="font-mono text-2xs text-muted">[{idx}]</span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs text-muted">
        <span className="font-mono">
          Bước {step} / {frames.length - 1}
        </span>
        <label className="flex items-center gap-2">
          Tốc độ:
          <input
            type="range"
            min={80}
            max={900}
            step={40}
            value={980 - speedMs}
            onChange={(e) => setSpeedMs(980 - Number(e.target.value))}
            className="accent-violet w-28"
          />
        </label>
      </div>
    </div>
  );
}

/* ── B. Data Structures: Interactive Stack & Queue ───────────────────── */
function DataStructuresSim() {
  const [mode, setMode] = useState<"stack" | "queue">("stack");
  const [items, setItems] = useState<string[]>(["A1", "B2", "C3"]);
  const [val, setVal] = useState("");
  const [log, setLog] = useState("Sẵn sàng thao tác Push/Pop (LIFO) hoặc Enqueue/Dequeue (FIFO).");

  const pushItem = () => {
    const next = val.trim() || `N${items.length + 1}`;
    setItems((prev) => [...prev, next]);
    setLog(mode === "stack" ? `PUSH "${next}" vào đỉnh Stack (O(1))` : `ENQUEUE "${next}" vào cuối Queue (O(1))`);
    setVal("");
  };

  const popItem = () => {
    if (items.length === 0) {
      setLog("Cấu trúc đang rỗng — không thể lấy phần tử.");
      return;
    }
    if (mode === "stack") {
      const removed = items[items.length - 1];
      setItems((prev) => prev.slice(0, -1));
      setLog(`POP "${removed}" từ đỉnh Stack (LIFO - Vào sau ra trước)`);
    } else {
      const removed = items[0];
      setItems((prev) => prev.slice(1));
      setLog(`DEQUEUE "${removed}" từ đầu Queue (FIFO - Vào trước ra trước)`);
    }
  };

  return (
    <div className="glass-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          <Button size="xs" variant={mode === "stack" ? "primary" : "secondary"} onClick={() => setMode("stack")}>
            Stack (Ngăn xếp · LIFO)
          </Button>
          <Button size="xs" variant={mode === "queue" ? "primary" : "secondary"} onClick={() => setMode("queue")}>
            Queue (Hàng đợi · FIFO)
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Input value={val} onChange={(e) => setVal(e.target.value)} placeholder="Giá trị..." className="w-28 h-8 text-xs" />
          <Button size="xs" variant="primary" onClick={pushItem}>
            {mode === "stack" ? "Push" : "Enqueue"}
          </Button>
          <Button size="xs" variant="secondary" onClick={popItem}>
            {mode === "stack" ? "Pop" : "Dequeue"}
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setItems(["A1", "B2", "C3"])}>
            Reset
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted">{log}</p>

      <div className="min-h-[160px] p-5 bg-sunken/50 rounded-2xl border border-line flex items-center justify-center">
        {items.length === 0 ? (
          <span className="text-xs text-muted">Rỗng</span>
        ) : (
          <div className={cn("flex gap-2.5", mode === "stack" ? "flex-col-reverse items-center" : "flex-row flex-wrap items-center")}>
            {items.map((item, idx) => {
              const isHead = mode === "stack" ? idx === items.length - 1 : idx === 0;
              return (
                <div
                  key={`${item}-${idx}`}
                  className={cn(
                    "px-5 py-2.5 rounded-xl border font-mono text-sm font-semibold transition-all",
                    isHead ? "bg-violet/15 border-violet text-violet" : "bg-surface border-line text-fg",
                  )}
                >
                  {item}
                  {isHead && <span className="ml-2 text-2xs font-sans font-normal">{mode === "stack" ? "(TOP)" : "(FRONT)"}</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── C. Computer Networks: Client → DNS → HTTP → Server ──────────────── */
const NET_STEPS = [
  { id: 0, active: "client", title: "1. Client khởi tạo yêu cầu", detail: "Trình duyệt cần tải https://lifeos.app/api/overview" },
  { id: 1, active: "dns", title: "2. Phân giải tên miền DNS", detail: "DNS Resolver tra cứu lifeos.app → trả về địa chỉ IP 216.24.57.1 (~18ms)" },
  { id: 2, active: "server", title: "3. Gửi HTTP GET Request (TLS 1.3)", detail: "Thiết lập kết nối TCP + TLS, gửi gói tin GET /api/overview kèm Cookie phiên xác thực." },
  { id: 3, active: "client", title: "4. Server trả về HTTP 200 OK", detail: "Máy chủ truy vấn PostgreSQL (RLS) và trả về JSON dữ liệu cho Client hiển thị." },
];

function NetworkFlowSim() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (step >= NET_STEPS.length - 1) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => setStep((s) => s + 1), 1100);
    return () => clearTimeout(id);
  }, [playing, step]);

  const cur = NET_STEPS[step]!;

  return (
    <div className="glass-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-fg">Chu trình Client → DNS → HTTP Server</h3>
          <p className="text-xs text-muted mt-0.5">{cur.title}: {cur.detail}</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="xs"
            variant="primary"
            onClick={() => {
              if (step >= NET_STEPS.length - 1) setStep(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Tạm dừng" : "Mô phỏng"}
          </Button>
          <Button size="xs" variant="secondary" onClick={() => setStep((s) => (s + 1) % NET_STEPS.length)}>
            <SkipForward className="h-3.5 w-3.5" />
            Bước kế
          </Button>
          <Button size="xs" variant="ghost" onClick={() => { setPlaying(false); setStep(0); }}>
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 py-8 px-4 bg-sunken/50 rounded-2xl border border-line text-center">
        {[
          { id: "client", label: "Client (Browser)", sub: "Người dùng" },
          { id: "dns", label: "DNS Resolver", sub: "Phân giải IP" },
          { id: "server", label: "Origin Server", sub: "API + Database" },
        ].map((node) => {
          const active = cur.active === node.id;
          return (
            <div
              key={node.id}
              className={cn(
                "p-4 rounded-2xl border transition-all duration-300",
                active ? "bg-violet/15 border-violet scale-105 shadow-pop" : "bg-surface border-line opacity-70",
              )}
            >
              <p className="text-sm font-semibold text-fg">{node.label}</p>
              <p className="text-2xs text-muted mt-1">{node.sub}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── D. Neural Network: Interactive Forward Propagation ──────────────── */
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

function NeuralNetSim() {
  const [x1, setX1] = useState(0.8);
  const [x2, setX2] = useState(0.3);
  const [w1, setW1] = useState(1.2);
  const [w2, setW2] = useState(-0.7);

  const h1 = sigmoid(x1 * w1 + x2 * 0.5);
  const h2 = sigmoid(x1 * -0.4 + x2 * w2 + 0.3);
  const h3 = sigmoid(x1 * 0.6 + x2 * 0.9 - 0.2);
  const out = sigmoid(h1 * 1.1 + h2 * -0.8 + h3 * 0.9 - 0.4);

  return (
    <div className="glass-panel p-6 space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-fg">Lan truyền tiến Mạng Nơ-ron (Forward Propagation)</h3>
        <p className="text-xs text-muted mt-0.5">
          Điều chỉnh giá trị đầu vào và trọng số để quan sát kích hoạt thực tế qua từng lớp (Hàm kích hoạt Sigmoid).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center bg-sunken/50 rounded-2xl border border-line p-5">
        <div className="space-y-3">
          <p className="text-2xs font-mono uppercase text-muted">Input Layer</p>
          <label className="block text-xs">
            x₁ = <span className="font-mono text-violet">{x1.toFixed(2)}</span>
            <input type="range" min={-1} max={1} step={0.05} value={x1} onChange={(e) => setX1(Number(e.target.value))} className="w-full accent-violet" />
          </label>
          <label className="block text-xs">
            x₂ = <span className="font-mono text-violet">{x2.toFixed(2)}</span>
            <input type="range" min={-1} max={1} step={0.05} value={x2} onChange={(e) => setX2(Number(e.target.value))} className="w-full accent-violet" />
          </label>
          <label className="block text-xs">
            Trọng số w₁ = <span className="font-mono text-accent">{w1.toFixed(2)}</span>
            <input type="range" min={-2} max={2} step={0.1} value={w1} onChange={(e) => setW1(Number(e.target.value))} className="w-full accent-accent" />
          </label>
          <label className="block text-xs">
            Trọng số w₂ = <span className="font-mono text-accent">{w2.toFixed(2)}</span>
            <input type="range" min={-2} max={2} step={0.1} value={w2} onChange={(e) => setW2(Number(e.target.value))} className="w-full accent-accent" />
          </label>
        </div>

        <div className="space-y-2.5 text-center">
          <p className="text-2xs font-mono uppercase text-muted">Hidden Layer (3 neurons)</p>
          {[
            { name: "h₁", v: h1 },
            { name: "h₂", v: h2 },
            { name: "h₃", v: h3 },
          ].map((h) => (
            <div
              key={h.name}
              className="mx-auto w-32 py-2.5 rounded-xl border border-violet/40 font-mono text-xs font-semibold transition-colors"
              style={{ background: `rgba(157, 122, 255, ${0.08 + h.v * 0.35})` }}
            >
              {h.name}: {h.v.toFixed(3)}
            </div>
          ))}
        </div>

        <div className="text-center space-y-2">
          <p className="text-2xs font-mono uppercase text-muted">Output Layer</p>
          <div
            className="mx-auto h-24 w-24 rounded-full border-2 border-success flex flex-col items-center justify-center font-mono transition-all"
            style={{ background: `rgba(86, 176, 126, ${0.1 + out * 0.35})` }}
          >
            <span className="text-lg font-bold text-fg">{(out * 100).toFixed(1)}%</span>
            <span className="text-[10px] text-muted">ŷ = {out.toFixed(3)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
