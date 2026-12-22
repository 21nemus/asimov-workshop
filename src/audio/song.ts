// "Jingle Bolts", the workshop's Christmas song: one audio file, fetched when someone presses play
// and never before. The file and the times of its lines come from tools/render-song.py.
import data from '../data/song.json' with { type: 'json' };

export const SONG = data as unknown as { title: string; file: string; seconds: number; bpm: number; lines: [number, string][] };

/** The line that is sung at a time, or nothing between the verses. */
export function lineAt(seconds: number): string {
  let line = '';
  for (const [from, text] of SONG.lines) { if (from > seconds) break; line = text; }
  return line;
}

export class SongPlayer {
  private audio: HTMLAudioElement | null = null;
  private readonly watchers = new Set<() => void>();
  playing = false;

  constructor() {
    // A tab nobody looks at does not sing.
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
  }

  /** Called whenever it starts, stops or moves on. */
  watch(fn: () => void): void {
    this.watchers.add(fn);
  }

  private tell(): void {
    for (const fn of this.watchers) fn();
  }

  get seconds(): number { return this.audio?.currentTime ?? 0; }
  get line(): string { return this.playing ? lineAt(this.seconds) : ''; }

  /** Starts it, or picks it up where it was paused. False when it cannot be played. */
  async play(): Promise<boolean> {
    const a = (this.audio ??= this.load());
    this.playing = true;
    this.tell();
    try {
      await a.play();
      return true;
    } catch (e) {
      // Pressed pause before the file had arrived: that is a stop, not a failure.
      const stopped = (e as DOMException).name === 'AbortError';
      if (!stopped) this.audio = null; // the next press starts over with a fresh download
      this.stop();
      return stopped;
    }
  }

  pause(): void {
    this.audio?.pause();
  }

  private load(): HTMLAudioElement {
    const a = new Audio(`${import.meta.env.BASE_URL}${SONG.file}`);
    a.volume = 0.75;
    a.addEventListener('timeupdate', () => this.tell());
    a.addEventListener('pause', () => this.stop());
    a.addEventListener('ended', () => { a.currentTime = 0; this.stop(); });
    return a;
  }

  private stop(): void {
    this.playing = false;
    this.tell();
  }
}
