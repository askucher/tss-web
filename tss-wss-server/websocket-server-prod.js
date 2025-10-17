const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
// Prefer .env, else env.development/env.production
(() => {
  const envDotFile = path.join(__dirname, '.env');
  const envByMode = path.join(
    __dirname,
    process.env.NODE_ENV === 'production' ? 'env.production' : 'env.development'
  );
  if (fs.existsSync(envDotFile)) {
    dotenv.config({ path: envDotFile });
  } else if (fs.existsSync(envByMode)) {
    dotenv.config({ path: envByMode });
  } else {
    dotenv.config();
  }
})();
const express = require('express');
const https = require('https');
const WebSocket = require('ws');
const url = require('url');

// ----------------------------
// 🔐 SSL CERTIFICATE CONFIG
// ----------------------------
// Replace with your actual certificate paths from Let's Encrypt or provider
const sslOptions = {
  key: fs.readFileSync(process.env.SSL_KEY_PATH),
  cert: fs.readFileSync(process.env.SSL_CERT_PATH),
};

// ----------------------------
// 🌐 EXPRESS APP SETUP
// ----------------------------
const app = express();
app.use(express.static('public'));

// ----------------------------
// ⚙️ HTTPS SERVER
// ----------------------------
const server = https.createServer(sslOptions, app);

// ----------------------------
// 🔌 WEBSOCKET SERVER (WSS)
// ----------------------------
const wss = new WebSocket.Server({ server, path: process.env.WS_PATH || '/ws' });

// ----------------------------
// 📦 DATA STRUCTURES
// ----------------------------
const sessions = new Map();
const clients = new Map();

class WebSocketServer {

  handleConnection(ws, request) {

    const ip = request.socket.remoteAddress;
    const parsedUrl = url.parse(request.url, true);
    const query = parsedUrl.query;

    // Extract and validate parameters
    const { session, peer, type } = query;
    console.log('Query =>', query);
    const client = {
      session,
      peer,
      ip,
      ws,
      sessions: new Set()
    };

    if (type == 'create') {
      clients.set(peer, client);
      this.createSession(client, session);
    }
    else if (type == 'join') {
      clients.set(peer, client);
      this.joinSession(client, session);
    }

    // Set up message handler
    ws.on('message', (data) => this.handleMessage(data, client));
    ws.on('close', () => this.handleDisconnect(client));
    ws.on('error', (error) => this.handleError(error, client));
  }

  handleMessage(data, client) {
    try {
      const message = JSON.parse(data);
      console.log(`📨 From client ${client.peer}:`, message);

      switch (message.type) {
        case 'leave_session':
          this.leaveSession(client, message.session);
          break;

        case 'keygen:progress':
          this.broadcastToSession(message.sessionCode, {
            type: 'keygen:progress',
            from: client.peer,
            peers: [...sessions.get(message.sessionCode)],
            sessionCode: message.sessionCode,
            timestamp: Date.now()
          });
          break;

        case 'address':
          this.broadcastToSession(message.sessionCode, {
            type: 'address',
            from: client.peer,
            sessionCode: message.sessionCode,
            data: {
              address: message.data.address
            },
            timestamp: Date.now()
          });
          break;

        case 'sign:request':
          this.broadcastToSession(message.sessionCode, {
            type: 'sign:request',
            from: client.peer,
            sessionCode: message.sessionCode,
            data: message.data,
            timestamp: Date.now()
          }, client.peer);
          break;

        case 'sign:accepted':
          this.broadcastToSession(message.sessionCode, {
            type: 'sign:accepted',
            from: client.peer,
            sessionCode: message.sessionCode,
            data: message.data,
            timestamp: Date.now()
          }, client.peer);
          break;

        case 'sign:rejected':
          this.broadcastToSession(message.sessionCode, {
            type: 'sign:rejected',
            from: client.peer,
            sessionCode: message.sessionCode,
            data: message.data,
            timestamp: Date.now()
          }, client.peer);
          break;

        case 'sign:process':
          this.broadcastToSession(message.sessionCode, {
            type: 'sign:process',
            sessionCode: message.sessionCode,
            peers: [...sessions.get(message.sessionCode)],
            data: message.data,
            timestamp: Date.now()
          });
          break;

        case 'sign:complete':
          this.broadcastToSession(message.sessionCode, {
            type: 'sign:complete',
            sessionCode: message.sessionCode,
            data: message.data,
            timestamp: Date.now()
          }, client.peer);
          break;

        case 'sign:another':
          this.broadcastToSession(message.sessionCode, {
            type: 'sign:another',
            sessionCode: message.sessionCode,
            data: message.data,
            timestamp: Date.now()
          }, client.peer);
          break;

        case 'ping':
          this.sendToClient(client.ws, {
            type: 'pong',
            timestamp: Date.now()
          });
          break;

        default:
          this.sendToClient(client.ws, {
            type: 'error',
            message: `Unknown message type: ${message.type}`,
            timestamp: Date.now()
          });
      }
    } catch (error) {
      console.error(`💥 Error processing message from client ${client.id}:`, error);
      this.sendToClient(client.ws, {
        type: 'error',
        message: 'Invalid JSON message',
        timestamp: Date.now()
      });
    }
  }

  createSession(client, sessionName) {

    if (!sessions.has(sessionName)) {
      sessions.set(sessionName, new Set());
    }

    sessions.get(sessionName).add(client.peer);
    client.sessions.add(sessionName);

    this.sendToClient(client.ws, {
      type: 'session:created',
      sessionCode: sessionName,
      peerId: client.peer,
      timestamp: Date.now()
    });

    console.log('sessions =>', sessions);
  }


  joinSession(client, sessionName) {
    if (!sessions.has(sessionName)) {
      sessions.set(sessionName, new Set());
    }

    sessions.get(sessionName).add(client.peer);
    client.sessions.add(sessionName);

    this.sendToClient(client.ws, {
      type: 'peer:joined',
      sessionCode: sessionName,
      peerId: client.peer,
      peers: [...sessions.get(sessionName)],
      timestamp: Date.now()
    });

    this.broadcastToSession(sessionName, {
      type: 'peer:joined',
      sessionCode: sessionName,
      peerId: client.peer,
      peers: [...sessions.get(sessionName)],
      timestamp: Date.now()
    }, client.peer);

    console.log('sessions =>', sessions);
  }

  leaveSession(client, sessionName) {
    if (sessions.has(sessionName)) {
      sessions.get(sessionName).delete(client.peer);

      client.sessions.delete(sessionName);

      this.broadcastToSession(sessionName, {
        type: 'peer:left',
        sessionCode: sessionName,
        peerId: client.peer,
        peers: [...sessions.get(sessionName)],
        timestamp: Date.now()
      });
    }
  }

  broadcastToSession(sessionName, message, excludeClientId = null) {
    if (sessions.has(sessionName)) {
      sessions.get(sessionName).forEach(peerId => {
        if (peerId !== excludeClientId) {
          const client = clients.get(peerId);
          if (client && client.ws.readyState === WebSocket.OPEN) {
            this.sendToClient(client.ws, message);
          }
        }
      });
    }
  }

  broadcastToAll(message, excludeClientId = null) {
    clients.forEach((client, id) => {
      if (id !== excludeClientId && client.ws.readyState === WebSocket.OPEN) {
        this.sendToClient(client.ws, message);
      }
    });
  }

  sendToClient(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  handleDisconnect(client) {
    console.log(`❌ Client ${client.peer} disconnected`);

    // Leave all sessions
    client.sessions.forEach(sessionName => {
      this.leaveSession(client, sessionName);
    });

    clients.delete(client.peer);

    // Notify all clients
    // this.broadcastToAll({
    //     type: 'user-disconnected',
    //     sessionCode: client.session,
    //     peerId: client.peer,
    //     peers: [...sessions.get(client.session)],
    //     timestamp: Date.now()
    // }, client.peer);
  }

  handleError(error, client) {
    console.error(`💥 Error with client ${client.id}:`, error);
  }

  getStats() {
    return {
      totalClients: clients.size,
      totalSessions: sessions.size,
      sessions: Array.from(sessions.entries()).map(([name, sessionClients]) => ({
        name,
        clientCount: sessionClients.size
      })),
      connectedClients: Array.from(clients.values()).map(client => ({
        id: client.id,
        ip: client.ip,
        sessions: Array.from(client.sessions)
      }))
    };
  }
}

// Initialize
const wsServer = new WebSocketServer();
wss.on('connection', (ws, req) => wsServer.handleConnection(ws, req));

// API routes
app.get('/api/stats', (_, res) => res.json(wsServer.getStats()));
app.get('/api/health', (_, res) => res.json({ status: 'ok', time: Date.now() }));

// ----------------------------
// 🚀 START HTTPS + WSS SERVER
// ----------------------------
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || `https://localhost:${PORT}`;
const WS_PATH = process.env.WS_PATH || '/ws';
server.listen(PORT, HOST, () => {
  console.log(`✅ HTTPS/WSS Server running on ${PUBLIC_BASE_URL}`);
  console.log(`🔌 WebSocket endpoint: ${PUBLIC_BASE_URL.replace('https://', 'wss://')}${WS_PATH}`);
});
