# Paanipuri Madness — Multiplayer Relay Server Deployment Guide

This is a **zero-dependency** Node.js WebSocket room-code relay server (`server.js`). Anyone anywhere in the world can enter the same 6-character room code (`PURI42`, etc.) and play together on **WebGL** (Itch / CrazyGames / Poki), **Windows**, or **Android**.

## Option 1: Test Locally (Same Wi-Fi / PC)
```bash
cd MultiplayerServer
node server.js
```
In the game Lobby, leave Relay Server set to `ws://localhost:8080` (or `ws://<YOUR-PC-IP>:8080` for friends on the same Wi-Fi).

## Option 2: Free Public Internet Server (Render.com — Recommended)
1. Push the `MultiplayerServer` folder to a GitHub repo.
2. Go to [Render.com](https://render.com) → **New Web Service** → connect your repo (Free tier).
3. Render automatically reads `render.yaml` (`node server.js`, health check `/health`).
4. Copy your public URL (e.g., `https://paanipuri-madness-relay.onrender.com`).
5. Use **`wss://paanipuri-madness-relay.onrender.com`** as the **Relay Server** URL in the game Lobby (and set it as the default in `MultiplayerManager.cs` before final WebGL/Play Store export!).
