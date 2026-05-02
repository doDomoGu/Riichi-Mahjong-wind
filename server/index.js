require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const gameRoutes = require('./routes/game');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
/** 绑定到所有网卡，局域网内可用本机 IP 访问（如 http://192.168.x.x:PORT） */
const HOST = process.env.HOST || '0.0.0.0';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/games', gameRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, HOST, () => {
  console.log(`Riichi Mahjong Wind server http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') {
    console.log(`LAN: 同一网段设备可用 http://<本机IP>:${PORT} 打开`);
  }
});
