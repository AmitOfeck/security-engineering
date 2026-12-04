/**
 * jsdom has no Web Locks API and no working <dialog> (spec 5b research).
 * These small fakes stand in for them; what they cannot show (real tabs,
 * the inert background, native focus return) is checked in the browser.
 */

/** A first-in, first-out lock per name, recording who held it. */
export class FakeLockManager {
  readonly granted: string[] = [];
  held = new Set<string>();
  private readonly queues = new Map<string, Promise<unknown>>();

  request<T>(name: string, callback: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(name) ?? Promise.resolve();
    const run = previous.then(async () => {
      this.granted.push(name);
      this.held.add(name);
      try {
        return await callback();
      } finally {
        this.held.delete(name);
      }
    });
    this.queues.set(name, run.catch(() => undefined));
    return run;
  }
}

/** Delivers messages to every other instance with the same name, like a real channel. */
export class FakeBroadcastChannel {
  static readonly open = new Set<FakeBroadcastChannel>();
  readonly name: string;
  readonly sent: unknown[] = [];
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.open.add(this);
  }

  postMessage(data: unknown): void {
    this.sent.push(data);
    for (const other of FakeBroadcastChannel.open) {
      if (other !== this && other.name === this.name) {
        queueMicrotask(() => other.onmessage?.(new MessageEvent("message", { data })));
      }
    }
  }

  close(): void {
    FakeBroadcastChannel.open.delete(this);
  }
}

export const installDialogStubs = (): void => {
  const proto = HTMLDialogElement.prototype;
  proto.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close ??= function close(this: HTMLDialogElement, returnValue?: string) {
    this.removeAttribute("open");
    if (returnValue !== undefined) this.returnValue = returnValue;
    this.dispatchEvent(new Event("close"));
  };
};
