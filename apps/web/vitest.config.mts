import { defineConfig } from "vitest/config";

const alias = { "@": import.meta.dirname };

// Three groups of tests, because two of them need something running:
// - unit:     nothing                       npm test
// - db:       local database and storage    npm run test:db
// - emulator: the Firebase emulators        npm run test:emulators
export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["**/*.test.ts"],
          exclude: ["node_modules/**", ".next/**", "**/*.db.test.ts", "**/*emulator.test.ts"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "db",
          include: ["**/*.db.test.ts"],
          exclude: ["node_modules/**", ".next/**"],
          globalSetup: "./tests/db-setup.ts",
          fileParallelism: false, // the files share one database
          env: {
            APP_ENV: "test",
            DATABASE_URL: "postgresql://arcurate_app:local_app_only@127.0.0.1:5432/arcurate_test",
            FIREBASE_PROJECT_ID: "demo-arcurate",
            FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
            FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
            STORAGE_ENDPOINT: "http://127.0.0.1:8333",
            STORAGE_BUCKET: "arcurate-test",
            STORAGE_ACCESS_KEY_ID: "local_storage",
            STORAGE_SECRET_ACCESS_KEY: "local_storage_only",
          },
        },
      },
      {
        resolve: { alias },
        test: {
          name: "emulator",
          include: ["**/*emulator.test.ts"],
          exclude: ["node_modules/**", ".next/**"],
          fileParallelism: false,
        },
      },
    ],
  },
});
