const prisma = require('../lib/prismaClient');
const HOLD_MINUTES = 10;
function expiryFrom(date) {
  return new Date(date.getTime() + HOLD_MINUTES * 60 * 1000);
}
// Stock is taken off Product.stock when a reservation is made, so giving it
// back here is what makes the item buyable again. Each reservation is handled
// in its own transaction and re-checked inside it, so running this twice (or
// two server copies at once) does not return the same stock twice.
async function releaseExpiredReservations(now = new Date()) {
  const expired = await prisma.reservation.findMany({
    where: { status: 'ACTIVE', expiresAt: { lt: now } },
    include: { order: { include: { items: true } } },
  });
  let released = 0;
  for (const reservation of expired) {
    const done = await prisma.$transaction(async (tx) => {
      const current = await tx.reservation.findUnique({ where: { id: reservation.id } });
      if (!current || current.status !== 'ACTIVE') return false;
      for (const item of reservation.order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
      }
      await tx.reservation.update({
        where: { id: reservation.id },
        data: { status: 'EXPIRED' },
      });
      await tx.order.updateMany({
        where: { id: reservation.orderId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      return true;
    });
    if (done) released += 1;
  }
  return released;
}
module.exports = { HOLD_MINUTES, expiryFrom, releaseExpiredReservations };
