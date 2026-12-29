import Image from "next/image";
import Link from "next/link";

import { HUB_SUBAPPS, type HubSubapp } from "@/components/hub/subapps";
import { requireUserId } from "@/lib/session";

const tileClass =
  "flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center";

function TileContent({ subapp }: { subapp: HubSubapp }) {
  return (
    <>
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
    </>
  );
}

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
            {subapp.available ? (
              <Link
                href={subapp.href}
                style={{ borderColor: subapp.accent }}
                className={`${tileClass} h-full transition-colors hover:bg-accent`}
              >
                <TileContent subapp={subapp} />
              </Link>
            ) : (
              <div aria-disabled="true" className={`${tileClass} h-full opacity-60`}>
                <TileContent subapp={subapp} />
                <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground">
                  Coming soon
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
