import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const repoRoot = process.cwd();
const schemasDir = path.join(repoRoot, "contracts", "events", "schemas");
const examplesDir = path.join(repoRoot, "contracts", "events", "examples");

const ajv = new Ajv2020({
  allErrors: true,
  strict: true
});
addFormats(ajv);

const schemaFiles = readdirSync(schemasDir).filter((fileName) => fileName.endsWith(".schema.json")).sort();
if (schemaFiles.length === 0) {
  throw new Error("No event schemas were found under contracts/events/schemas.");
}

for (const schemaFile of schemaFiles) {
  const schemaPath = path.join(schemasDir, schemaFile);
  const eventName = schemaFile.replace(/\.schema\.json$/u, "");
  const examplePath = path.join(examplesDir, `${eventName}.json`);
  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
  const example = JSON.parse(readFileSync(examplePath, "utf8"));
  const validate = ajv.compile(schema);
  const valid = validate(example);

  if (!valid) {
    const details = (validate.errors ?? [])
      .map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`)
      .join("; ");
    throw new Error(`Event example ${eventName}.json does not satisfy ${schemaFile}: ${details}`);
  }

  process.stdout.write(`validated event contract ${eventName}\n`);
}
