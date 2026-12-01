import { describe, expect, it, vi } from "vitest";
import { ConfigError, isTimeoutError, ProviderError } from "./errors";
import { createDefaultClient } from "./generate";
import { createGenerateHandler } from "./handler";
import {
  createNvidiaClient,
  defaultNvidiaOptions,
  extractJson,
  NVIDIA_URL,
  parseCompletion,
} from "./nvidia";
import { createRateLimiter } from "./rate-limit";
import { modelOutputSchema } from "./schema";

const output = {
  titles: [{ title: "Rain on Tin Roofs", angle: "Imagery" }],
  description: {
    hook: "Lo-fi for wet afternoons.",
    body: "Rain on tin.",
    credits: [{ role: "Music", name: "[artist]" }],
    subscribe: "Subscribe.",
  },
  hashtags: ["#lofi"],
  thumbnailText: ["RAIN"],
};

const completion = (content: string | null) => ({ choices: [{ message: { content } }] });
const input = { topic: "rainy lo-fi", kind: "song" as const, vibe: "" };
const request = {
  name: "youtube_ideas",
  system: "SYSTEM",
  user: "<topic>rainy lo-fi</topic>",
  schema: modelOutputSchema,
  temperature: 0.5,
};

function fakeFetch(body: unknown, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
}

describe("extractJson", () => {
  it("handles plain, fenced and noisy JSON", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a":1} hope that helps')).toEqual({ a: 1 });
    expect(extractJson("no json here")).toBeNull();
    expect(extractJson("{broken")).toBeNull();
    expect(extractJson("{ not: valid }")).toBeNull();
  });
});

describe("parseCompletion", () => {
  it("returns validated output or null", () => {
    expect(parseCompletion(completion(JSON.stringify(output)), modelOutputSchema)).toEqual(output);
    expect(parseCompletion(completion('{"titles": "wrong"}'), modelOutputSchema)).toBeNull();
    expect(parseCompletion(completion(null), modelOutputSchema)).toBeNull();
    expect(parseCompletion({ choices: [] }, modelOutputSchema)).toBeNull();
    expect(parseCompletion("garbage", modelOutputSchema)).toBeNull();
  });
});

describe("createNvidiaClient", () => {
  it("requires a key", () => {
    expect(() => createNvidiaClient("")).toThrow(ConfigError);
  });

  it("sends a structured-output request and parses the reply", async () => {
    const fetchImpl = fakeFetch(completion(JSON.stringify(output)));
    const client = createNvidiaClient("test-key", "some/model", fetchImpl);
    await expect(client(request)).resolves.toEqual(output);

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(NVIDIA_URL);
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("some/model");
    expect(body.stream).toBe(false);
    expect(body.temperature).toBe(0.5);
    expect(body.max_tokens).toBe(2048);
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.name).toBe("youtube_ideas");
    expect(body.response_format.json_schema.schema.required).toContain("titles");
    expect(body.messages).toEqual([
      { role: "system", content: "SYSTEM" },
      { role: "user", content: "<topic>rainy lo-fi</topic>" },
    ]);
  });

  it("applies per-model options: temperature override and extra body fields", async () => {
    const fetchImpl = fakeFetch(completion(JSON.stringify(output)));
    const client = createNvidiaClient("k", "other/model", fetchImpl, {
      temperature: 1.1,
      extraBody: { reasoning_effort: "low" },
    });
    await client(request);
    const body = JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body));
    expect(body.temperature).toBe(1.1);
    expect(body.reasoning_effort).toBe("low");
    expect(body.chat_template_kwargs).toBeUndefined();
  });

  it("defaultNvidiaOptions turns Nemotron thinking off unless an effort is set", () => {
    expect(defaultNvidiaOptions("nvidia/nemotron-3.5-lightning-30b-a3b")).toEqual({
      extraBody: { chat_template_kwargs: { enable_thinking: false } },
    });
    expect(defaultNvidiaOptions("moonshotai/kimi-k3.1-pro")).toEqual({});
    expect(defaultNvidiaOptions("any/model", "high")).toEqual({ extraBody: { reasoning_effort: "high" } });
  });

  it("throws ProviderError with the HTTP status on failure", async () => {
    const client = createNvidiaClient("k", undefined, fakeFetch("Unauthorized", 401));
    await expect(client(request)).rejects.toMatchObject({ name: "ProviderError", status: 401 });
  });
});

describe("handler maps NVIDIA failures", () => {
  it.each([
    [new ProviderError("x", 429), 503],
    [new ProviderError("x", 401), 503],
    [new ProviderError("x", 500), 502],
    [Object.assign(new Error("t"), { name: "TimeoutError" }), 504],
  ])("%s -> %i", async (error, status) => {
    const handle = createGenerateHandler({
      getClient: () => vi.fn().mockRejectedValue(error),
      limiter: createRateLimiter(10, 1000),
    });
    const res = await handle(
      new Request("http://x/api/generate", { method: "POST", body: JSON.stringify(input) }),
    );
    expect(res.status).toBe(status);
  });

  it("isTimeoutError only matches timeout/abort errors", () => {
    expect(isTimeoutError(Object.assign(new Error(), { name: "AbortError" }))).toBe(true);
    expect(isTimeoutError(new Error("nope"))).toBe(false);
    expect(isTimeoutError("TimeoutError")).toBe(false);
  });
});

describe("createDefaultClient", () => {
  it("prefers NVIDIA, falls back to Claude, else throws", () => {
    expect(typeof createDefaultClient({ NVIDIA_API_KEY: "n" })).toBe("function");
    expect(typeof createDefaultClient({ ANTHROPIC_API_KEY: "a" })).toBe("function");
    expect(() => createDefaultClient({})).toThrow(ConfigError);
  });
});
