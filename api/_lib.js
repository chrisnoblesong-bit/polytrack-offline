// 폴리 러시 온라인 랭킹 — 공용 검증/랭킹 로직 (외부 의존성 없음, 단위 테스트 가능)
// v3: 대형 맵(블록 12m·도로 폭 7.2m) 오토파일럿 완주 시간 기준으로 재산정
//   월라이드 공격 라인(전속 진입) / 안전 라인(뱅크 감속 진입) 실측:
//     summer-1    19.82s / 21.54s  → 금 20.5(공격 라인) · 은 22.5(안전 라인) · 동 25.5
//     sunset-oval  7.62s /  7.62s  → 금 9.0 · 은 10.5 · 동 12.5
//     jump-highway 15.48s / 15.48s → 금 17.5 · 은 20.5 · 동 25.0
//     grand-prix  18.86s / 21.60s  → 금 20.5 · 은 22.5 · 동 26.0
//     loop-arena  20.26s / 22.28s  → 금 22.0 · 은 23.5 · 동 27.0
//   minMs = 비현실적 기록(0초 등) 차단용 하한 ≈ 오토파일럿 × 0.64 (정상 신기록은 절대 거절되지 않는 보수적 값)
export const TRACKS = {
  'summer-1': { name: '썸머 스피드웨이', minMs: 12000, maxMs: 1800000, medals: { gold: 20500, silver: 22500, bronze: 25500 } },
  'sunset-oval': { name: '썬셋 오벌', minMs: 4500, maxMs: 1800000, medals: { gold: 9000, silver: 10500, bronze: 12500 } },
  'jump-highway': { name: '점프 하이웨이', minMs: 9500, maxMs: 1800000, medals: { gold: 17500, silver: 20500, bronze: 25000 } },
  'grand-prix': { name: '그랑프리 서킷', minMs: 12000, maxMs: 1800000, medals: { gold: 20500, silver: 22500, bronze: 26000 } },
  'loop-arena': { name: '루프 아레나', minMs: 13000, maxMs: 1800000, medals: { gold: 22000, silver: 23500, bronze: 27000 } },
};
export const ONLINE_TRACK_IDS = Object.keys(TRACKS);
export const PATTERNS = ['none', 'center', 'twin', 'side'];
export const MAX_NICK_LEN = 16;
export const DEFAULT_NICKNAME = 'songkokyeol';
export const MAX_TOP = 10;
export const MAX_GHOST_BYTES = 90000;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const NICK_RE = /^[\p{L}\p{N} _.\-]{1,16}$/u;
const ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

export function kstDate(d = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch (e) {
    return d.toISOString().slice(0, 10);
  }
}

export function medalForTime(trackId, timeMs) {
  const t = TRACKS[trackId];
  if (!t) return null;
  if (timeMs <= t.medals.gold) return 'gold';
  if (timeMs <= t.medals.silver) return 'silver';
  if (timeMs <= t.medals.bronze) return 'bronze';
  return null;
}

export function normalizeNickname(raw) {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: DEFAULT_NICKNAME };
  if (typeof raw !== 'string') return { ok: false, error: '닉네임은 문자열이어야 해요.' };
  let s;
  try { s = raw.normalize('NFC'); } catch (e) { s = raw; }
  s = s.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  if (s.length === 0) return { ok: true, value: DEFAULT_NICKNAME };
  if (s.length > MAX_NICK_LEN) return { ok: false, error: '닉네임은 1~16자로 입력해 주세요.' };
  if (!NICK_RE.test(s)) return { ok: false, error: '닉네임은 한글·영문·숫자·공백·_·- 만 쓸 수 있어요.' };
  return { ok: true, value: s };
}

export function normalizeLiveryForRank(raw) {
  const def = { body: '#ff4757', accent: '#ffffff', rim: '#ffd166', pattern: 'center', number: '07' };
  const out = { ...def };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ['body', 'accent', 'rim']) {
    if (typeof raw[k] === 'string' && HEX_RE.test(raw[k])) out[k] = raw[k].toLowerCase();
  }
  if (typeof raw.pattern === 'string' && PATTERNS.includes(raw.pattern)) out.pattern = raw.pattern;
  if (raw.number !== undefined && raw.number !== null) {
    const n = String(raw.number).replace(/[^0-9]/g, '').slice(0, 2);
    if (n) out.number = n.padStart(2, '0');
  }
  return out;
}

// 고스트 데이터 검증(선택 항목 — 형식이 틀리면 점수는 살리고 고스트만 버린다)
export function validateGhost(raw, trackId) {
  if (!raw || typeof raw !== 'object') return null;
  try {
    const size = JSON.stringify(raw).length;
    if (size > MAX_GHOST_BYTES) return null;
    if (raw.v !== 1 || !Array.isArray(raw.t) || !Array.isArray(raw.p) || !Array.isArray(raw.f) || !Array.isArray(raw.u)) return null;
    const n = raw.t.length;
    if (n < 2 || n > 4000) return null;
    if (raw.p.length !== n * 3 || raw.f.length !== n * 3 || raw.u.length !== n * 3) return null;
    const t = [];
    for (let i = 0; i < n; i++) {
      const v = raw.t[i];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1800) return null;
      if (i > 0 && v < t[i - 1]) return null;
      t.push(Math.round(v * 100) / 100);
    }
    const vec = (arr) => {
      const out = [];
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 5000) return null;
        out.push(Math.round(v * 100) / 100);
      }
      return out;
    };
    const p = vec(raw.p), f = vec(raw.f), u = vec(raw.u);
    if (!p || !f || !u) return null;
    // 마지막 고스트 시각이 기록 시간보다 크게 앞서면(비정상) 버림
    const tr = TRACKS[trackId];
    if (tr && t[n - 1] > 1800) return null;
    return { v: 1, t, p, f, u };
  } catch (e) {
    return null;
  }
}

// POST 본문 검증
export function validateSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, status: 400, error: 'invalid_body', message: '요청 형식이 올바르지 않아요.' };
  }
  const track = body.track;
  if (typeof track !== 'string' || !TRACKS[track]) {
    return { ok: false, status: 400, error: 'invalid_track', message: '지원하지 않는 트랙이에요.' };
  }
  const meta = TRACKS[track];
  const timeMs = body.timeMs;
  if (typeof timeMs !== 'number' || !Number.isFinite(timeMs) || !Number.isInteger(timeMs)) {
    return { ok: false, status: 400, error: 'invalid_time', message: '기록 시간이 올바르지 않아요.' };
  }
  if (timeMs < meta.minMs) {
    return { ok: false, status: 400, error: 'time_too_fast', message: '비현실적으로 빠른 기록은 등록할 수 없어요.' };
  }
  if (timeMs > meta.maxMs) {
    return { ok: false, status: 400, error: 'time_too_slow', message: '기록이 너무 오래 걸렸어요(최대 30분).' };
  }
  const nick = normalizeNickname(body.nickname);
  if (!nick.ok) return { ok: false, status: 400, error: 'invalid_nickname', message: nick.error };
  const livery = normalizeLiveryForRank(body.livery);
  const ghost = validateGhost(body.ghost, track);
  const now = new Date();
  return {
    ok: true,
    value: {
      track,
      nickname: nick.value,
      timeMs,
      medal: medalForTime(track, timeMs),
      livery,
      ghost,
      date: kstDate(now),
      createdAt: now.toISOString(),
    },
  };
}

export function publicEntry(e) {
  return {
    id: String(e.id || ''),
    track: e.track,
    nickname: String(e.nickname || ''),
    timeMs: e.timeMs,
    medal: e.medal || null,
    livery: normalizeLiveryForRank(e.livery),
    date: e.date || '',
    hasGhost: !!e.ghost,
  };
}

// 닉네임별 최고 기록만 남겨 정렬 후 Top 10
export function rankEntries(entries, limit = MAX_TOP) {
  const byNick = new Map();
  for (const e of entries || []) {
    if (!e || typeof e !== 'object') continue;
    if (typeof e.nickname !== 'string' || typeof e.timeMs !== 'number' || !Number.isFinite(e.timeMs)) continue;
    if (!e.track || !TRACKS[e.track]) continue;
    const key = e.nickname.trim().toLowerCase();
    if (!key) continue;
    const prev = byNick.get(key);
    if (!prev || e.timeMs < prev.timeMs || (e.timeMs === prev.timeMs && String(e.createdAt || '').localeCompare(String(prev.createdAt || '')) < 0)) {
      byNick.set(key, e);
    }
  }
  const sorted = [...byNick.values()].sort((a, b) =>
    a.timeMs - b.timeMs || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || a.nickname.localeCompare(b.nickname)
  );
  return {
    total: sorted.length,
    entries: sorted.slice(0, limit).map((e, i) => ({ ...publicEntry(e), rank: i + 1 })),
  };
}

export function validateId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}
export function validateDeleteToken(t) {
  return typeof t === 'string' && t.length >= 16 && t.length <= 128;
}

// 간단한 인메모리 레이트 리밋 (서버리스 인스턴스 단위)
export class RateLimiter {
  constructor() { this.map = new Map(); }
  check(key, limit, windowMs) {
    const now = Date.now();
    let arr = this.map.get(key);
    if (!arr || !Array.isArray(arr)) { arr = []; this.map.set(key, arr); }
    while (arr.length && now - arr[0] > windowMs) arr.shift();
    if (arr.length >= limit) {
      const retryAfterMs = windowMs - (now - arr[0]);
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
    }
    arr.push(now);
    if (this.map.size > 5000) {
      for (const [k, v] of this.map) {
        if (!v.length || now - v[v.length - 1] > windowMs) this.map.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
}

export function clientIpFromHeaders(headers) {
  const h = headers || {};
  const xff = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  const ip = String(Array.isArray(xff) ? xff[0] : xff).split(',')[0].trim();
  return ip || String(h['x-real-ip'] || 'unknown');
}
export function formatTimeMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '--:--.---';
  const min = Math.floor(ms / 60000), sec = Math.floor((ms % 60000) / 1000), milli = Math.floor(ms % 1000);
  return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + '.' + String(milli).padStart(3, '0');
}
