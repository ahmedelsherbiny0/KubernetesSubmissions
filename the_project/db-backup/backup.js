const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { Storage } = require("@google-cloud/storage");

function requireEnv(name) {
  const value = (process.env[name] || "").trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function main() {
  const host = requireEnv("POSTGRES_HOST");
  const port = (process.env.POSTGRES_PORT || "5432").trim();
  const user = requireEnv("POSTGRES_USER");
  const password = requireEnv("POSTGRES_PASSWORD");
  const database = requireEnv("POSTGRES_DB");
  const bucketName = requireEnv("GCS_BUCKET");
  const emulatorHost = (process.env.STORAGE_EMULATOR_HOST || "").trim();

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `backup-${database}-${timestamp}.sql`;
  const dumpPath = path.join("/tmp", fileName);

  try {
    console.log(`Starting pg_dump for database "${database}" on ${host}:${port}...`);
    execFileSync(
      "pg_dump",
      ["-h", host, "-p", port, "-U", user, "-d", database, "-f", dumpPath],
      {
        env: { ...process.env, PGPASSWORD: password },
        stdio: "inherit",
      }
    );

    const { size } = fs.statSync(dumpPath);
    console.log(`Dump created at ${dumpPath} (${size} bytes).`);

    let storage;
    if (emulatorHost) {
      // Clear STORAGE_EMULATOR_HOST and credentials so @google-cloud/storage uses
      // apiEndpoint + /storage/v1 without auth (its own comment recommends apiEndpoint).
      delete process.env.STORAGE_EMULATOR_HOST;
      delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      storage = new Storage({
        apiEndpoint: emulatorHost,
        projectId: process.env.GCP_PROJECT_ID || "local-emulator",
      });
      console.log(`Using GCS emulator at ${emulatorHost}.`);

      const bucket = storage.bucket(bucketName);
      const [exists] = await bucket.exists();
      if (!exists) {
        console.log(`Bucket "${bucketName}" not found in emulator; creating it...`);
        await storage.createBucket(bucketName);
      }
    } else {
      const credsPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim();
      if (credsPath && !fs.existsSync(credsPath)) {
        // Fall back to GKE Workload Identity / ADC if the optional key secret isn't mounted.
        console.log(
          `Credentials file "${credsPath}" not found; falling back to Application Default Credentials / Workload Identity.`
        );
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      }
      storage = new Storage();
    }

    await storage.bucket(bucketName).upload(dumpPath, {
      destination: fileName,
      resumable: false,
      contentType: "application/sql",
    });

    console.log(`Backup uploaded successfully to gs://${bucketName}/${fileName}`);
  } finally {
    if (fs.existsSync(dumpPath)) {
      fs.unlinkSync(dumpPath);
    }
  }
}

main().catch((err) => {
  console.error("Database backup failed:", err);
  process.exit(1);
});
