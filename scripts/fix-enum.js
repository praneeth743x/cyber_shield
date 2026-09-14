const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "ComplaintStatus" ADD VALUE IF NOT EXISTS 'SIMULATED'`);
    console.log("Added SIMULATED to ComplaintStatus");
  } catch (e) { console.log(e.message); }
  
  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "ComplaintStatus" ADD VALUE IF NOT EXISTS 'PREPARED'`);
    console.log("Added PREPARED to ComplaintStatus");
  } catch (e) { console.log(e.message); }
  
  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "ComplaintStatus" ADD VALUE IF NOT EXISTS 'SUBMITTING'`);
    console.log("Added SUBMITTING to ComplaintStatus");
  } catch (e) { console.log(e.message); }
}
main().finally(() => prisma.$disconnect());
