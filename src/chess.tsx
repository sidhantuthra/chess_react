import { useMemo, useState, useEffect } from "react";
import { Chess, Square, Move } from "chess.js";

// Unicode piece glyphs
const PIECES: Record<string, string> = {
  p: "♟︎",
  r: "♜",
  n: "♞",
  b: "♝",
  q: "♛",
  k: "♚",
  P: "♙",
  R: "♖",
  N: "♘",
  B: "♗",
  Q: "♕",
  K: "♔",
};

// Board coordinates
const files = ["a", "b", "c", "d", "e", "f", "g", "h"]; // columns
const ranks = ["8", "7", "6", "5", "4", "3", "2", "1"]; // rows (top→bottom)

function squareId(fileIndex: number, rankIndex: number): Square {
  return (files[fileIndex] + ranks[rankIndex]) as unknown as Square;
}

// --- AI Utilities ---
type Color = "w" | "b";
type Heuristic = "greedy" | "material" | "random";
const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function evaluateMaterial(pos: Chess): number {
  // Positive is good for Black
  let score = 0;
  for (const row of pos.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const v = PIECE_VALUE[cell.type] || 0;
      score += cell.color === "b" ? v : -v;
    }
  }
  return score;
}

function moveGreedyScore(m: Move): number {
  let s = 0;
  const captured = (m as any).captured as keyof typeof PIECE_VALUE | undefined;
  if (captured) s += (PIECE_VALUE[captured] || 0) * 10; // high weight for taking big pieces
  const promo = (m as any).promotion as keyof typeof PIECE_VALUE | undefined;
  if (promo) s += PIECE_VALUE[promo] || 0;               // prefer promoting
  if (m.san.includes("+")) s += 0.5;                    // tiny bonus for check
  s += Math.random() * 0.1;                               // tie-breaker
  return s;
}

function chooseBlackMoveGreedy(pos: Chess): Move | null {
  const moves = pos.moves({ verbose: true }) as Move[];
  if (!moves.length) return null;
  let best = moves[0];
  let bestScore = -Infinity;
  for (const m of moves) {
    const s = moveGreedyScore(m);
    if (s > bestScore) { bestScore = s; best = m; }
  }
  if ((best as any).promotion && !(best as any).promotion.length) (best as any).promotion = "q";
  return best;
}

function chooseBlackMoveMaterial1(pos: Chess): Move | null {
  const moves = pos.moves({ verbose: true }) as Move[];
  if (!moves.length) return null;
  let best: Move | null = null;
  let bestScore = -Infinity;
  for (const m of moves) {
    pos.move(m);
    const s = evaluateMaterial(pos);
    pos.undo();
    if (s > bestScore) { bestScore = s; best = m; }
  }
  return best;
}

function aiChooseMove(pos: Chess, opts?: { heuristic?: Heuristic; depth?: number }): Move | null {
  const heuristic: Heuristic = opts?.heuristic ?? "greedy";
  const depth = Math.max(1, Math.min(3, opts?.depth ?? 1));

  const rand = () => {
    const moves = pos.moves({ verbose: true }) as Move[];
    if (!moves.length) return null;
    return moves[Math.floor(Math.random() * moves.length)];
  };

  if (heuristic === "random") return rand();
  if (depth <= 1) {
    return heuristic === "greedy" ? chooseBlackMoveGreedy(pos) : chooseBlackMoveMaterial1(pos);
  }

  // Depth >= 2: negamax with alpha-beta from Black's perspective
  function evalPos(p: Chess): number {
    // Base evaluation: material
    let score = evaluateMaterial(p);
    return score;
  }

  function negamax(p: Chess, d: number, alpha: number, beta: number): number {
    if (d === 0 || p.isGameOver()) return evalPos(p);
    const moves = p.moves({ verbose: true }) as Move[];
    // simple move ordering: try captures/checks first
    moves.sort((a, b) => moveGreedyScore(b) - moveGreedyScore(a));
    let value = -Infinity;
    for (const m of moves) {
      p.move(m);
      const score = -negamax(p, d - 1, -beta, -alpha);
      p.undo();
      if (score > value) value = score;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break; // beta cut-off
    }
    return value;
  }

  let bestMove: Move | null = null;
  let bestScore = -Infinity;
  const rootMoves = (pos.moves({ verbose: true }) as Move[]).sort((a, b) => moveGreedyScore(b) - moveGreedyScore(a));
  for (const m of rootMoves) {
    pos.move(m);
    const score = -negamax(pos, depth - 1, -Infinity, Infinity);
    pos.undo();
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return bestMove;
}

// --- Lightweight self-tests for the AI (runs once on mount) ---
function runSelfTests() {
  try {
    const results: string[] = [];
    // Test 1: AI returns a legal move in a common opening position (after 1.e4)
    const fen1 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const p1 = new Chess();
    p1.load(fen1);
    const mv1 = aiChooseMove(p1);
    const legal1 = p1.moves({ verbose: true }) as Move[];
    const ok1 = !!mv1 && legal1.some(m => m.from === (mv1 as Move).from && m.to === (mv1 as Move).to && m.san === (mv1 as Move).san);
    results.push(ok1 ? "✅ AI produced a legal move (opening)." : "❌ AI failed to produce a legal move (opening).");

    // Test 2: AI prefers capturing a queen if available
    const fen2 = "4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1"; // K on e8, white Q on e7, black to move
    const p2 = new Chess();
    p2.load(fen2);
    const mv2 = aiChooseMove(p2);
    const prefersCapture = !!mv2 && (mv2 as any).to === "e7"; // Kxe7
    results.push(prefersCapture ? "✅ AI prefers high-value capture (Kxe7)." : "❌ AI did not choose the expected capture (Kxe7).");

    console.log("[PlayableChess self-tests]", results.join(" \n"));
  } catch (e) {
    console.warn("[PlayableChess self-tests] error:", e);
  }
}

export default function PlayableChess() {
  const [game, setGame] = useState(() => new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [promotionFor, setPromotionFor] = useState<{ from: Square; to: Square } | null>(null);
  const [history, setHistory] = useState<Move[]>([]);
  const [autoBlack, setAutoBlack] = useState<boolean>(true);
  const [aiHeuristic, setAiHeuristic] = useState<Heuristic>("greedy");
  const [aiStrength, setAiStrength] = useState<number>(1); // 1–3 ply

  const turn: Color = game.turn();
  const status = useMemo(() => {
    if ((game as any).game_over()) {
      if ((game as any).in_checkmate()) return "Checkmate! " + (turn === "w" ? "Black" : "White") + " wins.";
      if ((game as any).in_stalemate()) return "Stalemate! Draw.";
      if ((game as any).in_draw()) return "Draw.";
      return "Game over.";
    }
    const side = turn === "w" ? "White" : "Black";
    return (game as any).in_check() ? `${side} to move — CHECK!` : `${side} to move`;
  }, [game, turn]);

  // One-time self tests
  useEffect(() => { runSelfTests(); }, []);

  function refresh(newGame: Chess) {
    setGame(new Chess(newGame.fen()));
    setHistory([...(newGame as any).history({ verbose: true })]);
  }

  function onSquareClick(sq: Square) {
    if (promotionFor) return; // block clicks while promoting

    // If there is a selection and the target is legal, try to move
    if (selected && legalTargets.includes(sq)) {
      const moving = (game as any).get(selected);
      const isPawn = moving?.type === "p";
      const isPromoRank = (String(sq).endsWith("8") && moving?.color === "w") || (String(sq).endsWith("1") && moving?.color === "b");

      if (isPawn && isPromoRank) {
        // Open promotion chooser
        setPromotionFor({ from: selected, to: sq });
        return;
      }

      const next = new Chess(game.fen());
      (next as any).move({ from: selected, to: sq, promotion: "q" }); // default promo
      refresh(next);
      setSelected(null);
      setLegalTargets([]);
      return;
    }

    // Otherwise, (re)select if piece belongs to side to move
    const piece = (game as any).get(sq);
    if (!piece || piece.color !== game.turn()) {
      setSelected(null);
      setLegalTargets([]);
      return;
    }

    setSelected(sq);
    const moves = (game as any).moves({ square: sq, verbose: true }) as Move[];
    setLegalTargets(moves.map((m) => m.to as unknown as Square));
  }

  function choosePromotion(piece: "q" | "r" | "b" | "n") {
    if (!promotionFor) return;
    const next = new Chess(game.fen());
    (next as any).move({ ...promotionFor, promotion: piece });
    refresh(next);
    setPromotionFor(null);
    setSelected(null);
    setLegalTargets([]);
  }

  function reset() {
    const fresh = new Chess();
    setGame(fresh);
    setHistory([]);
    setSelected(null);
    setLegalTargets([]);
    setPromotionFor(null);
  }

  function undo() {
    if (game.history().length === 0) return;
    const next = new Chess(game.fen());
    next.undo();
    refresh(next);
    setSelected(null);
    setLegalTargets([]);
    setPromotionFor(null);
  }

  // After White moves, let Black (CPU) respond automatically (single source of truth)
  useEffect(() => {
    if (!autoBlack) return;
    if (promotionFor) return;                 // don't move while promotion UI open
    if ((game as any).game_over()) return;
    if (game.turn() !== 'b') return;          // only play as Black
    // brief delay so UI shows White's move first
    const t = setTimeout(() => {
      const next = new Chess(game.fen());
      const mv = aiChooseMove(next, { heuristic: aiHeuristic, depth: aiStrength });
      if (mv) {
        next.move(mv);
        refresh(next);
        setSelected(null);
        setLegalTargets([]);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [game, promotionFor, autoBlack, aiHeuristic, aiStrength]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-b from-slate-50 to-slate-200 p-6">
      <div className="grid md:grid-cols-[minmax(0,1fr)_360px] gap-6 max-w-6xl w-full">
        {/* Board */}
        <div className="flex flex-col items-center">
          <h1 className="text-2xl md:text-3xl font-semibold mb-2">Playable Chess</h1>
          <p className="text-sm text-slate-600 mb-4">{status}</p>
          <div className="aspect-square w-full max-w-[640px] rounded-2xl overflow-hidden shadow-xl">
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {ranks.map((r, ri) =>
                files.map((f, fi) => {
                  const sq = squareId(fi, ri);
                  const isDark = (fi + ri) % 2 === 1;
                  const on = selected === sq;
                  const highlight = legalTargets.includes(sq);
                  const piece = (game as any).get(sq);
                  return (
                    <button
                      key={String(sq)}
                      onClick={() => onSquareClick(sq)}
                      className={
                        "relative flex items-center justify-center text-3xl md:text-5xl select-none " +
                        (isDark ? "bg-emerald-700" : "bg-emerald-200") +
                        (highlight ? " outline outline-4 outline-yellow-400/70" : "") +
                        (on ? " ring-4 ring-cyan-300" : "")
                      }
                    >
                      {/* Coordinates */}
                      <span className="absolute left-1 top-0.5 text-[10px] md:text-xs text-slate-900/60">
                        {f}{r}
                      </span>
                      {piece ? (
                        <span className={piece.color === "w" ? "text-slate-50" : "text-slate-900"}>
                          {PIECES[piece.color === "w" ? piece.type.toUpperCase() : piece.type]}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button onClick={undo} className="px-4 py-2 rounded-2xl shadow bg-white hover:bg-slate-100">
              Undo
            </button>
            <button onClick={reset} className="px-4 py-2 rounded-2xl shadow bg-white hover:bg-slate-100">
              Reset
            </button>
            <label className="ml-2 inline-flex items-center gap-2 text-sm bg-white px-3 py-2 rounded-2xl shadow">
              <input type="checkbox" checked={autoBlack} onChange={(e) => setAutoBlack(e.target.checked)} />
              CPU plays Black
            </label>
          </div>

          {/* AI Controls */}
          <div className="mt-3 w-full max-w-[640px] grid md:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-3 bg-white rounded-2xl shadow px-3 py-2 text-sm">
              <span>Heuristic</span>
              <select
                className="border rounded-xl px-2 py-1"
                value={aiHeuristic}
                onChange={(e) => setAiHeuristic(e.target.value as Heuristic)}
                aria-label="AI heuristic"
              >
                <option value="greedy">Greedy (captures/promotions)</option>
                <option value="material">Material (board eval)</option>
                <option value="random">Random</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 bg-white rounded-2xl shadow px-3 py-2 text-sm">
              <span>Strength (ply): {aiStrength}</span>
              <input
                type="range"
                min={1}
                max={3}
                step={1}
                value={aiStrength}
                onChange={(e) => setAiStrength(parseInt(e.target.value, 10))}
                aria-label="AI strength"
              />
            </label>
          </div>
        </div>

        {/* Sidebar: Moves & Help */}
        <div className="bg-white rounded-3xl shadow-xl p-4 md:p-6 flex flex-col">
          <h2 className="text-lg font-semibold mb-2">Move List</h2>
          <div className="flex-1 overflow-auto border rounded-2xl p-3 bg-slate-50">
            {history.length === 0 ? (
              <p className="text-sm text-slate-500">No moves yet. White to move.</p>
            ) : (
              <ol className="text-sm grid grid-cols-2 gap-x-4 gap-y-1">
                {history.map((m, i) => (
                  <li key={i} className="flex items-center justify-between border-b last:border-none py-1 col-span-2">
                    <span className="text-slate-500 w-10">{Math.floor(i / 2) + 1}{i % 2 === 0 ? "." : "..."}</span>
                    <span className="font-mono flex-1 text-right mr-2">{m.color === "w" ? m.san : ""}</span>
                    <span className="font-mono w-24 text-left">{m.color === "b" ? m.san : ""}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="mt-4">
            <h3 className="font-semibold mb-1">How to play</h3>
            <ul className="text-sm text-slate-600 list-disc ml-5 space-y-1">
              <li>Click a piece to see its legal moves; click a highlighted square to move.</li>
              <li>Pawns auto‑promote to a Queen; you can also pick Rook/Bishop/Knight when prompted.</li>
              <li>Supports castling, en passant, checks, checkmate, stalemate, and draws via chess.js.</li>
              <li>Use <strong>Undo</strong> to take back the last move, or <strong>Reset</strong> to start over.</li>
              <li><strong>CPU plays Black</strong> is on by default; uncheck to play both sides.</li>
              <li>Adjust <strong>Heuristic</strong> and <strong>Strength</strong> to change how Black plays.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Promotion chooser */}
      {promotionFor && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl p-6 w-full max-w-sm">
            <h4 className="text-lg font-semibold mb-3">Choose promotion</h4>
            <div className="grid grid-cols-4 gap-3">
              {([
                { k: "q", label: "Queen", glyph: PIECES[game.turn() === "w" ? "Q" : "q"] },
                { k: "r", label: "Rook", glyph: PIECES[game.turn() === "w" ? "R" : "r"] },
                { k: "b", label: "Bishop", glyph: PIECES[game.turn() === "w" ? "B" : "b"] },
                { k: "n", label: "Knight", glyph: PIECES[game.turn() === "w" ? "N" : "n"] },
              ] as const).map((opt) => (
                <button
                  key={opt.k}
                  onClick={() => choosePromotion(opt.k)}
                  className="border rounded-2xl py-4 text-3xl hover:bg-slate-50"
                >
                  <div className="text-center">{opt.glyph}</div>
                  <div className="text-xs mt-1 text-slate-600">{opt.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
