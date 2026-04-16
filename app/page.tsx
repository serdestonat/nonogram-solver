"use client";

import { useState, useRef } from "react";
import { solveNonogram, Clue, Grid } from "@/lib/sat";
import { PRESETS, Puzzle } from "@/lib/presets";

type CellState = 0 | 1 | null;
type EditMode = "setup" | "manual";

function parseClueText(text: string): Clue {
  const nums = text
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter((n) => n > 0);
  return nums.length > 0 ? nums : [0];
}

function clueToText(clue: Clue): string {
  if (clue.length === 1 && clue[0] === 0) return "";
  return clue.join(" ");
}

function ClueInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full bg-gray-200 border border-stone-700 rounded px-2 py-1 text-xs font-mono text-stone-800 placeholder:text-stone-450 focus:outline-none focus:border-[#fbcc23] transition-colors"
    />
  );
}

function SolutionGrid({
  solution,
  rowClues,
  colClues,
  manualGrid,
  mode,
  onCellToggle,
}: {
  solution: Grid | null;
  rowClues: Clue[];
  colClues: Clue[];
  manualGrid: CellState[][];
  mode: EditMode;
  onCellToggle: (r: number, c: number) => void;
}) {
  const NR = rowClues.length;
  const NC = colClues.length;
  const grid: CellState[][] =
    mode === "manual"
      ? manualGrid
      : (solution ?? Array.from({ length: NR }, () => Array(NC).fill(null)));

  const maxRowClueLen = Math.max(
    ...rowClues.map((c) => c.filter((n) => n > 0).length),
    1,
  );
  const maxColClueLen = Math.max(
    ...colClues.map((c) => c.filter((n) => n > 0).length),
    1,
  );
  const cellSize = Math.max(
    12,
    Math.min(22, Math.floor(520 / Math.max(NR, NC))),
  );
  const clueSize = Math.max(9, cellSize - 4);

  return (
    <div className="overflow-auto">
      <table className="border-collapse" style={{ fontSize: clueSize }}>
        <tbody>
          {Array.from({ length: maxColClueLen }).map((_, clueRow) => (
            <tr key={`ch-${clueRow}`}>
              {Array.from({ length: maxRowClueLen }).map((_, ci) => (
                <td key={ci} style={{ width: cellSize, height: cellSize }} />
              ))}
              {colClues.map((clue, c) => {
                const nums = clue.filter((n) => n > 0);
                const padded = [
                  ...Array(maxColClueLen - nums.length).fill(null),
                  ...nums,
                ];
                const val = padded[clueRow];
                return (
                  <td
                    key={c}
                    className="text-center font-mono text-stone-400 select-none"
                    style={{
                      width: cellSize,
                      height: cellSize,
                      minWidth: cellSize,
                    }}
                  >
                    {val ?? ""}
                  </td>
                );
              })}
            </tr>
          ))}
          {Array.from({ length: NR }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: maxRowClueLen }).map((_, clueCol) => {
                const nums = rowClues[r].filter((n) => n > 0);
                const padded = [
                  ...Array(maxRowClueLen - nums.length).fill(null),
                  ...nums,
                ];
                const val = padded[clueCol];
                return (
                  <td
                    key={clueCol}
                    className="text-right pr-1 font-mono text-stone-400 select-none"
                    style={{ height: cellSize, minHeight: cellSize }}
                  >
                    {val ?? ""}
                  </td>
                );
              })}
              {Array.from({ length: NC }).map((_, c) => {
                const cell = grid[r]?.[c];
                const filled = cell === 1;
                const empty = cell === 0;
                const isThickRight = (c + 1) % 5 === 0 && c + 1 < NC;
                const isThickBottom = (r + 1) % 5 === 0 && r + 1 < NR;
                return (
                  <td
                    key={c}
                    onClick={() => onCellToggle(r, c)}
                    style={{
                      width: cellSize,
                      height: cellSize,
                      minWidth: cellSize,
                      cursor: mode === "manual" ? "pointer" : "default",
                      borderRight: isThickRight
                        ? "2px solid #78716c"
                        : "1px solid #44403c",
                      borderBottom: isThickBottom
                        ? "2px solid #78716c"
                        : "1px solid #44403c",
                      borderLeft: c === 0 ? "2px solid #a8a29e" : undefined,
                      borderTop: r === 0 ? "2px solid #a8a29e" : undefined,
                      backgroundColor: filled
                        ? "#6b7280"
                        : empty
                          ? "#d1d5db"
                          : "#f3f4f6",
                      transition: "background-color 0.08s",
                    }}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Home() {
  const [NR, setNR] = useState(5);
  const [NC, setNC] = useState(5);
  const [rowTexts, setRowTexts] = useState<string[]>(Array(5).fill(""));
  const [colTexts, setColTexts] = useState<string[]>(Array(5).fill(""));
  const [solution, setSolution] = useState<Grid | null>(null);
  const [status, setStatus] = useState<{
    msg: string;
    type: "idle" | "ok" | "err" | "solving";
  }>({ msg: "Enter your clues, then click Solve.", type: "idle" });
  const [editMode, setEditMode] = useState<EditMode>("setup");
  const [manualGrid, setManualGrid] = useState<CellState[][]>([]);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [dimR, setDimR] = useState("5");
  const [dimC, setDimC] = useState("5");
  const workerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function loadPreset(puzzle: Puzzle) {
    setNR(puzzle.rows.length);
    setNC(puzzle.cols.length);
    setRowTexts(puzzle.rows.map(clueToText));
    setColTexts(puzzle.cols.map(clueToText));
    setDimR(String(puzzle.rows.length));
    setDimC(String(puzzle.cols.length));
    setSolution(null);
    setManualGrid(
      Array.from({ length: puzzle.rows.length }, () =>
        Array(puzzle.cols.length).fill(null),
      ),
    );
    setEditMode("setup");
    setActivePreset(puzzle.name);
    setStatus({ msg: `Loaded "${puzzle.name}". Click Solve.`, type: "idle" });
  }

  function applyDimensions() {
    const r = Math.max(1, Math.min(30, parseInt(dimR) || 5));
    const c = Math.max(1, Math.min(30, parseInt(dimC) || 5));
    setNR(r);
    setNC(c);
    setRowTexts((prev) => Array.from({ length: r }, (_, i) => prev[i] ?? ""));
    setColTexts((prev) => Array.from({ length: c }, (_, i) => prev[i] ?? ""));
    setManualGrid(Array.from({ length: r }, () => Array(c).fill(null)));
    setSolution(null);
    setActivePreset(null);
    setStatus({ msg: "Dimensions updated.", type: "idle" });
  }

  function handleSolve() {
    const rowClues = rowTexts.map(parseClueText);
    const colClues = colTexts.map(parseClueText);
    setStatus({ msg: "Solving…", type: "solving" });
    setSolution(null);
    if (workerRef.current) clearTimeout(workerRef.current);
    workerRef.current = setTimeout(() => {
      try {
        const result = solveNonogram(rowClues, colClues);
        if (result.status === "solved" && result.solution) {
          setSolution(result.solution);
          setEditMode("setup");
          const filled = result.solution.flat().filter((v) => v === 1).length;
          setStatus({
            msg: `✓ Solved in ${result.timeMs.toFixed(0)}ms — ${filled} filled cells.`,
            type: "ok",
          });
        } else {
          setStatus({ msg: result.message, type: "err" });
        }
      } catch (e: unknown) {
        setStatus({
          msg: `Error: ${e instanceof Error ? e.message : String(e)}`,
          type: "err",
        });
      }
    }, 30);
  }

  function handleCellToggle(r: number, c: number) {
    if (editMode !== "manual") return;
    setManualGrid((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][c] = next[r][c] === 1 ? 0 : 1;
      return next;
    });
  }

  function startManual() {
    setManualGrid(Array.from({ length: NR }, () => Array(NC).fill(null)));
    setSolution(null);
    setEditMode("manual");
    setStatus({
      msg: "Click cells to fill/empty them manually.",
      type: "idle",
    });
  }

  function clearGrid() {
    setSolution(null);
    setManualGrid(Array.from({ length: NR }, () => Array(NC).fill(null)));
    setStatus({ msg: "Grid cleared.", type: "idle" });
  }

  const rowCluesParsed = rowTexts.map(parseClueText);
  const colCluesParsed = colTexts.map(parseClueText);

  return (
    <main
      className="min-h-screen bg-[#773344] text-stone-100"
      style={{ fontFamily: "'DM Mono', 'Courier New', monospace" }}
    >
      <header className="border-b border-gray px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-gray">
            Nonogram Solver
          </h1>
          <p className="text-xs text-gray mt-0.5">
            SAT-based picture logic puzzle solver
          </p>
        </div>
      </header>

      <div
        className="flex flex-col lg:flex-row"
        style={{ height: "calc(100vh - 65px)" }}
      >
        <aside className="w-full lg:w-72 xl:w-80 border-r border-gray flex flex-col overflow-y-auto shrink-0">
          {/* Presets */}
          <section className="p-4 border-b border-gray">
            <p className="text-xs text-gray uppercase tracking-widest mb-3">
              Presets
            </p>
            <div className="flex flex-col gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => loadPreset(p)}
                  className={`text-left text-xs px-3 py-2 rounded border transition-all ${activePreset === p.name ? "border-amber-500 bg-amber-500/10 text-amber-300" : "border-stone-800 text-stone-400 hover:border-stone-600 hover:text-stone-200"}`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </section>

          {/* Dimensions */}
          <section className="p-4 border-b border-gray">
            <p className="text-xs text-gray uppercase tracking-widest mb-3">
              Dimensions
            </p>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="text-xs text-gray block mb-1">Rows</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={dimR}
                  onChange={(e) => setDimR(e.target.value)}
                  className="w-full bg-gray border border-gray rounded px-2 py-1.5 text-xs font-mono text-gray focus:outline-none focus:border-[#fbcc23]"
                />
              </div>
              <div className="flex-1">
                <label className="text-xs text-gray block mb-1">Columns</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={dimC}
                  onChange={(e) => setDimC(e.target.value)}
                  className="w-full bg-gray border border-gray rounded px-2 py-1.5 text-xs font-mono text-gray focus:outline-none focus:border-[#fbcc23]"
                />
              </div>
              <button
                onClick={applyDimensions}
                className="px-3 py-1.5 text-xs border border-gray rounded text-gray hover:border-[#fbcc23] hover:text-stone-100 transition-colors"
              >
                Apply
              </button>
            </div>
          </section>

          {/* Row Clues */}
          <section
            className="p-4 border-b border-gray overflow-y-auto"
            style={{ maxHeight: 280 }}
          >
            <p className="text-xs text-gray uppercase tracking-widest mb-3">
              Row clues{" "}
              <span className="text-gray normal-case">(space-separated)</span>
            </p>
            <div className="flex flex-col gap-1.5">
              {rowTexts.map((text, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <span className="text-gray text-xs w-5 text-right shrink-0">
                    {i + 1}
                  </span>
                  <ClueInput
                    value={text}
                    onChange={(v) => {
                      const n = [...rowTexts];
                      n[i] = v;
                      setRowTexts(n);
                      setActivePreset(null);
                    }}
                    placeholder="e.g. 3 1 2"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Col Clues */}
          <section
            className="p-4 border-b border-gray overflow-y-auto"
            style={{ maxHeight: 280 }}
          >
            <p className="text-xs text-gray uppercase tracking-widest mb-3">
              Column clues {""}
              <span className="text-gray normal-case">(space-separated)</span>
            </p>
            <div className="flex flex-col gap-1.5">
              {colTexts.map((text, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <span className="text-gray text-xs w-5 text-right shrink-0">
                    {i + 1}
                  </span>
                  <ClueInput
                    value={text}
                    onChange={(v) => {
                      const n = [...colTexts];
                      n[i] = v;
                      setColTexts(n);
                      setActivePreset(null);
                    }}
                    placeholder="e.g. 2 4"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Actions */}
          <section className="p-4 flex flex-col gap-2 mt-auto">
            <button
              onClick={handleSolve}
              disabled={status.type === "solving"}
              className="w-full py-2.5 text-sm font-semibold rounded bg-white hover:bg-[#fbcc23] text-stone-950 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {status.type === "solving" ? "Solving…" : "Solve →"}
            </button>
            <div className="flex gap-2">
              <button
                onClick={startManual}
                className="flex-1 py-1.5 text-xs border border-gray rounded text-gray hover:border-[#fbcc23] hover:text-stone-200 transition-colors"
              >
                Manual Fill
              </button>
              <button
                onClick={clearGrid}
                className="flex-1 py-1.5 text-xs border border-gray rounded text-gray hover:border-[#fbcc23] hover:text-stone-200 transition-colors"
              >
                Clear
              </button>
            </div>
            <div
              className={`mt-1 px-3 py-2 rounded text-xs border ${
                status.type === "ok"
                  ? "border-green-800 bg-green-950 text-green-400"
                  : status.type === "err"
                    ? "border-red-800 bg-red-950 text-red-400"
                    : status.type === "solving"
                      ? "border-amber-800 bg-amber-950 text-amber-400"
                      : "border-gray bg-stone-900 text-gray"
              }`}
            >
              {status.msg}
            </div>
          </section>
        </aside>

        {/* Grid Panel */}
        <div className="flex-1 flex flex-col items-center justify-start p-6 overflow-auto bg-gray-100">
          {editMode === "manual" && (
            <div className="mb-3 px-3 py-1.5 rounded border border-black bg-[#773344] text-gray text-xs">
              Manual mode — click cells to toggle. Press Solve to run the
              solver.
            </div>
          )}
          <SolutionGrid
            solution={solution}
            rowClues={rowCluesParsed}
            colClues={colCluesParsed}
            manualGrid={manualGrid}
            mode={editMode}
            onCellToggle={handleCellToggle}
          />
          {!solution && editMode === "setup" && (
            <p className="mt-8 text-stone-700 text-xs">
              Grid preview will appear after solving.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
