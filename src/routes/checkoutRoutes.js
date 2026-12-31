const express = require('express');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const prisma = require('../lib/prismaClient');
const { requireAuth } = require('../middleware/authMiddleware');
const { normaliseItems } = require('../lib/cartItems');
const { expiryFrom } = require('../services/reservationService');
const router = express.Router();
function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) return null;
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}
// Creates the order and holds the stock for 10 minutes. Stock is reduced
// straight away, so Product.stock always means "available to buy now".
// The row lock (FOR UPDATE) is the important part: without it two people
// could both read stock = 1 and both check out the last item.
router.post('/', requireAuth, async (req, res, next) => {
  let items;
  try {
    items = normaliseItems(req.body.items);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const lines = [];
      let total = 0;
      for (const item of items) {
        const rows = await tx.$queryRaw`SELECT id, name, price, stock FROM "Product" WHERE id = ${item.productId} FOR UPDATE`;
        const product = rows[0];
        if (!product) {
          const err = new Error('One of the products no longer exists');
          err.status = 404;
          throw err;
        }
        if (product.stock < item.quantity) {
          const err = new Error(`Only ${product.stock} left of ${product.name}`);
          err.status = 409;
          throw err;
        }
        await tx.product.update({
          where: { id: product.id },
          data: { stock: { decrement: item.quantity } },
        });
        total += Number(product.price) * item.quantity;
        lines.push({ productId: product.id, quantity: item.quantity, price: Number(product.price) });
      }
      const order = await tx.order.create({
        data: {
          userId: req.user.sub,
          total,
          status: 'PENDING',
          items: { create: lines },
        },
      });
      const reservation = await tx.reservation.create({
        data: {
          userId: req.user.sub,
          orderId: order.id,
          status: 'ACTIVE',
          expiresAt: expiryFrom(new Date()),
        },
      });
      return { order, reservation };
    });
    // Razorpay is optional for local testing. Without keys the reservation
    // still works, the client just cannot take a real payment.
    const razorpay = razorpayClient();
    if (!razorpay) {
      return res.status(201).json({
        order: result.order,
        reservation: result.reservation,
        razorpayOrder: null,
        message: 'Stock reserved for 10 minutes. Razorpay keys are not set, so payment is skipped in this setup.',
      });
    }
    const razorpayOrder = await razorpay.orders.create({
      amount: Math.round(Number(result.order.total) * 100),
      currency: 'INR',
      receipt: result.order.id,
    });
    await prisma.order.update({
      where: { id: result.order.id },
      data: { razorpayOrderId: razorpayOrder.id },
    });
    return res.status(201).json({
      order: result.order,
      reservation: result.reservation,
      razorpayOrder,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});
// Razorpay signs "order_id|payment_id" with our secret. We recompute the
// signature instead of trusting the browser saying payment succeeded.
router.post('/verify', requireAuth, async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing payment details' });
    }
    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    const valid =
      expected.length === razorpay_signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));
    if (!valid) return res.status(400).json({ error: 'Payment signature did not match' });
    const order = await prisma.order.findFirst({
      where: { razorpayOrderId: razorpay_order_id, userId: req.user.sub },
      include: { reservation: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'PAID') return res.json({ order, message: 'Already paid' });
    if (!order.reservation || order.reservation.status !== 'ACTIVE') {
      return res.status(410).json({ error: 'This reservation has expired, please check out again' });
    }
    const paid = await prisma.$transaction(async (tx) => {
      await tx.reservation.update({
        where: { id: order.reservation.id },
        data: { status: 'CONFIRMED' },
      });
      return tx.order.update({
        where: { id: order.id },
        data: { status: 'PAID', razorpayPaymentId: razorpay_payment_id },
      });
    });
    return res.json({ order: paid, message: 'Payment confirmed' });
  } catch (err) {
    return next(err);
  }
});
// Lets a customer give up a hold early instead of waiting for it to expire.
router.post('/:orderId/cancel', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.orderId, userId: req.user.sub },
      include: { items: true, reservation: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status !== 'PENDING' || !order.reservation || order.reservation.status !== 'ACTIVE') {
      return res.status(409).json({ error: 'This order can no longer be cancelled' });
    }
    await prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
      }
      await tx.reservation.update({
        where: { id: order.reservation.id },
        data: { status: 'RELEASED' },
      });
      await tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });
    });
    return res.json({ message: 'Reservation cancelled and stock released' });
  } catch (err) {
    return next(err);
  }
});
module.exports = router;
