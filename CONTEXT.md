# MyDayLab

A personal multi-purpose app for one operator's few accounts, installed on their own devices. After login the Account chooses a Sub-app: **Student** (courses, assignments and grades, tracked by hand) or **Fitness** (workouts and strength progression, logged by hand). The Sub-apps share only the login, the Account and its Settings.

## Language

**Account**:
A username and password login with its own Courses, Assignments, grades, Links, Settings and Reminders, which no other Account can see. Made by the operator on the server; there is no sign-up.
_Avoid_: Profile, tenant

**Sub-app**:
One of the self-contained areas behind the login, each with its own data, pages and navigation: Student and Fitness. An Account has both; they share the Account and its Settings and nothing else.
_Avoid_: Module, app (the installed PWA is "the app"), section (a nav item), mode

**Hub**:
The page shown after every login, where the Account chooses a Sub-app. Each Sub-app links back to it.
_Avoid_: Launcher, home screen, landing page

### Student

**Course**:
A class the student is taking this term, created by hand, with a weekly meeting schedule, an instructor, and a Grade Scheme.
_Avoid_: Class, subject

**Assignment**:
A piece of work with a due date that belongs to a Course, entered by hand and tracked until it is finished.
_Avoid_: Task, to-do, homework, event

**Complete** (an Assignment):
The student is finished with it, so it is permanently deleted after a confirmation.
_Avoid_: Mark done, archive, dismiss

**Reminder**:
A push alert, sent from the student's own server, that Assignments are due today. Sent up to twice a day: a Morning Reminder and a Last-chance Reminder.
_Avoid_: Notification, alert

**Morning Reminder**:
The first daily Reminder, timed early in the day.
_Avoid_: —

**Last-chance Reminder**:
The second daily Reminder, timed late in the day (23:30 by default) as a final nudge for Assignments still due today.
_Avoid_: Evening reminder, night reminder, second reminder

**Term**:
A label for the current semester shown in page headers; it does not group or filter Courses.
_Avoid_: Semester (in code and docs)

### Grades

**Grade Scheme**:
The set of Grade Categories for one Course, whose weights make up the Current Grade.
_Avoid_: Grading policy, syllabus weights

**Grade Category**:
A named, weighted share of a Course's grade, such as Exams 40%.
_Avoid_: Bucket, group

**Grade Entry**:
A single score the student records by hand and files under one Grade Category of a Course. It stands alone; it is not tied to an Assignment.
_Avoid_: Mark, result

**Current Grade**:
A Course's weighted percentage, computed over only the Grade Categories that have Grade Entries, with their weights rescaled to total 100.
_Avoid_: Course grade, average

### Navigation

**Dashboard**:
The home page: summary cards, the next due Assignments, the week ahead and each Course's Current Grade.
_Avoid_: Home, overview

**Schedule**:
The weekly timetable of when each Course meets.
_Avoid_: Timetable

**Calendar**:
A month grid of when open Assignments are due. It is not the Schedule.
_Avoid_: Planner

**Links**:
The student's saved shortcuts to external sites such as the school portal.
_Avoid_: Bookmarks

### Fitness

**Exercise**:
A named strength movement the Account creates, such as Chest Press, whose Sets are weight and repetitions. Each Exercise is measured in either kg or lb, chosen per Exercise because gym machines differ. Cardio and timed movements are out of scope.
_Avoid_: Lift, movement

**Workout**:
A named, ordered list of Exercises the Account creates to do together, such as "Push day".
_Avoid_: Routine, plan, template

**Workout Log**:
One training session on one local calendar day (a stored date, not derived from a time): the Sets actually done. It may be started from a Workout or built freehand, and a day can have more than one.
_Avoid_: Session, entry, workout (alone, which means the Workout above)

**Set**:
One performed run of an Exercise within a Workout Log: a weight and a number of repetitions, in the Exercise's unit. It exists only once ticked off; the values offered before that are a draft prefilled from the Exercise's most recent Workout Log, and changing them for the day never changes the Workout.
_Avoid_: Entry, rep

**Progression**:
An Exercise's heaviest Set weight in each Workout Log, over time. The first point is the starting weight; there is no separate starting-weight field.
_Avoid_: Strength curve, PR history
