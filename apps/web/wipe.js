const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    await prisma.incident.deleteMany();
    console.log("Deleted all incidents.");
}

main().catch(console.error).finally(() => prisma.$disconnect());
