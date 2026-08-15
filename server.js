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
const colors = [0x8b5cf6,0x06b6d4,0x22c55e,0xf59e0b,0xef4444,0xec4899,0x3b82f6,0x14b8a6];

function spawn() {
  return {
    x: (Math.random()*24)-12,
    y: 1,
    z: (Math.random()*18)-9
  };
}

io.on("connection", socket => {
  const pos = spawn();
  const player = {
    id: socket.id,
    name: `Player${players.size+1}`,
    x: pos.x, y: pos.y, z: pos.z,
    rot: 0,
    color: colors[players.size % colors.length],
    hp: 100,
    score: 0
  };

  players.set(socket.id, player);
  socket.emit("welcome", player);
  io.emit("players", [...players.values()]);

  socket.on("setName", name => {
    const p = players.get(socket.id);
    if (!p) return;
    p.name = String(name || "").trim().slice(0,16) || p.name;
    io.emit("players", [...players.values()]);
  });

  socket.on("move", d => {
    const p = players.get(socket.id);
    if (!p) return;
    const x = Number(d.x), z = Number(d.z), rot = Number(d.rot);
    if (Number.isFinite(x)) p.x = Math.max(-18, Math.min(18, x));
    if (Number.isFinite(z)) p.z = Math.max(-12, Math.min(12, z));
    if (Number.isFinite(rot)) p.rot = rot;
    p.y = 1;
    io.emit("players", [...players.values()]);
  });

  socket.on("shoot", d => {
    const shooter = players.get(socket.id);
    if (!shooter) return;
    const tx = Number(d.x), tz = Number(d.z);
    if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;

    // Simple server-side hit check for this prototype.
    let hit = null;
    let best = 1.7;
    for (const p of players.values()) {
      if (p.id === shooter.id) continue;
      const dist = Math.hypot(p.x - tx, p.z - tz);
      if (dist < best) { best = dist; hit = p; }
    }

    io.emit("shot", {from: shooter.id, x: shooter.x, z: shooter.z, tx, tz});

    if (hit) {
      hit.hp -= 25;
      if (hit.hp <= 0) {
        shooter.score += 1;
        const s = spawn();
        hit.x = s.x; hit.z = s.z; hit.hp = 100;
        io.emit("elimination", {killer: shooter.name, victim: hit.name});
      }
      io.emit("players", [...players.values()]);
    }
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    io.emit("players", [...players.values()]);
  });
});

server.listen(PORT, () => console.log(`Roaz Arena 3D running on port ${PORT}`));