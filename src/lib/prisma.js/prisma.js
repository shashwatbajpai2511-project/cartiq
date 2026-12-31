const { PrismaClient } = require('@prisma/client');

// One client for the whole app instead of creating a new one in every route file.
const prisma = new PrismaClient();

module.exports = prisma;


