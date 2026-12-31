import { useEffect, useMemo, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function App() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [view, setView] = useState('shop');
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/api/products`, { credentials: 'include' })
      .then((response) => response.json())
      .then((data) => setProducts(Array.isArray(data) ? data : data.products || []))
      .catch(() => setMessage('Could not load products.'));
  }, []);

  const total = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0),
    [cart]
  );

  function addToCart(product) {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      if (existing) {
        return current.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...current, { ...product, quantity: 1 }];
    });
  }

  async function checkout() {
    setMessage('Reserving your stock for 10 minutes...');
    try {
      const response = await fetch(`${API_URL}/api/checkout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
        }),
      });
      if (!response.ok) throw new Error('Checkout failed');
      setMessage('Stock reserved. Complete payment to confirm your order.');
      setCart([]);
    } catch {
      setMessage('Checkout failed. Please try again.');
    }
  }

  return (
    <main>
      <header>
        <h1>CartIQ</h1>
        <nav>
          <button onClick={() => setView('shop')}>Shop</button>
          <button onClick={() => setView('cart')}>Cart ({cart.length})</button>
          <button onClick={() => setView('admin')}>Admin</button>
        </nav>
      </header>

      {message && <p>{message}</p>}

      {view === 'shop' && (
        <section>
          <h2>Storefront</h2>
          {products.map((product) => (
            <article key={product.id}>
              <h3>{product.name}</h3>
              <p>{product.description}</p>
              <p>Rs. {product.price} - {product.stock} in stock</p>
              <button disabled={product.stock < 1} onClick={() => addToCart(product)}>
                Add to cart
              </button>
            </article>
          ))}
        </section>
      )}

      {view === 'cart' && (
        <section>
          <h2>Checkout</h2>
          {cart.map((item) => (
            <p key={item.id}>{item.name} x {item.quantity}</p>
          ))}
          <p>Total: Rs. {total}</p>
          <button disabled={cart.length === 0} onClick={checkout}>
            Reserve and pay
          </button>
        </section>
      )}

      {view === 'admin' && (
        <section>
          <h2>Admin analytics</h2>
          <p>Orders, reservations, revenue and low-stock products are shown here for admins.</p>
        </section>
      )}
    </main>
  );
}
