const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

const players = new Map();
const colors = ["#7c3aed","#06b6d4","#22c55e","#f59e0b","#ef4444","#ec4899"];

io.on("connection", socket => {
  const player = {
    id: socket.id,
    name: `Player ${players.size + 1}`,
    x: 400 + Math.random() * 400,
    y: 220 + Math.random() * 220,
    color: colors[players.size % colors.length],
    score: 0
  };
  players.set(socket.id, player);
  socket.emit("welcome", player);
  io.emit("players", [...players.values()]);

  socket.on("setName", name => {
    const p = players.get(socket.id);
    if (!p) return;
    p.name = String(name || "").trim().slice(0, 16) || p.name;
    io.emit("players", [...players.values()]);
  });

  socket.on("move", ({x,y}) => {
    const p = players.get(socket.id);
    if (!p) return;
    p.x = Math.max(20, Math.min(780, Number(x) || p.x));
    p.y = Math.max(20, Math.min(420, Number(y) || p.y));
    io.emit("players", [...players.values()]);
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    io.emit("players", [...players.values()]);
  });
});

server.listen(PORT, () => console.log(`Roaz Arena running on port ${PORT}`));