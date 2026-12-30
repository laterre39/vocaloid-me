/**
 * 캘린더 구독 피드 (iCal).
 * 다가오는 이벤트와 보컬로이드 생일(매년 반복)을 VEVENT로 출력한다.
 * 구글/애플 캘린더에서 https://vocaloid.me/api/calendar.ics 를
 * 구독 주소로 등록하면 자동으로 동기화된다.
 */

import { getVocaEvents } from '@/services/eventService';
import { getVocaBirthdays } from '@/services/birthdayService';
import { getTodayInKST } from '@/lib/dateUtils';
import { checkRateLimit } from '@/lib/rateLimit';
import { isEmptyCacheResultError } from '@/lib/emptyCacheResult';

// 라우트 자체 캐시는 걸지 않는다. 빈 피드가 캐시에 남으면 안 된다.

/** iCal 줄 주입 방지: 개행·제어문자를 제거하고 https URL만 허용한다. */
function sanitizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.replace(/[\u0000-\u0020\u007f]/g, '');
  try {
    const url = new URL(cleaned);
    return url.protocol === 'https:' ? encodeURI(url.toString()) : null;
  } catch {
    return null;
  }
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** 75옥텟 제한에 맞춰 긴 줄을 접는다 (RFC 5545). */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    // 접힌 줄은 선행 공백 1옥텟을 포함해 75옥텟 이내여야 한다.
    const limit = parts.length === 0 ? 75 : 74;
    if (currentBytes + charBytes > limit) {
      parts.push(current);
      current = char;
      currentBytes = charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** 저장된 날짜(UTC 자정 기준)를 종일 일정용 YYYYMMDD로 변환한다. */
function formatDateValue(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function formatDtstamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export async function GET(request: Request) {
  const rateLimit = checkRateLimit(request, 'calendar', 60, 60_000);
  if (!rateLimit.allowed) {
    return new Response('Too many requests', {
      status: 429,
      headers: {
        'Retry-After': String(rateLimit.retryAfterSeconds),
        'Cache-Control': 'no-store',
      },
    });
  }

  // 한쪽 조회가 실패하면 빈 피드가 6시간 캐시되지 않도록 503으로 알린다.
  // (구독 클라이언트는 다음 동기화 때 다시 받아 간다.)
  let events;
  let birthdays;
  try {
    // 한쪽만 비어 있으면 빈 목록으로 두고 다른 쪽 피드는 정상 제공한다.
    // 빈 결과는 서비스 캐시에 저장되지 않으므로 다음 동기화 때 다시 조회된다.
    const emptyToList = <T,>(promise: Promise<T[]>): Promise<T[]> =>
      promise.catch((error: unknown) => {
        if (isEmptyCacheResultError(error)) return [];
        throw error;
      });
    [events, birthdays] = await Promise.all([
      emptyToList(getVocaEvents()),
      emptyToList(getVocaBirthdays()),
    ]);
  } catch (error) {
    console.error('캘린더 피드 조회 실패:', error);
    return new Response('Calendar temporarily unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const today = getTodayInKST();
  const dtstamp = formatDtstamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vocaloid.me//Vocaloid Calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText('Vocaloid.me 이벤트·생일')}`,
    'X-WR-TIMEZONE:Asia/Seoul',
    'REFRESH-INTERVAL;VALUE=DURATION:P1D',
    'X-PUBLISHED-TTL:P1D',
  ];

  for (const event of events) {
    const startDate = new Date(event.startDate);
    const endDate = new Date(event.endDate);
    // 종료된 이벤트는 피드에서 제외한다.
    if (endDate.getTime() < today.getTime()) continue;

    lines.push(
      'BEGIN:VEVENT',
      `UID:event-${event.id}@vocaloid.me`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${formatDateValue(startDate)}`,
      // 종일 일정의 DTEND는 종료 다음 날(배타적)이다.
      `DTEND;VALUE=DATE:${formatDateValue(addDays(endDate, 1))}`,
      `SUMMARY:${escapeText(event.name)}`,
    );
    const description = [event.comment, event.url]
      .filter(Boolean)
      .join('\n');
    if (description) {
      lines.push(`DESCRIPTION:${escapeText(description)}`);
    }
    const safeUrl = sanitizeUrl(event.url);
    if (safeUrl) {
      lines.push(`URL:${safeUrl}`);
    }
    lines.push('END:VEVENT');
  }

  for (const birthday of birthdays) {
    const date = new Date(birthday.date);
    lines.push(
      'BEGIN:VEVENT',
      `UID:birthday-${birthday.id}@vocaloid.me`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${formatDateValue(date)}`,
      `DTEND;VALUE=DATE:${formatDateValue(addDays(date, 1))}`,
      'RRULE:FREQ=YEARLY',
      `SUMMARY:${escapeText(`${birthday.name} 생일`)}`,
      `DESCRIPTION:${escapeText(
        `${date.getUTCFullYear()}년 데뷔한 보컬로이드 ${birthday.name}의 생일입니다.`,
      )}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');

  const body = lines.map(foldLine).join('\r\n') + '\r\n';

  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="vocaloid-calendar.ics"',
      // 이벤트·생일이 모두 비면 빈 피드를 CDN에 캐시하지 않는다.
      'Cache-Control':
        events.length === 0 && birthdays.length === 0
          ? 'no-store'
          : 'public, max-age=21600, s-maxage=21600, stale-while-revalidate=3600',
    },
  });
}
