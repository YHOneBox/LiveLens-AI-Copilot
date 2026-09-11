export class TimeoutError extends Error {
  readonly timedOut = true;

  constructor(
    readonly label: string,
    readonly ms: number,
  ) {
    super(`${label} timed out after ${ms}ms`);
    this.name = "TimeoutError";
  }
}

export function isTimeoutError(err: unknown): err is TimeoutError {
  return err instanceof TimeoutError || (err instanceof Error && err.name === "TimeoutError");
}

/** Run work with a hard time limit. Aborts the fetch so the next model can start. */
export async function withTimeout<T>(
  work: (signal: AbortSignal) => Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<T>((resolve, reject) => {
      timer = setTimeout(() => {
        ac.abort();
        reject(new TimeoutError(label, ms));
      }, ms);
      work(ac.signal).then(
        (value) => {
          if (!ac.signal.aborted) resolve(value);
        },
        (err) => {
          if (!ac.signal.aborted) reject(err);
        },
      );
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function readTimeoutMs(envName: string, fallback: number): number {
  const n = Number(process.env[envName]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}
