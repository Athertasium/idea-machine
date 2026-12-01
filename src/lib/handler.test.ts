import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { StructuredClient, StructuredRequest } from "./ai";
import { ConfigError, createClaudeClient, generateIdeas, generateRiffs } from "./generate";
import { clientKey, createGenerateHandler, createRiffHandler, MAX_BODY_BYTES } from "./handler";
import { createRateLimiter } from "./rate-limit";
import type { ModelOutput, RiffOutput } from "./schema";

const output: ModelOutput = {
  titles: [{ title: "Rain Over Bandra", angle: "Place-led" }],
  description: { hook: "First rain.", body: "", credits: [], subscribe: "" },
  hashtags: ["monsoon"],
  thumbnailText: ["FIRST RAIN"],
};

const riffOutput: RiffOutput = {
  titles: [
    { title: "Rain Over Bandra", angle: "same as original" },
    { title: "Bandra, First Rain", angle: "shorter" },
    { title: "When Rain Finds Bandra", angle: "adds motion" },
  ],
};

/** A fake client that returns `value` and records each request. */
function fakeClient(value: unknown) {
  const calls: Array<StructuredRequest<unknown>> = [];
  const client = (async (request: StructuredRequest<unknown>) => {
    calls.push(request);
    if (value instanceof Error) throw value;
    return value;
  }) as StructuredClient;
  return { client, calls };
}

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function setup(client: StructuredClient, limit = 100) {
  const logError = vi.fn();
  const handle = createGenerateHandler({
    getClient: () => client,
    limiter: createRateLimiter(limit, 60_000),
    logError,
  });
  return { handle, logError };
}

const valid = { topic: "Monsoon in Mumbai", kind: "song" };

describe("POST /api/generate handler", () => {
  it("returns normalised ideas on success", async () => {
    const { client, calls } = fakeClient(output);
    const res = await setup(client).handle(post(valid));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.hashtags).toEqual(["#monsoon"]);
    expect(calls[0]?.name).toBe("youtube_ideas");
    expect(calls[0]?.user).toContain("<topic>Monsoon in Mumbai</topic>");
    expect(calls[0]?.user).toContain("in English");
  });

  it("passes the chosen language into the prompt", async () => {
    const { client, calls } = fakeClient(output);
    await setup(client).handle(post({ ...valid, language: "hinglish" }));
    expect(calls[0]?.user).toContain("Hinglish");
  });

  it("rejects non-JSON and invalid input with 400", async () => {
    const { handle } = setup(fakeClient(output).client);
    expect((await handle(post("not json"))).status).toBe(400);
    const res = await handle(post({ topic: "x", kind: "song" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/at least/);
    expect((await handle(post({ ...valid, language: "fr" }))).status).toBe(400);
  });

  it("rate limits per client", async () => {
    const { handle } = setup(fakeClient(output).client, 1);
    await handle(post(valid, { "x-forwarded-for": "1.1.1.1" }));
    const blocked = await handle(post(valid, { "x-forwarded-for": "1.1.1.1" }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("60");
  });

  it("hides a missing key from clients but logs it", async () => {
    const logError = vi.fn();
    const handle = createGenerateHandler({
      getClient: () => {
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
    const { handle } = setup(fakeClient(output).client);
    const big = { topic: "x".repeat(MAX_BODY_BYTES), kind: "song" };
    expect((await handle(post(big))).status).toBe(413);
    const declared = post(valid, { "content-length": String(MAX_BODY_BYTES + 1) });
    expect((await handle(declared)).status).toBe(413);
  });

  it("maps upstream errors without leaking details", async () => {
    const cases: Array<[Error, number]> = [
      [new Anthropic.RateLimitError(429, undefined, "rate", new Headers()), 503],
      [new Anthropic.APIConnectionTimeoutError(), 504],
      [new Anthropic.AuthenticationError(401, undefined, "auth", new Headers()), 503],
      [new Anthropic.InternalServerError(500, undefined, "boom", new Headers()), 502],
      [new Error("secret internal detail"), 500],
    ];
    for (const [error, status] of cases) {
      const { handle, logError } = setup(fakeClient(error).client);
      const res = await handle(post(valid));
      expect(res.status).toBe(status);
      expect((await res.json()).error).not.toMatch(/secret/);
      expect(logError).toHaveBeenCalled();
    }
  });

  it("treats a null model result as a failure", async () => {
    const { handle } = setup(fakeClient(null).client);
    expect((await handle(post(valid))).status).toBe(500);
  });
});

describe("POST /api/riff handler", () => {
  function riffSetup(value: unknown) {
    const { client, calls } = fakeClient(value);
    const handle = createRiffHandler({ getClient: () => client, limiter: createRateLimiter(10, 1000) });
    return { handle, calls };
  }

  it("returns variations without the original title", async () => {
    const { handle, calls } = riffSetup(riffOutput);
    const res = await handle(post({ ...valid, title: "Rain Over Bandra" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.titles.map((t: { title: string }) => t.title)).toEqual([
      "Bandra, First Rain",
      "When Rain Finds Bandra",
    ]);
    expect(calls[0]?.name).toBe("title_riffs");
    expect(calls[0]?.user).toContain("<title>Rain Over Bandra</title>");
  });

  it("requires a title", async () => {
    const { handle } = riffSetup(riffOutput);
    const res = await handle(post({ ...valid, title: "  " }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/title/i);
  });

  it("fails when every variation repeats the original", async () => {
    const { handle } = riffSetup({ titles: [{ title: "rain over bandra", angle: "x" }] });
    expect((await handle(post({ ...valid, title: "Rain Over Bandra" }))).status).toBe(500);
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
  const input = { topic: "rain", kind: "film" as const, vibe: "", language: "en" as const };

  it("createClaudeClient requires a key", () => {
    expect(() => createClaudeClient("")).toThrow(ConfigError);
    expect(typeof createClaudeClient("test-key")).toBe("function");
  });

  it("generateIdeas normalises model output", async () => {
    const ideas = await generateIdeas(input, fakeClient(output).client);
    expect(ideas.titles[0]?.length).toBe(16);
  });

  it("generateRiffs rejects unusable output", async () => {
    await expect(generateRiffs({ ...input, title: "x" }, fakeClient(null).client)).rejects.toThrow(/JSON/);
  });
});
