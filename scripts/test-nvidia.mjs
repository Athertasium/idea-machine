// Smoke test for the NVIDIA endpoint. Usage: node --env-file=.env.local scripts/test-nvidia.mjs
const key = process.env.NVIDIA_API_KEY;
const model = process.env.NVIDIA_MODEL || "nvidia/nemotron-3.5-bolt-e4b";
if (!key) {
  console.error("NVIDIA_API_KEY missing (run with --env-file=.env.local)");
  process.exit(1);
}

const started = Date.now();
const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify({
    model,
    messages: [{ role: "user", content: "Which number is larger, 9.11 or 9.8? Answer in one sentence." }],
    temperature: 1,
    top_p: 0.95,
    max_tokens: 1024,
    seed: 42,
    stream: false,
    chat_template_kwargs: { enable_thinking: true },
  }),
});

const body = await res.text();
console.log(`HTTP ${res.status} in ${Date.now() - started}ms`);
try {
  const json = JSON.parse(body);
  const msg = json.choices?.[0]?.message ?? {};
  console.log("model:", json.model);
  console.log("reasoning:", (msg.reasoning_content ?? msg.reasoning ?? "").slice(0, 300) || "(none)");
  console.log("answer:", msg.content);
  console.log("usage:", JSON.stringify(json.usage));
} catch {
  console.log(body.slice(0, 1000));
}
