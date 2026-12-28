// PAANIPURI MADNESS — Zero-Dependency WebSocket Room-Code Relay Server
// By Ayushman Choudhary Productions
// Runs locally (`node server.js`) OR free on Render / Railway / Fly.io!
// Supports BOTH Desktop/Android WebSockets AND WebGL browser wss:// sockets.

const http = require("http");
const crypto = require("crypto");

const PORT = process.env.PORT || 8080;
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/** @type {Map<string, Set<Client>>} */
const rooms = new Map();

class Client {
  constructor(socket) {
    this.socket = socket;
    this.room = null;
    this.name = "Chef";
    this.isHost = false;
    this.buffer = Buffer.alloc(0);
    this.alive = true;
  }
  send(obj) {
    try {
      const payload = Buffer.from(JSON.stringify(obj), "utf8");
      const len = payload.length;
      let header;
      if (len < 126) {
        header = Buffer.from([0x81, len]);
      } else if (len < 65536) {
        header = Buffer.alloc(4);
        header[0] = 0x81;
        header[1] = 126;
        header.writeUInt16BE(len, 2);
      } else {
        header = Buffer.alloc(10);
        header[0] = 0x81;
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
      }
      this.socket.write(Buffer.concat([header, payload]));
    } catch (_) {
      this.close();
    }
  }
  close() {
    if (!this.alive) return;
    this.alive = false;
    try { this.socket.end(); } catch (_) {}
    leaveRoom(this);
  }
}

function leaveRoom(client) {
  if (!client.room) return;
  const set = rooms.get(client.room);
  if (!set) { client.room = null; return; }
  set.delete(client);
  for (const peer of set) {
    peer.send({ type: "peer_left", room: client.room, peerName: client.name });
  }
  if (set.size === 0) rooms.delete(client.room);
  client.room = null;
}

function broadcast(roomCode, sender, obj) {
  const set = rooms.get(roomCode);
  if (!set) return;
  for (const peer of set) {
    if (peer !== sender) peer.send(obj);
  }
}

function handleMessage(client, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch (_) { return; }
  if (!msg || !msg.type) return;

  const code = String(msg.room || "").trim().toUpperCase();
  if (msg.name) client.name = String(msg.name).slice(0, 20);

  switch (msg.type) {
    case "create": {
      leaveRoom(client);
      if (!code) { client.send({ type: "error", message: "Invalid room code." }); return; }
      const set = new Set([client]);
      rooms.set(code, set);
      client.room = code;
      client.isHost = true;
      client.send({ type: "created", room: code, name: client.name, isHost: true });
      console.log(`[ROOM +] ${code} hosted by ${client.name}`);
      break;
    }
    case "join": {
      leaveRoom(client);
      const set = rooms.get(code);
      if (!set || set.size === 0) {
        client.send({ type: "error", message: `Room ${code} not found!` });
        return;
      }
      if (set.size >= 4) {
        client.send({ type: "error", message: `Room ${code} is full (max 4).` });
        return;
      }
      const host = [...set][0];
      set.add(client);
      client.room = code;
      client.isHost = false;
      client.send({ type: "joined", room: code, peerName: host.name });
      broadcast(code, client, { type: "peer_joined", room: code, peerName: client.name });
      console.log(`[ROOM =] ${client.name} joined ${code} (${set.size} players)`);
      break;
    }
    case "start":
    case "pos":
    case "serve":
    case "state": {
      if (client.room) broadcast(client.room, client, msg);
      break;
    }
    default:
      break;
  }
}

function parseFrames(client, chunk) {
  client.buffer = Buffer.concat([client.buffer, chunk]);
  while (client.buffer.length >= 2) {
    const byte1 = client.buffer[0];
    const byte2 = client.buffer[1];
    const opcode = byte1 & 0x0f;
    const masked = (byte2 & 0x80) !== 0;
    let payloadLen = byte2 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (client.buffer.length < 4) return;
      payloadLen = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (client.buffer.length < 10) return;
      payloadLen = Number(client.buffer.readBigUInt64BE(2));
      offset = 10;
    }

    const maskLen = masked ? 4 : 0;
    if (client.buffer.length < offset + maskLen + payloadLen) return;

    let payload = client.buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
    if (masked) {
      const mask = client.buffer.subarray(offset, offset + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ mask[i & 3];
      payload = unmasked;
    }

    client.buffer = client.buffer.subarray(offset + maskLen + payloadLen);

    if (opcode === 0x8) { client.close(); return; } // Close
    if (opcode === 0x9) { // Ping -> Pong
      try { client.socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); } catch (_) {}
      continue;
    }
    if (opcode === 0x1) {
      handleMessage(client, payload.toString("utf8"));
    }
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, game: "Paanipuri Madness" }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Paanipuri Madness Multiplayer Relay Server is running!\nConnect via WebSocket (ws:// or wss://).\n");
});

server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash("sha1").update(key + WS_GUID).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
    "Upgrade: websocket\r\n" +
    "Connection: Upgrade\r\n" +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const client = new Client(socket);
  socket.on("data", (chunk) => parseFrames(client, chunk));
  socket.on("close", () => client.close());
  socket.on("error", () => client.close());
});

server.listen(PORT, () => {
  console.log(`Paanipuri Madness Relay Server listening on port ${PORT}`);
});
