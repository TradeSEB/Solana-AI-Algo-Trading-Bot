import { resolve } from "node:path";
import type { BotState, Fill, Position, TradingMode } from "../types.js";
import { ensureDir, readJson, writeJsonAtomic } from "../utils/fs.js";
import { utcDayStamp } from "../utils/math.js";

export interface PersistedState {
  cash: number;
  positions: Position[];
  fills: Fill[];
  bot: BotState;
}

export class StateStore {
  private readonly path: string;

  constructor(
    stateDir: string,
    private readonly mode: TradingMode,
    private readonly startingCapital: number,
  ) {
    ensureDir(stateDir);
    this.path = resolve(stateDir, `${mode}-state.json`);
  }

  load(): PersistedState {
    const now = Date.now();
    return readJson<PersistedState>(this.path, {
      cash: this.startingCapital,
      positions: [],
      fills: [],
      bot: {
        startedAt: now,
        lastLoopAt: now,
        halted: false,
        consecutiveLosses: 0,
        cooldownUntil: 0,
        peakEquity: this.startingCapital,
        dayStartEquity: this.startingCapital,
        dayStamp: utcDayStamp(now),
      },
    });
  }

  save(state: PersistedState): void {
    writeJsonAtomic(this.path, state);
  }
}
