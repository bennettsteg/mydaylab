export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

const TITLE = "MyDayLab";
const ASSIGNMENTS_URL = "/student/assignments";

function dueTodayBody(dueTodayCount: number, prefix: string): string {
  if (!Number.isInteger(dueTodayCount) || dueTodayCount < 1) {
    throw new Error("A Reminder needs at least one Assignment due today.");
  }
  const noun = dueTodayCount === 1 ? "assignment" : "assignments";
  return `${prefix}${dueTodayCount} ${noun} due today`;
}

export function buildMorningReminderPayload(dueTodayCount: number): PushPayload {
  return { title: TITLE, body: dueTodayBody(dueTodayCount, ""), url: ASSIGNMENTS_URL };
}

export function buildLastChanceReminderPayload(dueTodayCount: number): PushPayload {
  return { title: TITLE, body: dueTodayBody(dueTodayCount, "Last chance: "), url: ASSIGNMENTS_URL };
}

export function buildTestPayload(): PushPayload {
  return {
    title: TITLE,
    body: "Test reminder: this device will get your daily Reminders.",
    url: ASSIGNMENTS_URL,
  };
}
