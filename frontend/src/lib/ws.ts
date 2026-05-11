const WS_BASE = import.meta.env.VITE_WS_URL ?? "ws://localhost:8000";

export type WsEvent = {
  event: string;
  payload: unknown;
};

type Listener = (e: WsEvent) => void;

class WsClient {
  private socket: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private retry = 0;
  private token: string | null = null;
  private intentionalClose = false;

  connect(token: string) {
    this.token = token;
    this.intentionalClose = false;
    this.open();
  }

  disconnect() {
    this.intentionalClose = true;
    this.socket?.close();
    this.socket = null;
  }

  on(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private open() {
    if (!this.token) return;
    const url = `${WS_BASE}/ws?token=${encodeURIComponent(this.token)}`;
    try {
      this.socket = new WebSocket(url);
    } catch (err) {
      // Constructor can throw on invalid URL — never let that break login.
      // eslint-disable-next-line no-console
      console.warn("WebSocket construction failed:", err);
      return;
    }

    this.socket.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as WsEvent;
        this.listeners.forEach((l) => l(data));
      } catch {
        /* ignore */
      }
    };

    this.socket.onclose = () => {
      if (this.intentionalClose) return;
      const delay = Math.min(1000 * 2 ** this.retry++, 15_000);
      setTimeout(() => this.open(), delay);
    };

    this.socket.onerror = () => {
      // Network failure shouldn't bubble — onclose will retry.
    };

    this.socket.onopen = () => {
      this.retry = 0;
    };
  }
}

export const ws = new WsClient();
