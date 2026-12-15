/**
 * Fills an empty database with the sample policies, for a demo. With --analyse it also maps
 * each one to Annex A, which calls Bedrock once per policy (needs AWS credentials, costs a few
 * cents). A database that already has policies is left alone.
 *
 *   pnpm seed             import the samples
 *   pnpm seed --analyse   import and analyse them
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { connectDatabase } from "./db/client.ts";
import { createServices } from "./services/index.ts";

const SAMPLES = new URL("../../../samples/", import.meta.url);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
const analyse = process.argv.includes("--analyse");

const { db, close } = await connectDatabase(databaseUrl);
try {
  const services = createServices(db);
  const existing = await services.documents.list();
  if (existing.length > 0) {
    console.log(`The database already has policies (${existing.length}); nothing to do.`);
  } else {
    // Word leaves "~$name.docx" lock files beside documents it has open.
    const files = (await readdir(SAMPLES))
      .filter((f) => f.endsWith(".docx") && !f.startsWith("~$"))
      .sort();
    for (const name of files) {
      const bytes = await readFile(join(SAMPLES.pathname, name));
      const { document, warnings } = await services.documents.upload({ name, bytes });
      console.log(
        `Imported ${document.title}${warnings.length ? ` (${warnings.length} warnings)` : ""}`,
      );
      if (analyse) {
        const result = await services.analyses.analyse(document.id);
        console.log(`  analysed: ${result.mappings.length} mapped, ${result.gaps.length} gaps`);
      }
    }
  }
} finally {
  await close();
}
