# CartIQ

CartIQ is an e-commerce inventory reservation system built to prevent overselling during high-demand checkouts. When a customer starts checkout, CartIQ places a transactional 10-minute hold on the requested stock so the same item cannot be promised to two buyers at once.

## Screenshots

### Storefront

![CartIQ storefront](docs/storefront.png)

### Admin analytics

![CartIQ admin analytics](docs/admin-analytics.png)

## How it works

- **Transactional stock holds:** Reservations are created inside a database transaction using `SELECT ... FOR UPDATE` row locking, so concurrent checkouts serialise on the inventory row instead of racing.
- **10-minute holds:** A reservation holds stock for 10 minutes while the customer pays. Holds that expire without payment are released back to available inventory.
- **No overselling:** Available stock is only decremented against confirmed reservations, keeping inventory counts consistent under load.

## Tech stack

- **Backend:** Node.js and Express
- **Database:** PostgreSQL with Prisma ORM
- **Frontend:** React
- **Authentication:** JWT with bcrypt password hashing
- **Payments:** Razorpay
- **Admin:** Analytics dashboard for orders, reservations, and inventory

## Getting started

### Prerequisites

- Node.js (LTS)
- PostgreSQL
- A Razorpay account for payment keys

### Installation

```bash
git clone https://github.com/shashwatbajpai2511-project/cartiq.git
cd cartiq
npm install
```

### Configuration

Copy the example environment file and fill in your own values:

```bash
cp .env.example .env
```

### Database

```bash
npx prisma migrate dev
npx prisma db seed
```

### Running

```bash
npm start
```

For the client:

```bash
cd client
npm install
npm run dev
```

## Project structure

```text
cartiq/
├── client/          # React frontend
│   └── src/
├── docs/            # Screenshots
├── prisma/          # Prisma schema and seed
└── src/             # Express API
```

## Author

Shashwat Bajpai
