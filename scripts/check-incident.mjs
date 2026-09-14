import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const inc = await prisma.incident.findUnique({
    where: { id: 'cmu0ckr9y000vc5nw1fe5d4dq' },
    include: { audits: true, complaints: true }
  });
  console.log(JSON.stringify(inc, null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
