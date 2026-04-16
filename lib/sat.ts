// lib/sat.ts – Backtracking Nonogram Solver

export type Clue = number[]; // e.g. [3, 1, 2]
export type Grid = (0 | 1 | null)[][]; // 1 = filled, 0 = empty, null = unknown

export interface SolveResult {
  solution: Grid | null;
  timeMs: number;
  status: "solved" | "unsat" | "error";
  message: string;
}

// ------------------------------------------------------------------
// Cache for enumerateValidLines results
// Stores all valid placements for a given (clue, length) pair
// Caching avoids recomputing the same clue, therefore speeding up the process
const placementCache = new Map<string, number[][]>();

// Generates all binary sequences for the length of given clue
function enumerateValidLines(clue: Clue, n: number): number[][] {
  const key = `${clue.join(",")}|${n}`; // if computed, returns the cached results
  if (placementCache.has(key)) return placementCache.get(key)!;

  if (clue.length === 1 && clue[0] === 0) {
    // treats if there is a [0] in the clue
    const res = [new Array(n).fill(0)];
    placementCache.set(key, res);
    return res;
  }

  // returns the minimum amount of cells to place the remaining blocks
  function minRemaining(fromBlock: number): number {
    let s = 0;
    for (let i = fromBlock; i < clue.length; i++)
      s += clue[i] + (i < clue.length - 1 ? 1 : 0);
    return s;
  }

  // Recursive place function
  const results: number[][] = [];

  // pos: current position in the line to start placing the next block
  // blcokIdx: the block that we're placing
  // cur: what we built so far
  function place(pos: number, blockIdx: number, cur: number[]) {
    if (blockIdx === clue.length) {
      // No more blocks: fill rest with zeros
      const a = cur.slice();
      for (let i = pos; i < n; i++) a[i] = 0;
      results.push(a);
      return;
    }
    const blockLen = clue[blockIdx];
    const needed = minRemaining(blockIdx);
    const maxStart = n - needed;
    for (let s = pos; s <= maxStart; s++) {
      const a = cur.slice();
      for (let i = pos; i < s; i++) a[i] = 0;
      for (let i = s; i < s + blockLen; i++) a[i] = 1;
      if (s + blockLen < n) a[s + blockLen] = 0;
      place(s + blockLen + 1, blockIdx + 1, a);
    }
  }

  place(0, 0, new Array(n).fill(0));
  placementCache.set(key, results);
  return results;
}

// ------------------------------------------------------------------
// Deduce forced cells for a single line (row or column)
// This function looks at partially filled lines and the clue
// then returns the which cells must be filled or empty (forced)
function deduceLine(
  clue: Clue,
  currentLine: (0 | 1 | null)[],
  _fixedIndices: Set<number>, // kept for API compatibility, unused here
): { forced: Map<number, 0 | 1>; impossible: boolean } {
  // Finds compatible placements
  const n = currentLine.length;
  const allPlacements = enumerateValidLines(clue, n);
  const compatible: number[][] = [];

  for (const placement of allPlacements) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const cell = currentLine[i];
      if (cell !== null && placement[i] !== cell) {
        ok = false;
        break;
      }
    }
    if (ok) compatible.push(placement);
  }

  // If uncompatable, it is unsolvable
  if (compatible.length === 0) {
    return { forced: new Map(), impossible: true };
  }

  // Find the forced values
  const forced = new Map<number, 0 | 1>();
  for (let i = 0; i < n; i++) {
    const firstVal = compatible[0][i];
    if (compatible.every((p) => p[i] === firstVal)) {
      forced.set(i, firstVal as 0 | 1);
    }
  }
  return { forced, impossible: false };
}

// ------------------------------------------------------------------
// Recursive backtracking with MRV heuristic
function solveBacktrack(
  grid: Grid,
  rowClues: Clue[],
  colClues: Clue[],
  rowFixed: Set<number>[],
  colFixed: Set<number>[],
): boolean {
  const rows = grid.length;
  const cols = grid[0].length;

  // Choose the next line (row or column) with the fewest possible placements
  let bestType: "row" | "col" = "row";
  let bestIdx = -1;
  let bestOptions = Infinity;

  for (let r = 0; r < rows; r++) {
    if (rowFixed[r].size === cols) continue;
    const opts = enumerateValidLines(rowClues[r], cols).length;
    if (opts < bestOptions) {
      bestOptions = opts;
      bestIdx = r;
      bestType = "row";
    }
  }
  for (let c = 0; c < cols; c++) {
    if (colFixed[c].size === rows) continue;
    const opts = enumerateValidLines(colClues[c], rows).length;
    if (opts < bestOptions) {
      bestOptions = opts;
      bestIdx = c;
      bestType = "col";
    }
  }

  if (bestOptions === Infinity) return true; // solved

  // Save current state for backtracking
  const savedGrid = grid.map((row) => [...row]);
  const savedRowFixed = rowFixed.map((s) => new Set(s));
  const savedColFixed = colFixed.map((s) => new Set(s));

  const lineLen = bestType === "row" ? cols : rows;
  const clue = bestType === "row" ? rowClues[bestIdx] : colClues[bestIdx];
  const currentLine =
    bestType === "row"
      ? grid[bestIdx].map((cell) => cell)
      : grid.map((row) => row[bestIdx]);

  const placements = enumerateValidLines(clue, lineLen);
  for (const placement of placements) {
    // Check compatibility with already fixed cells
    let ok = true;
    for (let i = 0; i < lineLen; i++) {
      if (currentLine[i] !== null && currentLine[i] !== placement[i]) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    // Apply placement
    for (let i = 0; i < lineLen; i++) {
      if (bestType === "row") {
        grid[bestIdx][i] = placement[i] as 0 | 1 | null;
      } else {
        grid[i][bestIdx] = placement[i] as 0 | 1 | null;
      }
    }
    // Mark these cells as fixed for that line
    if (bestType === "row") {
      for (let i = 0; i < lineLen; i++) rowFixed[bestIdx].add(i);
    } else {
      for (let i = 0; i < lineLen; i++) colFixed[bestIdx].add(i);
    }

    // Propagate – run deduction until fixpoint
    let changed = true;
    let contradiction = false;
    while (changed && !contradiction) {
      changed = false;

      // Rows
      for (let r = 0; r < rows; r++) {
        const { forced, impossible } = deduceLine(
          rowClues[r],
          grid[r],
          rowFixed[r],
        );
        if (impossible) {
          contradiction = true;
          break;
        }
        for (const [c, val] of forced.entries()) {
          if (grid[r][c] !== null && grid[r][c] !== val) {
            contradiction = true;
            break;
          }
          if (grid[r][c] === null) {
            grid[r][c] = val;
            rowFixed[r].add(c);
            colFixed[c].add(r);
            changed = true;
          }
        }
        if (contradiction) break;
      }
      if (contradiction) break;

      // Columns
      for (let c = 0; c < cols; c++) {
        const column = grid.map((row) => row[c]);
        const { forced, impossible } = deduceLine(
          colClues[c],
          column,
          colFixed[c],
        );
        if (impossible) {
          contradiction = true;
          break;
        }
        for (const [r, val] of forced.entries()) {
          if (grid[r][c] !== null && grid[r][c] !== val) {
            contradiction = true;
            break;
          }
          if (grid[r][c] === null) {
            grid[r][c] = val;
            rowFixed[r].add(c);
            colFixed[c].add(r);
            changed = true;
          }
        }
        if (contradiction) break;
      }
    }

    if (
      !contradiction &&
      solveBacktrack(grid, rowClues, colClues, rowFixed, colFixed)
    ) {
      return true;
    }

    // Backtrack: restore state
    for (let i = 0; i < rows; i++) grid[i] = savedGrid[i].slice();
    for (let i = 0; i < rows; i++) rowFixed[i] = new Set(savedRowFixed[i]);
    for (let i = 0; i < cols; i++) colFixed[i] = new Set(savedColFixed[i]);
  }
  return false;
}

// ------------------------------------------------------------------
// Public API
// Creates an empty grid of all null, then creates
// sets to track which cells are fixed per row/col
export function solveNonogram(rowClues: Clue[], colClues: Clue[]): SolveResult {
  const t0 = performance.now();
  const rows = rowClues.length;
  const cols = colClues.length;

  const grid: Grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  const rowFixed = Array.from({ length: rows }, () => new Set<number>());
  const colFixed = Array.from({ length: cols }, () => new Set<number>());

  // Initial propagation to fill trivial cells
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < rows; r++) {
      const { forced, impossible } = deduceLine(
        rowClues[r],
        grid[r],
        rowFixed[r],
      );
      if (impossible) {
        return {
          solution: null,
          timeMs: performance.now() - t0,
          status: "unsat",
          message: "No solution – contradictory clues.",
        };
      }
      for (const [c, val] of forced.entries()) {
        if (grid[r][c] !== val) {
          grid[r][c] = val;
          rowFixed[r].add(c);
          colFixed[c].add(r);
          changed = true;
        }
      }
    }
    for (let c = 0; c < cols; c++) {
      const column = grid.map((row) => row[c]);
      const { forced, impossible } = deduceLine(
        colClues[c],
        column,
        colFixed[c],
      );
      if (impossible) {
        return {
          solution: null,
          timeMs: performance.now() - t0,
          status: "unsat",
          message: "No solution – contradictory clues.",
        };
      }
      for (const [r, val] of forced.entries()) {
        if (grid[r][c] !== val) {
          grid[r][c] = val;
          rowFixed[r].add(c);
          colFixed[c].add(r);
          changed = true;
        }
      }
    }
  }

  // Backtracking search that launches the recursive solver
  const success = solveBacktrack(grid, rowClues, colClues, rowFixed, colFixed);
  const elapsed = performance.now() - t0;

  // Returns results
  if (!success) {
    return {
      solution: null,
      timeMs: elapsed,
      status: "unsat",
      message: "No solution exists.",
    };
  }

  return {
    solution: grid,
    timeMs: elapsed,
    status: "solved",
    message: `Solved in ${elapsed.toFixed(0)} ms`,
  };
}
