/**
 * What the Hub shows for each Sub-app. The Hub is shared code, so it names a Sub-app only by its
 * URL prefix, never by importing it. Icons are the tile images in public/icons/ (the Student
 * graduation cap on oxblood, the Fitness dumbbell on slate); each tile's border class is a theme
 * token (`--subapp-*` in globals.css) matching its icon.
 */
export interface HubSubapp {
  id: "student" | "fitness";
  name: string;
  description: string;
  href: string;
  icon: string;
  /** Tailwind border-colour class from the theme tokens (a full literal so Tailwind finds it). */
  accentClass: string;
}

export const HUB_SUBAPPS: readonly HubSubapp[] = [
  {
    id: "student",
    name: "Student",
    description: "Courses, assignments and grades",
    href: "/student",
    icon: "/icons/subapp-student.svg",
    accentClass: "border-subapp-student",
  },
  {
    id: "fitness",
    name: "Fitness",
    description: "Workouts and strength progress",
    href: "/fitness",
    icon: "/icons/subapp-fitness.svg",
    accentClass: "border-subapp-fitness",
  },
];
