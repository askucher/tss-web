import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

interface ConnectedClient {
  socket: WebSocket;
  sessionCode: string;
  peerId: string;
}

const sessions = new Map<string, Set<ConnectedClient>>();

serve(async (req) => {
  const { headers } = req;
  const upgradeHeader = headers.get("upgrade") || "";

  if (upgradeHeader.toLowerCase() !== "websocket") {
    return new Response("Expected WebSocket connection", { status: 400 });
  }

  const url = new URL(req.url);
  const sessionCode = url.searchParams.get("session");
  const peerId = url.searchParams.get("peer");

  if (!sessionCode || !peerId) {
    return new Response("Missing session or peer parameter", { status: 400 });
  }

  const { socket, response } = Deno.upgradeWebSocket(req);

  const client: ConnectedClient = {
    socket,
    sessionCode,
    peerId,
  };

  socket.onopen = () => {
    console.log(`[Relay] Client connected - Session: ${sessionCode}, Peer: ${peerId}`);
    
    // Add client to session
    if (!sessions.has(sessionCode)) {
      sessions.set(sessionCode, new Set());
    }
    const sessionClients = sessions.get(sessionCode)!;
    
    // Send existing peers to the new client
    sessionClients.forEach((existingClient) => {
      if (existingClient.peerId !== peerId) {
        socket.send(JSON.stringify({
          type: 'peer_join',
          sessionCode,
          peerId: existingClient.peerId,
        }));
        console.log(`[Relay] Sent existing peer ${existingClient.peerId} to new peer ${peerId}`);
      }
    });
    
    sessionClients.add(client);

    // Notify all OTHER peers about the new peer
    const message = {
      type: 'peer_join',
      sessionCode,
      peerId,
    };
    broadcastToSession(sessionCode, message, client);
    
    console.log(`[Relay] Session ${sessionCode} now has ${sessionClients.size} peers`);
  };

  socket.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      
      // Ignore ping messages
      if (message.type === 'ping') {
        return;
      }
      
      console.log(`[Relay] Message from ${peerId}:`, message);
      
      // Broadcast to all peers in the same session except sender
      broadcastToSession(sessionCode, message, client);
    } catch (error) {
      console.error('[Relay] Error parsing message:', error);
    }
  };

  socket.onclose = () => {
    console.log(`[Relay] Client disconnected - Session: ${sessionCode}, Peer: ${peerId}`);
    
    // Remove client from session
    const sessionClients = sessions.get(sessionCode);
    if (sessionClients) {
      sessionClients.delete(client);
      
      if (sessionClients.size === 0) {
        sessions.delete(sessionCode);
        console.log(`[Relay] Session ${sessionCode} removed (no more peers)`);
      } else {
        // Notify remaining peers about peer leaving
        const message = {
          type: 'peer_leave',
          sessionCode,
          peerId,
        };
        broadcastToSession(sessionCode, message, null);
        console.log(`[Relay] Session ${sessionCode} now has ${sessionClients.size} peers`);
      }
    }
  };

  socket.onerror = (error) => {
    console.error(`[Relay] WebSocket error for peer ${peerId}:`, error);
  };

  return response;
});

function broadcastToSession(
  sessionCode: string,
  message: any,
  excludeClient: ConnectedClient | null
) {
  const sessionClients = sessions.get(sessionCode);
  if (!sessionClients) return;

  const messageStr = JSON.stringify(message);
  
  sessionClients.forEach((client) => {
    // Don't send message back to sender
    if (excludeClient && client.peerId === excludeClient.peerId) {
      return;
    }
    
    if (client.socket.readyState === WebSocket.OPEN) {
      try {
        client.socket.send(messageStr);
        console.log(`[Relay] Sent to peer ${client.peerId}`);
      } catch (error) {
        console.error(`[Relay] Error sending to peer ${client.peerId}:`, error);
      }
    }
  });
}
