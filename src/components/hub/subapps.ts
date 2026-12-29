/**
 * What the Hub shows for each Sub-app. The Hub is shared code, so it names a Sub-app only by its
 * URL prefix, never by importing it. Icons are the tile images in public/icons/ (the Student
 * graduation cap on oxblood, the Fitness dumbbell on slate) and accents match their colours.
 */
export interface HubSubapp {
  id: "student" | "fitness";
  name: string;
  description: string;
  href: string;
  icon: string;
  accent: string;
  /** False while the Sub-app doesn't exist yet: its tile is shown as "coming soon", not linked. */
  available: boolean;
}

export const HUB_SUBAPPS: readonly HubSubapp[] = [
  {
    id: "student",
    name: "Student",
    description: "Courses, assignments and grades",
    href: "/student",
    icon: "/icons/subapp-student.svg",
    accent: "#810505",
    available: true,
  },
  {
    id: "fitness",
    name: "Fitness",
    description: "Workouts and strength progress",
    href: "/fitness",
    icon: "/icons/subapp-fitness.svg",
    accent: "#2dd4a8",
    available: false,
  },
];
