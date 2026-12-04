import {
  BlindTestRoundWinner,
  BlindTestScoreEntry,
  BlindTestState,
  DiscordUser,
  Music,
} from "@jukebot/types";

function normalizeGuessText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildHint(title: string): string {
  let letterIndex = 0;
  return title
    .split("")
    .map((ch) => {
      if (/\s/.test(ch)) return " ";
      if (/[^a-zA-Z0-9À-ÿ]/.test(ch)) return ch;
      letterIndex += 1;
      return letterIndex === 1 || letterIndex % 4 === 0 ? ch : "_";
    })
    .join("");
}

export interface BlindTestCallbacks {
  onStateChange: (state: BlindTestState) => void;
  onPlaySnippet: (music: Music, offsetSeconds: number) => Promise<void>;
  onGameEnd: () => Promise<void>;
}

export default class BlindTestManager {
  private state: BlindTestState = {
    status: "idle",
    round: 0,
    totalRounds: 5,
    snippetDurationSec: 20,
    roundEndsAt: null,
    hint: null,
    revealedMusic: null,
    roundWinners: [],
    scores: [],
  };

  private selectedTracks: Music[] = [];
  private currentTrack: Music | null = null;
  private roundStartedAt = 0;
  private scoresByUserId = new Map<string, BlindTestScoreEntry>();
  private guessedThisRound = new Map<
    string,
    { title: boolean; author: boolean }
  >();
  private hintTimer: NodeJS.Timeout | undefined;
  private roundEndTimer: NodeJS.Timeout | undefined;
  private revealTimer: NodeJS.Timeout | undefined;

  constructor(private callbacks: BlindTestCallbacks) {}

  public getState(): BlindTestState {
    return {
      ...this.state,
      roundWinners: [...this.state.roundWinners],
      scores: [...this.state.scores],
    };
  }

  public isActive(): boolean {
    return (
      this.state.status === "playing_round" ||
      this.state.status === "round_reveal"
    );
  }

  public async start(
    library: Music[],
    totalRoundsInput?: number,
    snippetDurationSecInput?: number,
  ): Promise<void> {
    this.clearTimers();

    const candidates = library.filter((m) => !m.isSfx);
    if (candidates.length < 2) {
      throw new Error(
        "Il faut au moins 2 musiques (hors Soundpad) dans la bibliothèque pour lancer un Blind Test.",
      );
    }

    const totalRounds = Math.min(
      Math.max(1, totalRoundsInput ?? 5),
      candidates.length,
    );
    const snippetDurationSec = Math.min(
      Math.max(10, snippetDurationSecInput ?? 20),
      45,
    );

    const shuffled = [...candidates].sort(() => Math.random() - 0.5);
    this.selectedTracks = shuffled.slice(0, totalRounds);
    this.scoresByUserId.clear();
    this.guessedThisRound.clear();

    this.state = {
      status: "playing_round",
      round: 0,
      totalRounds,
      snippetDurationSec,
      roundEndsAt: null,
      hint: null,
      revealedMusic: null,
      roundWinners: [],
      scores: [],
    };

    await this.startNextRound();
  }

  private async startNextRound(): Promise<void> {
    this.clearTimers();

    if (this.state.round >= this.selectedTracks.length) {
      this.state = {
        ...this.state,
        status: "finished",
        roundEndsAt: null,
        hint: null,
      };
      this.callbacks.onStateChange(this.getState());
      await this.callbacks.onGameEnd();
      return;
    }

    const nextRound = this.state.round + 1;
    const track = this.selectedTracks[nextRound - 1];
    this.currentTrack = track;
    this.guessedThisRound.clear();
    this.roundStartedAt = Date.now();

    const duration = track.duration || 0;
    const maxOffset = Math.max(0, duration - this.state.snippetDurationSec - 2);
    const offsetSec =
      maxOffset > 4 ? Math.floor(Math.random() * maxOffset) : 0;

    const roundDurationMs = this.state.snippetDurationSec * 1000;
    this.state = {
      ...this.state,
      status: "playing_round",
      round: nextRound,
      roundEndsAt: Date.now() + roundDurationMs,
      hint: null,
      revealedMusic: null,
      roundWinners: [],
    };

    this.callbacks.onStateChange(this.getState());
    await this.callbacks.onPlaySnippet(track, offsetSec);

    this.hintTimer = setTimeout(() => {
      if (this.state.status !== "playing_round" || !this.currentTrack) return;
      this.state.hint = buildHint(this.currentTrack.name);
      this.callbacks.onStateChange(this.getState());
    }, Math.floor(roundDurationMs * 0.5));

    this.roundEndTimer = setTimeout(() => {
      void this.revealRound();
    }, roundDurationMs);
  }

  private async revealRound(): Promise<void> {
    this.clearTimers();
    if (this.state.status !== "playing_round") return;

    this.state = {
      ...this.state,
      status: "round_reveal",
      roundEndsAt: null,
      revealedMusic: this.currentTrack,
    };
    this.callbacks.onStateChange(this.getState());

    this.revealTimer = setTimeout(() => {
      void this.startNextRound();
    }, 4500);
  }

  public submitGuess(
    user: DiscordUser,
    rawGuess: string,
  ): { correct: boolean; pointsAwarded: number } {
    if (this.state.status !== "playing_round" || !this.currentTrack) {
      return { correct: false, pointsAwarded: 0 };
    }

    const normalizedGuess = normalizeGuessText(rawGuess);
    if (normalizedGuess.length < 2) {
      return { correct: false, pointsAwarded: 0 };
    }

    const targetTitle = normalizeGuessText(this.currentTrack.name);
    const targetAuthor = normalizeGuessText(this.currentTrack.author);

    const prev = this.guessedThisRound.get(user.id) ?? {
      title: false,
      author: false,
    };

    const matchedTitle =
      !prev.title &&
      targetTitle.length >= 2 &&
      (normalizedGuess === targetTitle ||
        (normalizedGuess.length >= 4 && targetTitle.includes(normalizedGuess)) ||
        (targetTitle.length >= 4 && normalizedGuess.includes(targetTitle)));

    const matchedAuthor =
      !prev.author &&
      targetAuthor.length >= 2 &&
      targetAuthor !== "inconnu" &&
      (normalizedGuess === targetAuthor ||
        (normalizedGuess.length >= 4 &&
          targetAuthor.includes(normalizedGuess)) ||
        (targetAuthor.length >= 4 && normalizedGuess.includes(targetAuthor)));

    if (!matchedTitle && !matchedAuthor) {
      return { correct: false, pointsAwarded: 0 };
    }

    const elapsedMs = Math.max(0, Date.now() - this.roundStartedAt);
    const totalMs = this.state.snippetDurationSec * 1000;
    const speedBonus = Math.max(
      0,
      Math.round(((totalMs - elapsedMs) / Math.max(1, totalMs)) * 50),
    );

    let pointsAwarded = 0;
    if (matchedTitle) pointsAwarded += 100 + speedBonus;
    if (matchedAuthor) pointsAwarded += 50;

    this.guessedThisRound.set(user.id, {
      title: prev.title || matchedTitle,
      author: prev.author || matchedAuthor,
    });

    const scoreEntry = this.scoresByUserId.get(user.id) ?? {
      user,
      points: 0,
      correctGuesses: 0,
    };
    scoreEntry.points += pointsAwarded;
    if (matchedTitle) scoreEntry.correctGuesses += 1;
    this.scoresByUserId.set(user.id, scoreEntry);

    const existingWinnerIdx = this.state.roundWinners.findIndex(
      (w) => w.user.id === user.id,
    );
    const winnerRecord: BlindTestRoundWinner =
      existingWinnerIdx >= 0
        ? {
            ...this.state.roundWinners[existingWinnerIdx],
            guessedTitle:
              this.state.roundWinners[existingWinnerIdx].guessedTitle ||
              matchedTitle,
            guessedAuthor:
              this.state.roundWinners[existingWinnerIdx].guessedAuthor ||
              matchedAuthor,
            pointsAwarded:
              this.state.roundWinners[existingWinnerIdx].pointsAwarded +
              pointsAwarded,
          }
        : {
            user,
            guessedTitle: matchedTitle,
            guessedAuthor: matchedAuthor,
            pointsAwarded,
            timeMs: elapsedMs,
          };

    if (existingWinnerIdx >= 0) {
      this.state.roundWinners[existingWinnerIdx] = winnerRecord;
    } else {
      this.state.roundWinners.push(winnerRecord);
    }

    this.state.scores = Array.from(this.scoresByUserId.values()).sort(
      (a, b) => b.points - a.points,
    );

    this.callbacks.onStateChange(this.getState());
    return { correct: true, pointsAwarded };
  }

  public async stop(): Promise<void> {
    const wasActive = this.isActive() || this.state.status === "finished";
    this.clearTimers();
    this.currentTrack = null;
    this.selectedTracks = [];
    this.state = {
      status: "idle",
      round: 0,
      totalRounds: 5,
      snippetDurationSec: 20,
      roundEndsAt: null,
      hint: null,
      revealedMusic: null,
      roundWinners: [],
      scores: [],
    };
    if (wasActive) {
      this.callbacks.onStateChange(this.getState());
      await this.callbacks.onGameEnd();
    }
  }

  public clearTimers(): void {
    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
      this.hintTimer = undefined;
    }
    if (this.roundEndTimer) {
      clearTimeout(this.roundEndTimer);
      this.roundEndTimer = undefined;
    }
    if (this.revealTimer) {
      clearTimeout(this.revealTimer);
      this.revealTimer = undefined;
    }
  }
}
