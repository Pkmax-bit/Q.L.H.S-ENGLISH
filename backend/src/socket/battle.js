const { createBattle } = require('../services/battle.service');
const store = require('../services/battleStore.service');

let battle;

/** Nối phòng kéo co vào một kết nối đã xác thực. Người chơi là ai luôn lấy từ token, không nhận từ client. */
const registerBattle = (io, socket) => {
  if (!socket.user?.id) return;
  battle = battle || createBattle((userId, state) => io.to(`user:${userId}`).emit('battle:state', state), store);

  const on = (event, handle) => socket.on(event, async (payload, ack) => {
    let result;
    try {
      result = await handle(payload && typeof payload === 'object' ? payload : {});
    } catch (err) {
      console.error(`${event} lỗi:`, err);
      result = { ok: false, message: 'Có lỗi xảy ra, thử lại nhé' };
    }
    if (typeof ack === 'function') ack(result);
  });

  on('battle:host', (data) => battle.host(socket.user, data));
  on('battle:control', (data) => battle.control(socket.user, data));
  on('battle:sets', () => battle.sets(socket.user));
  on('battle:use-set', (data) => battle.useSet(socket.user, data));
  on('battle:history', () => battle.history(socket.user));
  on('battle:join', (data) => battle.join(socket.user, data, socket.id));
  on('battle:answer', (data) => battle.answer(socket.user, data));
  on('battle:boost', () => battle.boost(socket.user));
  on('battle:leave', () => battle.disconnect(socket.user.id, socket.id));
  socket.on('disconnect', () => battle.disconnect(socket.user.id, socket.id));
};

module.exports = { registerBattle, getBattle: () => battle };
