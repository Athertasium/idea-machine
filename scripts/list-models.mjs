// List chat models available to a key. Usage: node --env-file=.env.local scripts/list-models.mjs [ENV_VAR]
const key = process.env[process.argv[2] ?? "NVIDIA_API_KEY"];
const res = await fetch("https://integrate.api.nvidia.com/v1/models", {
  headers: { Authorization: `Bearer ${key}` },
  signal: AbortSignal.timeout(30_000),
});
const list = await res.json();
console.log((list.data ?? []).map((m) => m.id).sort().join("\n"));
