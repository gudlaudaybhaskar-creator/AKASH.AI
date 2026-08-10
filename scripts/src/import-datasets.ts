import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { db, pool, datasetsTable, terrainFeaturesTable, lunarLocationsTable } from "../../lib/db/src/index.js";
import { eq } from "drizzle-orm";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "../../data/lunar");
const RAW_DIR = path.join(DATA_DIR, "raw");
const MANIFEST_PATH = path.join(DATA_DIR, "manifest.json");

async function main() {
  if (!db) {
    console.error("Database connection not established. Ensure DATABASE_URL is set in .env.");
    process.exit(1);
  }

  const startTime = Date.now();
  console.log("Starting dataset ingestion...");

  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error("Manifest not found:", MANIFEST_PATH);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
  let datasetsImported = 0;
  let featuresImported = 0;
  let recordsSkipped = 0;
  let recordsFailed = 0;

  for (const entry of manifest) {
    console.log(`Processing dataset: ${entry.filename}`);

    // Insert dataset record idempotently
    const existing = await db.select().from(datasetsTable).where(eq(datasetsTable.name, entry.id)).limit(1);
    let datasetId: number;

    if (existing.length > 0) {
      console.log(`Dataset ${entry.id} already exists. Skipping insertion into datasets table.`);
      datasetId = existing[0].id;
    } else {
      const inserted = await db.insert(datasetsTable).values({
        name: entry.id,
        source: entry.source,
        description: entry.description,
        fileName: entry.filename,
        fileType: entry.format,
        resolution: entry.resolution || null,
        metadata: { original_size_bytes: entry.size_bytes }
      }).returning({ id: datasetsTable.id });
      datasetId = inserted[0].id;
      datasetsImported++;
    }

    const filePath = path.join(RAW_DIR, entry.filename);
    if (!fs.existsSync(filePath)) {
      console.warn(`File not found: ${filePath}, skipping feature ingestion.`);
      recordsFailed++;
      continue;
    }

    // Process feature annotations if applicable
    if (entry.dataset_type === "feature-annotations" || entry.dataset_type === "crater-annotations") {
      const existingFeatures = await db.select({ id: terrainFeaturesTable.id })
        .from(terrainFeaturesTable)
        .where(eq(terrainFeaturesTable.datasetId, datasetId))
        .limit(1);

      if (existingFeatures.length > 0) {
        console.log(`Features for ${entry.id} already imported. Skipping...`);
        recordsSkipped++;
        continue;
      }

      console.log(`Ingesting features for ${entry.filename}...`);
      
      if (entry.format === "csv") {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n").filter(l => l.trim().length > 0);
        let batch = [];
        
        // Skip header line
        for (let i = 1; i < lines.length; i++) {
          const parts = lines[i].split(",");
          if (parts.length >= 5) {
            batch.push({
              datasetId,
              featureType: "rock_or_feature",
              imageFrame: parts[0].trim(),
              x: parseFloat(parts[1]),
              y: parseFloat(parts[2]),
              width: parseFloat(parts[3]),
              height: parseFloat(parts[4]),
            });
          }
          
          if (batch.length === 1000) {
            await db.insert(terrainFeaturesTable).values(batch);
            featuresImported += batch.length;
            batch = [];
          }
        }
        if (batch.length > 0) {
          await db.insert(terrainFeaturesTable).values(batch);
          featuresImported += batch.length;
        }
      } else if (entry.format === "json" || entry.format === "json-lines") {
        const content = fs.readFileSync(filePath, "utf-8");
        let jsonData = [];
        try {
          jsonData = JSON.parse(content);
        } catch (e) {
          console.error(`Failed to parse JSON for ${entry.filename}.`, e);
          recordsFailed++;
          continue;
        }

        if (!Array.isArray(jsonData)) {
          jsonData = [jsonData];
        }

        let batch = [];
        for (const item of jsonData) {
          if (item.annotations && Array.isArray(item.annotations)) {
             for (const ann of item.annotations) {
                for (const result of ann.result || []) {
                   if (result.type === "ellipselabels" && result.value) {
                     batch.push({
                       datasetId,
                       featureType: "crater",
                       imageFrame: item.file_upload || "unknown",
                       x: result.value.x,
                       y: result.value.y,
                       radiusX: result.value.radiusX,
                       radiusY: result.value.radiusY,
                       rotation: result.value.rotation,
                     });
                   }
                }
             }
          } else if (item.result && Array.isArray(item.result)) {
            // Direct label studio format
             for (const result of item.result) {
                 if (result.type === "ellipselabels" && result.value) {
                     batch.push({
                       datasetId,
                       featureType: "crater",
                       imageFrame: item.file_upload || "unknown",
                       x: result.value.x,
                       y: result.value.y,
                       radiusX: result.value.radiusX,
                       radiusY: result.value.radiusY,
                       rotation: result.value.rotation,
                     });
                 }
             }
          } else if (item.type === "ellipselabels" && item.value) {
             // flat array of results
             batch.push({
               datasetId,
               featureType: "crater",
               imageFrame: item.image_upload || item.file_upload || "unknown",
               x: item.value.x,
               y: item.value.y,
               radiusX: item.value.radiusX,
               radiusY: item.value.radiusY,
               rotation: item.value.rotation,
             });
          }

          if (batch.length >= 1000) {
            await db.insert(terrainFeaturesTable).values(batch);
            featuresImported += batch.length;
            batch = [];
          }
        }
        
        if (batch.length > 0) {
          await db.insert(terrainFeaturesTable).values(batch);
          featuresImported += batch.length;
        }
      }
    }
  }

  const durationMs = Date.now() - startTime;
  console.log("\n--- INGESTION REPORT ---");
  console.log(`Datasets inserted: ${datasetsImported}`);
  console.log(`Features inserted: ${featuresImported}`);
  console.log(`Datasets skipped (already existed): ${recordsSkipped}`);
  console.log(`Failures: ${recordsFailed}`);
  console.log(`Total time: ${durationMs} ms`);

  // Close pool to allow script to exit
  if (pool) {
    await pool.end();
  }
}

main().catch(e => {
  console.error("Ingestion failed:", e);
  process.exit(1);
});
