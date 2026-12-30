import { minutesSinceMidnight, type TimeOfDay } from "@/lib/time";

export const SCHEDULE_START_HOUR = 7;
export const SCHEDULE_END_HOUR = 22;

const MIN_BLOCK_HEIGHT_PX = 20;

export interface Placement {
  top: number;
  height: number;
}

export interface MeetingTime {
  id: string;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
}

export interface DayBlock extends Placement {
  id: string;
  overlapColumn: number;
  overlapColumnCount: number;
}

interface Span {
  id: string;
  start: number;
  end: number;
}

function clipToVisibleHours(
  startTime: TimeOfDay,
  endTime: TimeOfDay,
): { start: number; end: number } | null {
  const start = Math.max(minutesSinceMidnight(startTime), SCHEDULE_START_HOUR * 60);
  const end = Math.min(minutesSinceMidnight(endTime), SCHEDULE_END_HOUR * 60);
  if (!(end > start)) return null;
  return { start, end };
}

function toPlacement(start: number, end: number, pxPerHour: number): Placement {
  return {
    top: ((start - SCHEDULE_START_HOUR * 60) / 60) * pxPerHour,
    height: Math.max(((end - start) / 60) * pxPerHour, MIN_BLOCK_HEIGHT_PX),
  };
}

export function placeBlock(startTime: TimeOfDay, endTime: TimeOfDay, pxPerHour: number): Placement | null {
  const span = clipToVisibleHours(startTime, endTime);
  return span ? toPlacement(span.start, span.end, pxPerHour) : null;
}

export function layoutDay(meetings: MeetingTime[], pxPerHour: number): DayBlock[] {
  const spans: Span[] = [];
  for (const meeting of meetings) {
    const span = clipToVisibleHours(meeting.startTime, meeting.endTime);
    if (span) spans.push({ id: meeting.id, ...span });
  }
  spans.sort((a, b) => a.start - b.start || a.end - b.end);

  const blocks: DayBlock[] = [];
  let cluster: { span: Span; column: number }[] = [];
  let clusterEnd = -1;
  let columnEnds: number[] = [];

  const flush = () => {
    const columns = Math.max(columnEnds.length, 1);
    for (const { span, column } of cluster) {
      blocks.push({
        id: span.id,
        ...toPlacement(span.start, span.end, pxPerHour),
        overlapColumn: column,
        overlapColumnCount: columns,
      });
    }
    cluster = [];
    columnEnds = [];
  };

  for (const span of spans) {
    if (cluster.length > 0 && span.start >= clusterEnd) flush();
    let column = columnEnds.findIndex((end) => end <= span.start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(span.end);
    } else {
      columnEnds[column] = span.end;
    }
    cluster.push({ span, column });
    clusterEnd = cluster.length === 1 ? span.end : Math.max(clusterEnd, span.end);
  }
  flush();

  return blocks;
}

export function formatHourLabel(hour: number): string {
  const period = hour < 12 || hour === 24 ? "AM" : "PM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${period}`;
}

export function formatTimeOfDay(time: TimeOfDay): string {
  const [hours, minutes] = time.split(":").map(Number);
  const period = hours < 12 ? "AM" : "PM";
  const display = hours % 12 === 0 ? 12 : hours % 12;
  return `${display}:${String(minutes).padStart(2, "0")} ${period}`;
}
