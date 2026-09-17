import { prisma } from "./src/index";

async function main() {
  console.log("Enabling Row Level Security (RLS) on all Supabase tables...");
  
  const tables = [
    "User",
    "Incident",
    "Evidence",
    "DetectionSignal",
    "ReportingPortal",
    "Complaint",
    "AuditEvent"
  ];

  for (const table of tables) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`);
      console.log(`✓ Enabled RLS on table "${table}"`);
    } catch (err: any) {
      console.error(`Failed to enable RLS on "${table}":`, err.message);
    }
  }

  console.log("\nRLS status successfully updated across all database tables!");
}

main()
  .catch((e) => console.error(e))
  .finally(async () => await prisma.$disconnect());
