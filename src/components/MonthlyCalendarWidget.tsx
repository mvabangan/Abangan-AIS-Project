import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { BudgetEntry, CalendarReminder } from '../types/advisor.ts';
import {
  expandReminderOccurrences,
  formatCalendarDate,
  formatMonthYear,
  getMonthCalendarGrid,
  getTodayIsoDate,
  isIsoDateString,
} from '../utils/finance.ts';

interface MonthlyCalendarWidgetProps {
  entries: BudgetEntry[];
  dailyNotes: Record<string, string>;
  reminders?: CalendarReminder[];
  selectedDate: string;
  isFilteringByDate: boolean;
  onSelectDate: (isoDate: string) => void;
  onClearDateFilter: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function MonthlyCalendarWidget({
  entries,
  dailyNotes,
  reminders = [],
  selectedDate,
  isFilteringByDate,
  onSelectDate,
  onClearDateFilter,
}: MonthlyCalendarWidgetProps) {
  const todayIso = getTodayIsoDate();

  const parseYearMonth = (iso: string): { year: number; month: number } => {
    if (isIsoDateString(iso)) {
      const [y, m] = iso.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  };

  const [viewMonth, setViewMonth] = useState(() => parseYearMonth(selectedDate));

  useEffect(() => {
    if (isIsoDateString(selectedDate)) {
      const target = parseYearMonth(selectedDate);
      setViewMonth((prev) =>
        prev.year === target.year && prev.month === target.month ? prev : target,
      );
    }
  }, [selectedDate]);

  const entryCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of entries) {
      if (isIsoDateString(entry.dateLabel)) {
        map.set(entry.dateLabel, (map.get(entry.dateLabel) ?? 0) + 1);
      }
    }
    return map;
  }, [entries]);

  const grid = useMemo(
    () => getMonthCalendarGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const remindersByDate = useMemo(() => {
    const map = new Map<
      string,
      { total: number; hasOverdue: boolean; hasUpcoming: boolean; allPaid: boolean }
    >();
    if (reminders.length === 0 || grid.length === 0) return map;

    const rangeStart = grid[0].isoDate;
    const rangeEnd = grid[grid.length - 1].isoDate;
    const occurrences = expandReminderOccurrences(reminders, rangeStart, rangeEnd, todayIso);

    for (const occ of occurrences) {
      const prev = map.get(occ.occurrenceDate) ?? {
        total: 0,
        hasOverdue: false,
        hasUpcoming: false,
        allPaid: true,
      };
      const total = prev.total + 1;
      const hasOverdue = prev.hasOverdue || occ.status === 'overdue';
      const hasUpcoming = prev.hasUpcoming || occ.status === 'upcoming';
      const allPaid = prev.allPaid && occ.status === 'paid';
      map.set(occ.occurrenceDate, { total, hasOverdue, hasUpcoming, allPaid });
    }
    return map;
  }, [reminders, grid, todayIso]);

  const goToPrevMonth = () => {
    setViewMonth((prev) => {
      if (prev.month === 0) return { year: prev.year - 1, month: 11 };
      return { year: prev.year, month: prev.month - 1 };
    });
  };

  const goToNextMonth = () => {
    setViewMonth((prev) => {
      if (prev.month === 11) return { year: prev.year + 1, month: 0 };
      return { year: prev.year, month: prev.month + 1 };
    });
  };

  const goToToday = () => {
    setViewMonth(parseYearMonth(todayIso));
    onSelectDate(todayIso);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
          {formatMonthYear(viewMonth.year, viewMonth.month)}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goToToday}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27] transition-colors whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label="Previous month"
            className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300 dark:hover:bg-[#1c2b27] dark:hover:text-white transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            aria-label="Next month"
            className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300 dark:hover:bg-[#1c2b27] dark:hover:text-white transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="py-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 select-none"
          >
            {day}
          </div>
        ))}

        {grid.map((cell) => {
          const entryCount = entryCountByDate.get(cell.isoDate) ?? 0;
          const hasNote = Boolean(dailyNotes[cell.isoDate]?.trim());
          const remInfo = remindersByDate.get(cell.isoDate);
          const reminderCount = remInfo?.total ?? 0;
          const hasActivity = entryCount > 0 || hasNote || reminderCount > 0;
          const isSelected = cell.isoDate === selectedDate;
          const isToday = cell.isoDate === todayIso;

          const ariaParts = [formatCalendarDate(cell.isoDate)];
          if (entryCount > 0) {
            ariaParts.push(
              `${entryCount} ${entryCount === 1 ? 'transaction' : 'transactions'}`,
            );
          }
          if (hasNote) {
            ariaParts.push('has daily note');
          }
          if (reminderCount > 0) {
            ariaParts.push(
              `${reminderCount} ${reminderCount === 1 ? 'reminder' : 'reminders'}`,
            );
          }

          return (
            <button
              key={cell.isoDate}
              type="button"
              onClick={() => onSelectDate(cell.isoDate)}
              aria-label={ariaParts.join(', ')}
              aria-pressed={isSelected}
              className={`relative flex h-9 flex-col items-center justify-center rounded-md text-xs font-mono tabular-nums transition-colors ${
                isSelected
                  ? 'bg-teal-700 font-semibold text-white dark:bg-emerald-600'
                  : hasActivity
                    ? cell.inCurrentMonth
                      ? 'bg-teal-50/70 font-medium text-slate-900 hover:bg-teal-100/80 dark:bg-emerald-950/60 dark:text-emerald-100 dark:hover:bg-emerald-900/60'
                      : 'bg-slate-100/80 text-slate-500 hover:bg-slate-200/70 dark:bg-[#16221f] dark:text-slate-400 dark:hover:bg-[#1d2c28]'
                    : cell.inCurrentMonth
                      ? 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#16221f]'
                      : 'text-slate-300 hover:bg-slate-50 dark:text-slate-600 dark:hover:bg-[#121c19]'
              } ${isToday && !isSelected ? 'ring-1 ring-inset ring-teal-700/50 dark:ring-emerald-400/50' : ''}`}
            >
              <span>{cell.dayNumber}</span>
              {hasActivity && (
                <span className="mt-0.5 flex items-center gap-0.5">
                  {entryCount > 0 && (
                    <span
                      className={`h-1 w-1 rounded-xs ${
                        isSelected ? 'bg-white' : 'bg-teal-700 dark:bg-emerald-400'
                      }`}
                    />
                  )}
                  {hasNote && (
                    <span
                      className={`h-1 w-1 rounded-xs ${
                        isSelected ? 'bg-amber-300' : 'bg-amber-500 dark:bg-amber-400'
                      }`}
                    />
                  )}
                  {remInfo && remInfo.total > 0 && (
                    <span
                      className={`h-1 w-1 rounded-xs ${
                        remInfo.hasOverdue
                          ? isSelected
                            ? 'bg-red-200'
                            : 'bg-red-600 dark:bg-red-400'
                          : remInfo.hasUpcoming
                            ? isSelected
                              ? 'bg-sky-200'
                              : 'bg-sky-600 dark:bg-sky-400'
                            : isSelected
                              ? 'bg-emerald-200'
                              : 'bg-emerald-600 dark:bg-emerald-400'
                      }`}
                    />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-[#1c2b27] dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-teal-700 dark:bg-emerald-400" />
            <span>Entries</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-amber-500 dark:bg-amber-400" />
            <span>Daily Note</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-sky-600 dark:bg-sky-400" />
            <span>Reminders</span>
          </span>
        </div>

        {isFilteringByDate && (
          <button
            type="button"
            onClick={onClearDateFilter}
            className="font-medium text-teal-800 hover:underline dark:text-emerald-400 whitespace-nowrap"
          >
            Show all dates
          </button>
        )}
      </div>
    </div>
  );
}
