interface SessionMessage {
  type: 'session:created' |
   'peer:joined' | 
   'peer:left' | 
   'keygen:progress' | 
   'address' | 
   'sign:request' | 
   'sign:accepted' | 
   'sign:rejected' | 
   'sign:process' | 
   'sign:complete' |
   'sign:another';
  sessionCode: string;
  peerId?: string;
  data?: any;
}

const WS_URL = import.meta.env.VITE_WS_SERVER_URL || 'ws://localhost:3000/ws';

class WebSocketService {
  private ws: WebSocket | null = null;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private sessionCode: string = '';
  private peerId: string = '';
  private type: string = '';
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;
  private reconnectTimeout: number | null = null;

  connect(sessionCode: string, peerId: string, type: string) {
    this.sessionCode = sessionCode;
    this.peerId = peerId;
    this.type = type;

    const wsUrl = `${WS_URL}?session=${sessionCode}&peer=${peerId}&type=${type}`;
    
    console.log(`[WebSocket] Connecting to: ${wsUrl}`);
    
    try {
      this.ws = new WebSocket(wsUrl);
      
      this.ws.onopen = () => {
        console.log(`[WebSocket] Connected - Session: ${sessionCode}, Peer: ${peerId}`);
        this.reconnectAttempts = 0;
        
        // Send a ping every 30 seconds to keep connection alive
        setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30000);
      };
      
      this.ws.onmessage = (event) => {
        try {
          const message: SessionMessage = JSON.parse(event.data);
          // console.log('[WebSocket] Received message:', message);
          
          this.notifyListeners(message.type, message);
        } catch (error) {
          console.error('[WebSocket] Error parsing message:', error);
        }
      };
      
      this.ws.onerror = (error) => {
        console.error('[WebSocket] Error:', error);
      };
      
      this.ws.onclose = (event) => {
        console.log(`[WebSocket] Disconnected - Code: ${event.code}, Reason: ${event.reason}`);
        this.ws = null;
        
        // Attempt to reconnect if not a normal closure
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 10000);
          console.log(`[WebSocket] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
          
          this.reconnectTimeout = window.setTimeout(() => {
            this.connect(this.sessionCode, this.peerId, this.type);
          }, delay);
        }
      };
    } catch (error) {
      console.error('[WebSocket] Failed to create WebSocket:', error);
    }
  }

  send(message: SessionMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      console.log('[WebSocket] Sending message:', message);
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('[WebSocket] Not connected, message not sent:', message);
    }
  }

  on(eventType: string, callback: (data: any) => void) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(callback);
  }

  off(eventType: string, callback: (data: any) => void) {
    const callbacks = this.listeners.get(eventType);
    if (callbacks) {
      callbacks.delete(callback);
    }
  }

  private notifyListeners(eventType: string, data: any) {
    const callbacks = this.listeners.get(eventType);
    if (callbacks) {
      callbacks.forEach(callback => callback(data));
    }
  }

  disconnect() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    
    if (this.ws) {
      console.log('[WebSocket] Disconnecting...');
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    this.listeners.clear();
  }
}

export const websocketService = new WebSocketService();

