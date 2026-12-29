import Image from "next/image";
import Link from "next/link";

import { HUB_SUBAPPS } from "@/components/hub/subapps";
import { requireUserId } from "@/lib/session";

/** The page after every login: choose a Sub-app. */
export default async function HubPage() {
  await requireUserId();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 py-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold">MyDayLab</h1>
        <p className="mt-1 text-sm text-muted-foreground">Where to today?</p>
      </div>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {HUB_SUBAPPS.map((subapp) => (
          <li key={subapp.id}>
            <Link
              href={subapp.href}
              className={`flex h-full flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center transition-colors hover:bg-accent ${subapp.accentClass}`}
            >
              <Image
                src={subapp.icon}
                alt=""
                width={112}
                height={112}
                unoptimized
                className="size-28 rounded-3xl"
              />
              <div>
                <h2 className="text-2xl font-bold">{subapp.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{subapp.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
