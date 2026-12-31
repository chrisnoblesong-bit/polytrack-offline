// 폴리 러시 온라인 랭킹 API — Vercel Serverless Function + Vercel Blob (private)
// GET    /api/leaderboard?track=<id>            → 해당 트랙 Top 10 (닉네임별 최고 기록)
// GET    /api/leaderboard?track=<id>&ghost=<id> → 해당 기록의 고스트 데이터
// POST   /api/leaderboard                       → 기록 등록 { track, nickname, timeMs, livery, ghost? }
// DELETE /api/leaderboard                       → 본인 제출 기록 삭제 { track, id, deleteToken }
import crypto from 'node:crypto';
import { put, list, get, del } from '@vercel/blob';
import {
  TRACKS, validateSubmission, validateId, validateDeleteToken, publicEntry, rankEntries,
  RateLimiter, clientIpFromHeaders, kstDate, MAX_TOP,
} from './_lib.js';

const PREFIX = 'leaderboard/';
const limiter = new RateLimiter();
const MAX_BODY_BYTES = 140000;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function send(res, status, payload, extra = {}) {
  res.statusCode = status;
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0, must-revalidate',
    ...CORS,
    ...extra,
  };
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(payload));
}
const fail = (res, status, error, message, extra = {}) => send(res, status, { ok: false, error, message }, extra);
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

async function readJsonBody(req) {
  try {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === 'string') {
        if (req.body.length > MAX_BODY_BYTES) return { tooLarge: true };
        try { return { body: JSON.parse(req.body) }; } catch (e) { return { invalid: true }; }
      }
      if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
        return { body: req.body };
      }
    }
  } catch (e) {
    // Vercel 이 잘못된 JSON 본문을 지연 파싱하다 던진 경우 → 400 처리
    return { invalid: true };
  }
  // 스트림에서 직접 읽기 (혹시 파서가 없는 경우)
  return await new Promise((resolve) => {
    let size = 0; const chunks = [];
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) { finish({ tooLarge: true }); try { req.destroy(); } catch (e) {} return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { finish({ body: JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }); }
      catch (e) { finish({ invalid: true }); }
    });
    req.on('error', () => finish({ invalid: true }));
    setTimeout(() => finish({ invalid: true }), 4000);
  });
}

async function listAll(prefix) {
  const out = [];
  let cursor;
  let page = 0;
  do {
    const r = await list({ prefix, limit: 1000, cursor, token: process.env.BLOB_READ_WRITE_TOKEN });
    out.push(...(r.blobs || []));
    cursor = r.hasMore ? r.cursor : undefined;
    page++;
  } while (cursor && page < 5);
  return out;
}

async function fetchEntry(blob) {
  try {
    const r = await get(blob.pathname, { access: 'private', useCache: false, token: process.env.BLOB_READ_WRITE_TOKEN });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    const text = await new Response(r.stream).text();
    const obj = JSON.parse(text);
    if (!obj || typeof obj !== 'object') return null;
    obj._pathname = blob.pathname;
    return obj;
  } catch (e) {
    return null;
  }
}

async function fetchEntries(blobs) {
  const out = [];
  const BATCH = 12;
  for (let i = 0; i < blobs.length; i += BATCH) {
    const chunk = blobs.slice(i, i + BATCH);
    const got = await Promise.all(chunk.map(fetchEntry));
    for (const e of got) if (e) out.push(e);
  }
  return out;
}

async function handleGet(req, res, url) {
  const track = url.searchParams.get('track') || '';
  if (!TRACKS[track]) return fail(res, 400, 'invalid_track', '지원하지 않는 트랙이에요.');
  const ghostId = url.searchParams.get('ghost');
  if (ghostId) {
    if (!validateId(ghostId)) return fail(res, 400, 'invalid_id', '기록 ID가 올바르지 않아요.');
    const blobs = await listAll(PREFIX + track + '/');
    const blob = blobs.find((b) => String(b.pathname).endsWith('-' + ghostId + '.json'));
    if (!blob) return fail(res, 404, 'not_found', '해당 기록을 찾을 수 없어요.');
    const entry = await fetchEntry(blob);
    if (!entry) return fail(res, 404, 'not_found', '해당 기록을 찾을 수 없어요.');
    return send(res, 200, { ok: true, track, id: ghostId, nickname: entry.nickname || '', timeMs: entry.timeMs || null, ghost: entry.ghost || null });
  }
  const blobs = await listAll(PREFIX + track + '/');
  const entries = blobs.length ? await fetchEntries(blobs) : [];
  const valid = entries.filter((e) => e && e.track === track && TRACKS[e.track]);
  const ranked = rankEntries(valid, MAX_TOP);
  return send(res, 200, {
    ok: true, track, trackName: TRACKS[track].name,
    entries: ranked.entries, total: ranked.total,
    updatedAt: new Date().toISOString(), source: 'vercel-blob',
  });
}

async function handlePost(req, res, ip) {
  const rl = limiter.check('POST:' + ip, 20, 60000);
  if (!rl.allowed) return fail(res, 429, 'rate_limited', '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', { 'Retry-After': String(rl.retryAfterSec) });
  const parsed = await readJsonBody(req);
  if (parsed.tooLarge) return fail(res, 413, 'too_large', '요청 데이터가 너무 커요.');
  if (parsed.invalid) return fail(res, 400, 'invalid_json', '요청 본문을 읽을 수 없어요.');
  const v = validateSubmission(parsed.body);
  if (!v.ok) return fail(res, v.status || 400, v.error, v.message);
  const id = crypto.randomUUID();
  const deleteToken = crypto.randomBytes(18).toString('base64url');
  const entry = {
    id, ...v.value,
    deleteHash: sha256(deleteToken),
    client: 'web',
  };
  const pathname = `${PREFIX}${entry.track}/${Date.now()}-${id}.json`;
  try {
    await put(pathname, JSON.stringify(entry), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
  } catch (e) {
    console.error('blob put failed', e && e.message);
    return fail(res, 503, 'storage_error', '온라인 랭킹 저장소에 일시적으로 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
  }
  return send(res, 201, { ok: true, track: entry.track, date: entry.date, entry: publicEntry(entry), deleteToken });
}

async function handleDelete(req, res, ip) {
  const rl = limiter.check('DELETE:' + ip, 12, 60000);
  if (!rl.allowed) return fail(res, 429, 'rate_limited', '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', { 'Retry-After': String(rl.retryAfterSec) });
  const parsed = await readJsonBody(req);
  if (parsed.tooLarge) return fail(res, 413, 'too_large', '요청 데이터가 너무 커요.');
  if (parsed.invalid) return fail(res, 400, 'invalid_json', '요청 본문을 읽을 수 없어요.');
  const b = parsed.body || {};
  if (typeof b.track !== 'string' || !TRACKS[b.track]) return fail(res, 400, 'invalid_track', '지원하지 않는 트랙이에요.');
  if (!validateId(b.id)) return fail(res, 400, 'invalid_id', '기록 ID가 올바르지 않아요.');
  if (!validateDeleteToken(b.deleteToken)) return fail(res, 400, 'invalid_token', '삭제 권한이 없어요.');
  const blobs = await listAll(PREFIX + b.track + '/');
  const blob = blobs.find((x) => String(x.pathname).endsWith('-' + b.id + '.json'));
  if (!blob) return fail(res, 404, 'not_found', '해당 기록을 찾을 수 없어요.');
  const entry = await fetchEntry(blob);
  if (!entry) return fail(res, 404, 'not_found', '해당 기록을 찾을 수 없어요.');
  if (!entry.deleteHash || entry.deleteHash !== sha256(b.deleteToken)) {
    return fail(res, 403, 'forbidden', '이 기록을 삭제할 권한이 없어요.');
  }
  try {
    await del(blob.pathname, { token: process.env.BLOB_READ_WRITE_TOKEN });
  } catch (e) {
    console.error('blob del failed', e && e.message);
    return fail(res, 503, 'storage_error', '삭제에 실패했어요. 잠시 후 다시 시도해 주세요.');
  }
  return send(res, 200, { ok: true, deleted: b.id });
}

export default async function handler(req, res) {
  try {
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const url = new URL(req.url || '/api/leaderboard', `${proto}://${host}`);
    const ip = clientIpFromHeaders(req.headers);
    if (req.method === 'GET') {
      const rl = limiter.check('GET:' + ip, 120, 60000);
      if (!rl.allowed) return fail(res, 429, 'rate_limited', '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', { 'Retry-After': String(rl.retryAfterSec) });
      return await handleGet(req, res, url);
    }
    if (req.method === 'POST') return await handlePost(req, res, ip);
    if (req.method === 'DELETE') return await handleDelete(req, res, ip);
    return fail(res, 405, 'method_not_allowed', '지원하지 않는 요청 방식이에요.', { Allow: 'GET, POST, DELETE, OPTIONS' });
  } catch (e) {
    console.error('leaderboard handler error', e && e.message);
    return fail(res, 500, 'server_error', '온라인 랭킹 서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
  }
}

// 참고: 날짜 표기는 한국 시간 기준 YYYY-MM-DD 로 저장됩니다.
export const _internal = { kstDate, TRACKS };
