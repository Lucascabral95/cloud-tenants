import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import yaml from "js-yaml";

const repoRoot = process.cwd();
const openApiPath = path.join(repoRoot, "contracts", "openapi", "gateway", "v1", "openapi.yaml");
const documentText = readFileSync(openApiPath, "utf8");
const document = yaml.load(documentText);

if (!document || typeof document !== "object") {
  throw new Error("OpenAPI document could not be parsed.");
}

const requiredPaths = [
  "/auth/login",
  "/auth/refresh",
  "/dashboard/summary",
  "/projects",
  "/usage/current",
  "/billing/upgrade",
  "/audit/logs"
];

const typedDocument = document;
if (typeof typedDocument.openapi !== "string" || !typedDocument.openapi.startsWith("3.")) {
  throw new Error("OpenAPI document must declare a supported 3.x version.");
}
if (!typedDocument.info?.title || !typedDocument.info?.version) {
  throw new Error("OpenAPI document must define info.title and info.version.");
}
if (!typedDocument.components?.securitySchemes?.bearerAuth) {
  throw new Error("OpenAPI document must define components.securitySchemes.bearerAuth.");
}
if (!typedDocument.paths || typeof typedDocument.paths !== "object") {
  throw new Error("OpenAPI document must define paths.");
}

for (const requiredPath of requiredPaths) {
  if (!(requiredPath in typedDocument.paths)) {
    throw new Error(`OpenAPI document is missing the required path ${requiredPath}.`);
  }
}

const supportedMethods = ["get", "post", "put", "patch", "delete"];
const operationIds = new Set();

for (const [route, pathItem] of Object.entries(typedDocument.paths)) {
  if (!pathItem || typeof pathItem !== "object") {
    throw new Error(`OpenAPI path ${route} is invalid.`);
  }

  for (const method of supportedMethods) {
    const operation = pathItem[method];
    if (!operation) {
      continue;
    }

    if (typeof operation.operationId !== "string" || operation.operationId.trim() === "") {
      throw new Error(`OpenAPI operation ${method.toUpperCase()} ${route} must define operationId.`);
    }
    if (operationIds.has(operation.operationId)) {
      throw new Error(`OpenAPI operationId ${operation.operationId} is duplicated.`);
    }
    operationIds.add(operation.operationId);

    const responses = operation.responses;
    if (!responses || typeof responses !== "object" || Object.keys(responses).length === 0) {
      throw new Error(`OpenAPI operation ${method.toUpperCase()} ${route} must define at least one response.`);
    }
  }
}

process.stdout.write(`validated openapi document ${path.relative(repoRoot, openApiPath)}\n`);
