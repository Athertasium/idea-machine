import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { ConfigError, createClaudeModel, generateIdeas, type IdeaModel } from "./generate";
import { clientKey, createGenerateHandler, MAX_BODY_BYTES } from "./handler";
import { createRateLimiter } from "./rate-limit";
import type { ModelOutput } from "./schema";

const output: ModelOutput = {
  titles: [{ title: "Rain Over Bandra", angle: "Place-led" }],
  description: "First rain.",
  hashtags: ["monsoon"],
  thumbnailText: ["FIRST RAIN"],
};

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function setup(model: IdeaModel, limit = 100) {
  const logError = vi.fn();
  const handle = createGenerateHandler({
    getModel: () => model,
    limiter: createRateLimiter(limit, 60_000),
    logError,
  });
  return { handle, logError };
}

const valid = { topic: "Monsoon in Mumbai", kind: "song" };

describe("POST /api/generate handler", () => {
  it("returns normalised ideas on success", async () => {
    const model = vi.fn<IdeaModel>().mockResolvedValue(output);
    const { handle } = setup(model);
    const res = await handle(post(valid));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.hashtags).toEqual(["#monsoon"]);
    expect(model).toHaveBeenCalledWith({ topic: "Monsoon in Mumbai", kind: "song", vibe: "" });
  });

  it("rejects non-JSON and invalid input with 400", async () => {
    const { handle } = setup(vi.fn());
    expect((await handle(post("not json"))).status).toBe(400);
    const res = await handle(post({ topic: "x", kind: "song" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/at least/);
  });

  it("rate limits per client", async () => {
    const { handle } = setup(vi.fn<IdeaModel>().mockResolvedValue(output), 1);
    await handle(post(valid, { "x-forwarded-for": "1.1.1.1" }));
    const blocked = await handle(post(valid, { "x-forwarded-for": "1.1.1.1" }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("60");
  });

  it("hides a missing key from clients but logs it", async () => {
    const logError = vi.fn();
    const handle = createGenerateHandler({
      getModel: () => {
        throw new ConfigError("ANTHROPIC_API_KEY is not set on the server.");
      },
      limiter: createRateLimiter(10, 1000),
      logError,
    });
    const res = await handle(post(valid));
    expect(res.status).toBe(503);
    expect((await res.json()).error).not.toMatch(/ANTHROPIC|KEY/i);
    expect(logError).toHaveBeenCalledWith(expect.any(String), expect.any(ConfigError));
  });

  it("rejects oversized bodies with 413", async () => {
    const { handle } = setup(vi.fn());
    const big = { topic: "x".repeat(MAX_BODY_BYTES), kind: "song" };
    expect((await handle(post(big))).status).toBe(413);
    const declared = post(valid, { "content-length": String(MAX_BODY_BYTES + 1) });
    expect((await handle(declared)).status).toBe(413);
  });

  it("maps upstream errors without leaking details", async () => {
    const cases: Array<[unknown, number]> = [
      [new Anthropic.RateLimitError(429, undefined, "rate", new Headers()), 503],
      [new Anthropic.APIConnectionTimeoutError(), 504],
      [new Anthropic.AuthenticationError(401, undefined, "auth", new Headers()), 503],
      [new Anthropic.InternalServerError(500, undefined, "boom", new Headers()), 502],
      [new Error("secret internal detail"), 500],
    ];
    for (const [error, status] of cases) {
      const { handle, logError } = setup(vi.fn<IdeaModel>().mockRejectedValue(error));
      const res = await handle(post(valid));
      expect(res.status).toBe(status);
      expect((await res.json()).error).not.toMatch(/secret/);
      expect(logError).toHaveBeenCalled();
    }
  });

  it("treats a null model result as a failure", async () => {
    const { handle } = setup(vi.fn<IdeaModel>().mockResolvedValue(null));
    expect((await handle(post(valid))).status).toBe(500);
  });
});

describe("clientKey", () => {
  it("prefers platform headers over client-controlled x-forwarded-for", () => {
    expect(
      clientKey(post({}, { "x-vercel-forwarded-for": "7.7.7.7", "x-forwarded-for": "spoofed" })),
    ).toBe("7.7.7.7");
    expect(clientKey(post({}, { "x-real-ip": "8.8.8.8", "x-forwarded-for": "spoofed" }))).toBe("8.8.8.8");
    expect(clientKey(post({}, { "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientKey(post({}))).toBe("anonymous");
  });
});

describe("generate", () => {
  it("createClaudeModel requires a key", () => {
    expect(() => createClaudeModel("")).toThrow(ConfigError);
    expect(typeof createClaudeModel("test-key")).toBe("function");
  });

  it("generateIdeas normalises model output", async () => {
    const ideas = await generateIdeas({ topic: "rain", kind: "film", vibe: "" }, async () => output);
    expect(ideas.titles[0]?.length).toBe(16);
  });
});
