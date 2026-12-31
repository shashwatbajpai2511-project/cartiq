const express = require('express');
const prisma = require('../lib/prismaClient');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');
const router = express.Router();
router.get('/', async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({ orderBy: { createdAt: 'desc' } });
    return res.json(products);
  } catch (err) {
    return next(err);
  }
});
router.get('/:id', async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    return res.json(product);
  } catch (err) {
    return next(err);
  }
});
// Only an admin can add products. Customers just browse and check out.
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { name, description, price, stock, imageUrl } = req.body;
    if (!name || price === undefined || stock === undefined) {
      return res.status(400).json({ error: 'Name, price and stock are required' });
    }
    if (Number(price) < 0 || !Number.isInteger(Number(stock)) || Number(stock) < 0) {
      return res.status(400).json({ error: 'Price and stock must not be negative' });
    }
    const product = await prisma.product.create({
      data: { name, description, price: Number(price), stock: Number(stock), imageUrl },
    });
    return res.status(201).json(product);
  } catch (err) {
    return next(err);
  }
});
module.exports = router;
