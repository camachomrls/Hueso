import { Linking, Platform } from 'react-native';

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

const SHORT_WEEKDAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

export function formatMxn(amount: number): string {
  const formatted = amount.toLocaleString('es-MX');
  return `$${formatted} MXN`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getTomorrowIsoDate(): string {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return `${tomorrow.getFullYear()}-${pad2(tomorrow.getMonth() + 1)}-${pad2(tomorrow.getDate())}`;
}

export function formatGigDate(eventDate: string): string {
  const today = getTodayIsoDate();
  if (eventDate === today) {
    return 'Hoy';
  }
  if (eventDate === getTomorrowIsoDate()) {
    return 'Mañana';
  }

  const parts = eventDate.split('-').map((p) => Number.parseInt(p, 10));
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) {
    return eventDate;
  }

  const date = new Date(year, month - 1, day);
  const weekday = SHORT_WEEKDAYS_ES[date.getDay()] ?? '';
  const monthLabel = SHORT_MONTHS_ES[month - 1] ?? '';
  return `${weekday} ${day} ${monthLabel}`;
}

export function formatGigTimeRange(
  startTime: string,
  endTime: string,
  endsNextDay: boolean,
): string {
  return endsNextDay ? `${startTime} – ${endTime} (+1 día)` : `${startTime} – ${endTime}`;
}

export async function openExternalUrl(url: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      return false;
    }
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
