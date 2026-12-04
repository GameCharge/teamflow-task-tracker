export function formatDateShort(iso: string | null): string {
  if (!iso) return 'Без срока';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Без срока';

  const now = new Date();
  const todayStr = toDateInputValue(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowStr = toDateInputValue(tomorrow);
  const targetStr = toDateInputValue(date);

  if (targetStr === todayStr) return 'Сегодня';
  if (targetStr === tomorrowStr) return 'Завтра';

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatDateTimeFull(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function isOverdue(iso: string | null, isDone: boolean): boolean {
  if (!iso || isDone) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);
  return endOfDay.getTime() < Date.now();
}

export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getQuickDeadlineDate(preset: 'today' | 'tomorrow' | 'friday'): string {
  const now = new Date();
  const target = new Date(now);

  if (preset === 'tomorrow') {
    target.setDate(now.getDate() + 1);
  } else if (preset === 'friday') {
    const day = now.getDay(); // 0 = Sun, 5 = Fri
    const diff = (5 - day + 7) % 7;
    target.setDate(now.getDate() + (diff === 0 ? 7 : diff));
  }

  return toDateInputValue(target);
}

export function pluralizeTasks(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} задача`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} задачи`;
  return `${count} задач`;
}
