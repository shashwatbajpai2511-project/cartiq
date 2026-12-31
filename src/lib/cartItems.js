// Checkout sends items as [{ productId, quantity }]. The same product can
// appear twice if the client is buggy, so merge duplicates before we touch
// stock. Sorting by productId also means two checkouts lock rows in the
// same order, which avoids deadlocks.
function normaliseItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Cart is empty');
  }
  const byProduct = new Map();
  for (const item of items) {
    const quantity = Number(item && item.quantity);
    if (!item || !item.productId || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Each item needs a productId and a quantity of at least 1');
    }
    byProduct.set(item.productId, (byProduct.get(item.productId) || 0) + quantity);
  }
  return [...byProduct.entries()]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((a, b) => a.productId.localeCompare(b.productId));
}
module.exports = { normaliseItems };
