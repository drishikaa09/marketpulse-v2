const { Server } = require('socket.io');
const { getActiveUserFromToken } = require('./socketAuth');
const { setSocketServer } = require('../services/socketService');

const authenticateSocket = async (socket) => {
  const { token } = socket.handshake.auth || {};
  if (typeof token !== 'string' || !token) {
    throw new Error('Authentication required');
  }
  const user = await getActiveUserFromToken(token);
  if (!user) throw new Error('Authentication required');
  socket.data.userId = String(user._id);
};

const createSocketServer = (httpServer, allowedOrigins) => {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed'));
        }
      },
    },
  });

  io.use(async (socket, next) => {
    try {
      await authenticateSocket(socket);
      return next();
    } catch {
      return next(new Error('Authentication required'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });
  setSocketServer(io);
  return io;
};

module.exports = {
  createSocketServer,
  authenticateSocket,
};
