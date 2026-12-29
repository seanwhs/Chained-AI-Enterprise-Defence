/** Fixtures for the MCP configuration linter — entirely synthetic. */

export const INSECURE_FIXTURE = {
  server: "mcp-sql-01",
  authType: "None",
  url: "http://mcp.internal.example/sse",
  dynamicCredentials: { credentialName: "MCP_ADW_daily", ttlSeconds: 86400, audience: "*" },
  tools: [
    { name: "warehouse.query", scopes: ["*"], admin: false },
    { name: "warehouse.exec", scopes: ["db.*"], admin: true },
  ],
  toolPolicy: "allow-all",
  password: "Synthetic-Weak-Pass-01!",
  session: { binding: "none", shared: true },
  audit: { enabled: false },
  debug: true,
  env: "development",
};

export const HARDENED_FIXTURE = {
  server: "mcp-sql-prod",
  authType: "mtls",
  requireAgentIdentity: true,
  transport: { tls: true, minVersion: "1.2" },
  url: "https://mcp.sql.example/sse",
  tools: [
    { name: "warehouse.read", scopes: ["wh:wh-a:reader"], admin: false },
    { name: "warehouse.exec", scopes: ["wh:wh-a:etl-writer"], admin: false },
  ],
  toolPolicy: "deny-by-default",
  dynamicCredentials: { broker: "vault://pki/mcp-cred-broker", ttlSeconds: 900, audience: "wh-a.sql.example" },
  session: { binding: "mTLS-bound", timeoutMinutes: 30, shared: false, requireAgentIdentity: true },
  audit: { enabled: true, destination: "soc-pipeline", correlationIds: true },
  debug: false,
  env: "production",
};
