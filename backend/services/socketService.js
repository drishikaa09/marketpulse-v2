let io;

const setSocketServer = (server) => {
  io = server;
};

const emitToUser = (userId, event, payload) => {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
};

module.exports = {
  setSocketServer,
  emitToUser,
};
