const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('admin123', 10);

  await prisma.user.upsert({
    where: { email: 'admin@cartiq.local' },
    update: {},
    create: {
      name: 'CartIQ Admin',
      email: 'admin@cartiq.local',
      passwordHash,
      role: 'ADMIN',
    },
  });

  const products = [
    {
      name: 'Wireless Headphones',
      description: 'Noise-cancelling over-ear headphones',
      price: 4999,
      stock: 25,
    },
    {
      name: 'Mechanical Keyboard',
      description: 'Hot-swappable mechanical keyboard',
      price: 3499,
      stock: 40,
    },
    {
      name: 'USB-C Hub',
      description: '7-in-1 USB-C hub with HDMI and card reader',
      price: 1999,
      stock: 60,
    },
  ];

  for (const product of products) {
    const existing = await prisma.product.findFirst({
      where: { name: product.name },
    });
    if (!existing) {
      await prisma.product.create({ data: product });
    }
  }
}

main()
  .then(() => console.log('Seed complete'))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
