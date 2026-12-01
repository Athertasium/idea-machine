import { createGenerateHandler } from "@/lib/handler";
import { serverDeps } from "@/lib/server-deps";

export const maxDuration = 60;

const handler = createGenerateHandler(serverDeps);

export async function POST(request: Request): Promise<Response> {
  return handler(request);
}
