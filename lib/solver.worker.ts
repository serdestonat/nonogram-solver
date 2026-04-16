// lib/solver.worker.ts
import { solveNonogram, Clue } from "./sat";

// Listen for messages from the main thread
self.onmessage = (e: MessageEvent<{ rowClues: Clue[]; colClues: Clue[] }>) => {
  const { rowClues, colClues } = e.data;
  try {
    const result = solveNonogram(rowClues, colClues);
    self.postMessage({ type: "success", result });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error) });
  }
};
