export type MessageMap = Record<string, any>;

type Envelope =
  | {
      type: "event";
      event: string;
      payload: unknown;
    }
  | {
      type: "request";
      id: string;
      event: string;
      payload: unknown;
    }
  | {
      type: "response";
      id: string;
      payload: unknown;
      error?: string;
    };

type Handler = (payload: any) => any | Promise<any>;

export class Iframer<Send extends MessageMap, Receive extends MessageMap> {
  private handlers = new Map<string, Handler>();
  private pending = new Map<
    string,
    {
      resolve(v: any): void;
      reject(err: any): void;
    }
  >();
  private target: Window;
  private targetOrigin: string;
  private idPrefix = Math.random().toString(36).slice(2);
  private idCounter = 0;

  constructor(target: Window, targetOrigin: string = "*") {
    this.target = target;
    this.targetOrigin = targetOrigin;
    window.addEventListener("message", this.onMessage);
  }

  destroy() {
    window.removeEventListener("message", this.onMessage);
  }

  emit<K extends keyof Send>(event: K, payload: Send[K]) {
    const msg: Envelope = {
      type: "event",
      event: event as string,
      payload,
    };

    this.target.postMessage(msg, this.targetOrigin);
  }

  request<K extends keyof Send, R = unknown>(event: K, payload: Send[K]): Promise<R> {
    const id = `${this.idPrefix}-${++this.idCounter}`;

    const msg: Envelope = {
      type: "request",
      id,
      event: event as string,
      payload,
    };

    return new Promise<R>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.target.postMessage(msg, this.targetOrigin);
    });
  }

  on<K extends keyof Receive>(event: K, handler: (payload: Receive[K]) => any | Promise<any>) {
    this.handlers.set(event as string, handler);

    return () => {
      this.handlers.delete(event as string);
    };
  }

  private onMessage = async (e: MessageEvent) => {
    const msg = e.data as Envelope;

    if (!msg || typeof msg !== "object") return;

    switch (msg.type) {
      case "event": {
        const handler = this.handlers.get(msg.event);
        if (handler) {
          await handler(msg.payload);
        }
        break;
      }

      case "request": {
        const handler = this.handlers.get(msg.event);

        if (!handler) return;

        try {
          const result = await handler(msg.payload);

          this.target.postMessage(
            {
              type: "response",
              id: msg.id,
              payload: result,
            },
            this.targetOrigin,
          );
        } catch (err) {
          this.target.postMessage(
            {
              type: "response",
              id: msg.id,
              error: String(err),
            },
            this.targetOrigin,
          );
        }

        break;
      }

      case "response": {
        const pending = this.pending.get(msg.id);
        if (!pending) return;

        this.pending.delete(msg.id);

        if (msg.error) {
          pending.reject(new Error(msg.error));
        } else {
          pending.resolve(msg.payload);
        }

        break;
      }
    }
  };
}
