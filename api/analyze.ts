import type { IncomingMessage, ServerResponse } from 'node:http';
import { processAnalyzeRequest } from '../server/analyzeHandler.ts';

type ServerlessRequest = IncomingMessage & {
  body?: unknown;
};

type ServerlessResponse = ServerResponse & {
  status?: (code: number) => ServerlessResponse;
  json?: (payload: unknown) => void;
};

const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(res: ServerlessResponse, status: number, body: unknown): void {
  if (typeof res.status === 'function') {
    const nextRes = res.status(status);
    if (typeof nextRes.json === 'function') {
      nextRes.json(body);
      return;
    }
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: ServerlessRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  let parsedBody: unknown = {};
  try {
    parsedBody = await readJsonBody(req);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Request payload is too large.' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const result = await processAnalyzeRequest(parsedBody);
  sendJson(res, result.status, result.body);
}
