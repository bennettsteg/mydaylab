import Image from "next/image";
import Link from "next/link";

import { HUB_SUBAPPS } from "@/components/hub/subapps";
import { requireSignedIn } from "@/lib/session";

export default async function HubPage() {
  await requireSignedIn();

  return (
    <div className="flex w-full flex-1 flex-col gap-6 md:justify-center md:gap-8">
      <h1 className="text-[2rem] leading-[1.1] font-bold tracking-tight md:text-3xl">
        Where to today?
      </h1>
      <ul className="grid grid-cols-2 gap-3 md:gap-5">
        {HUB_SUBAPPS.map((subapp) => (
          <li key={subapp.id}>
            <Link
              href={subapp.href}
              className={`flex h-full flex-col gap-5 rounded-3xl border border-border bg-card p-4 transition-colors hover:bg-accent md:min-h-72 md:justify-between md:p-6 ${subapp.accentClass}`}
            >
              <Image
                src={subapp.icon}
                alt=""
                width={96}
                height={96}
                unoptimized
                className="size-18 rounded-[1.25rem] md:size-24 md:rounded-3xl"
              />
              <div>
                <h2 className="text-[1.375rem] font-bold md:text-2xl">{subapp.name}</h2>
                <p className="mt-1 text-sm leading-snug text-muted-foreground">{subapp.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
