import { describe, expect, it, vi } from "vitest";
import { ConfigError, isTimeoutError, ProviderError } from "./errors";
import { createDefaultModel } from "./generate";
import { createGenerateHandler } from "./handler";
import { createNvidiaModel, extractJson, NVIDIA_URL, parseCompletion } from "./nvidia";
import { createRateLimiter } from "./rate-limit";

const output = {
  titles: [{ title: "Rain on Tin Roofs", angle: "Imagery" }],
  description: "Lo-fi for wet afternoons.",
  hashtags: ["#lofi"],
  thumbnailText: ["RAIN"],
};

const completion = (content: string | null) => ({ choices: [{ message: { content } }] });
const input = { topic: "rainy lo-fi", kind: "song" as const, vibe: "" };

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
    expect(parseCompletion(completion(JSON.stringify(output)))).toEqual(output);
    expect(parseCompletion(completion('{"titles": "wrong"}'))).toBeNull();
    expect(parseCompletion(completion(null))).toBeNull();
    expect(parseCompletion({ choices: [] })).toBeNull();
    expect(parseCompletion("garbage")).toBeNull();
  });
});

describe("createNvidiaModel", () => {
  it("requires a key", () => {
    expect(() => createNvidiaModel("")).toThrow(ConfigError);
  });

  it("sends a structured-output request and parses the reply", async () => {
    const fetchImpl = fakeFetch(completion(JSON.stringify(output)));
    const model = createNvidiaModel("test-key", "some/model", fetchImpl);
    await expect(model(input)).resolves.toEqual(output);

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(NVIDIA_URL);
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("some/model");
    expect(body.stream).toBe(false);
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.schema.required).toContain("titles");
    expect(body.messages[1].content).toContain("<topic>rainy lo-fi</topic>");
  });

  it("throws ProviderError with the HTTP status on failure", async () => {
    const model = createNvidiaModel("k", undefined, fakeFetch("Unauthorized", 401));
    await expect(model(input)).rejects.toMatchObject({ name: "ProviderError", status: 401 });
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
      getModel: () => vi.fn().mockRejectedValue(error),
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

describe("createDefaultModel", () => {
  it("prefers NVIDIA, falls back to Claude, else throws", () => {
    expect(typeof createDefaultModel({ NVIDIA_API_KEY: "n" })).toBe("function");
    expect(typeof createDefaultModel({ ANTHROPIC_API_KEY: "a" })).toBe("function");
    expect(() => createDefaultModel({})).toThrow(ConfigError);
  });
});
