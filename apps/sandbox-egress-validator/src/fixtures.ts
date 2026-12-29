/** Fixtures for the sandbox egress validator — entirely synthetic. */

export const PERMISSIVE_POLICY = {
  sandboxClass: "user-code-legacy",
  egress: { mode: "allow-all" },
  runtime: {
    nestedExecutionAllowed: true,
    readOnlyRoot: false,
    capabilities: ["SYS_ADMIN", "NET_ADMIN"],
    seccompProfile: null,
    trustedInternalNetwork: true,
  },
  resources: {},
  headerTrust: {
    acceptedForwardedHeaders: ["X-Forwarded-User", "X-Forwarded-Groups"],
    requireSignedHeaders: false,
    identityBinding: "none",
  },
  audit: { enabled: false },
};

export const HARDENED_POLICY = {
  sandboxClass: "user-code-std",
  egress: {
    mode: "allowlist",
    destinations: [{ host: "pypi-mirror.corp.example", port: 443, identityBound: true }],
  },
  runtime: {
    nestedExecutionAllowed: false,
    readOnlyRoot: true,
    capabilities: [],
    seccompProfile: "runtime/default",
    trustedInternalNetwork: false,
  },
  resources: { cpuLimit: "1", memoryMb: 512, maxDurationSeconds: 300 },
  headerTrust: {
    acceptedForwardedHeaders: ["x-request-id"],
    requireSignedHeaders: true,
    identityBinding: "workload",
  },
  audit: { enabled: true, correlationIds: true },
};
