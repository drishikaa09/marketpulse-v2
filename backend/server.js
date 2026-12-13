const path = require('path');
const http = require('http');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = require('./app');
const connectDB = require('./config/db');
const { getAllowedOrigins } = require('./utils/cors');
const { createSocketServer } = require('./utils/socketServer');
const { startDueSoonScheduler } = require('./services/notificationScheduler');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  const server = http.createServer(app);
  const io = createSocketServer(server, getAllowedOrigins());
  const dueSoonTimer = startDueSoonScheduler();
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  const shutdown = () => {
    if (dueSoonTimer) clearInterval(dueSoonTimer);
    io.close(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
};

startServer();
