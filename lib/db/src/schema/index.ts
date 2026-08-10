import { pgTable, text, serial, integer, doublePrecision, timestamp, jsonb, index } from "drizzle-orm/pg-core";

export const datasetsTable = pgTable("datasets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  source: text("source").notNull(),
  description: text("description"),
  fileName: text("file_name"),
  fileType: text("file_type"),
  resolution: doublePrecision("resolution"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const lunarLocationsTable = pgTable("lunar_locations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  latitude: doublePrecision("latitude"), // Only when explicitly available
  longitude: doublePrecision("longitude"), // Only when explicitly available
  region: text("region"),
  description: text("description"),
  datasetId: integer("dataset_id").references(() => datasetsTable.id),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    datasetIdx: index("lunar_locations_dataset_idx").on(table.datasetId)
  }
});

export const terrainMetadataTable = pgTable("terrain_metadata", {
  id: serial("id").primaryKey(),
  lunarLocationId: integer("lunar_location_id").references(() => lunarLocationsTable.id),
  datasetId: integer("dataset_id").references(() => datasetsTable.id),
  elevationMin: doublePrecision("elevation_min"),
  elevationMax: doublePrecision("elevation_max"),
  elevationMean: doublePrecision("elevation_mean"),
  slopeMean: doublePrecision("slope_mean"),
  roughness: doublePrecision("roughness"),
  terrainType: text("terrain_type"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    lunarLocationIdx: index("terrain_metadata_location_idx").on(table.lunarLocationId),
    datasetIdx: index("terrain_metadata_dataset_idx").on(table.datasetId)
  }
});

export const terrainFeaturesTable = pgTable("terrain_features", {
  id: serial("id").primaryKey(),
  datasetId: integer("dataset_id").references(() => datasetsTable.id),
  featureType: text("feature_type").notNull(), // 'crater', 'rock'
  imageFrame: text("image_frame"), // Frame identifier if available
  x: doublePrecision("x"), // image/frame coordinates
  y: doublePrecision("y"),
  width: doublePrecision("width"),
  height: doublePrecision("height"),
  radiusX: doublePrecision("radius_x"),
  radiusY: doublePrecision("radius_y"),
  rotation: doublePrecision("rotation"),
  latitude: doublePrecision("latitude"), // Geographic coordinates only if explicitly available
  longitude: doublePrecision("longitude"),
  confidence: doublePrecision("confidence"), // Only if source provides
}, (table) => {
  return {
    datasetIdx: index("terrain_features_dataset_idx").on(table.datasetId),
    featureTypeIdx: index("terrain_features_type_idx").on(table.featureType)
  }
});

export const analysesTable = pgTable("analyses", {
  id: serial("id").primaryKey(),
  datasetId: integer("dataset_id").references(() => datasetsTable.id),
  lunarLocationId: integer("lunar_location_id").references(() => lunarLocationsTable.id),
  imageReference: text("image_reference").notNull(),
  analysisResult: jsonb("analysis_result").notNull(),
  confidence: doublePrecision("confidence"),
  model: text("model"),
  status: text("status").notNull(),
  processingTimeMs: integer("processing_time_ms"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => {
  return {
    datasetIdx: index("analyses_dataset_idx").on(table.datasetId),
    lunarLocationIdx: index("analyses_location_idx").on(table.lunarLocationId)
  }
});

export const missionsTable = pgTable("missions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  targetLocationId: integer("target_location_id").references(() => lunarLocationsTable.id),
  missionStatus: text("mission_status").notNull(),
  parameters: jsonb("parameters"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const reportsTable = pgTable("reports", {
  id: serial("id").primaryKey(),
  missionId: integer("mission_id").references(() => missionsTable.id),
  analysisId: integer("analysis_id").references(() => analysesTable.id),
  reportData: jsonb("report_data").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
