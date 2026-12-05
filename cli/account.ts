// Owner accounts (issue #20). The only way to create or change account credentials - never
// imported by, or reachable from, any Next.js page, server action, or route handler. Run with:
//   npx tsx cli/account.ts user:create <username>
//   npx tsx cli/account.ts user:set-password <username>
//   npx tsx cli/account.ts user:disable <username>
//   npx tsx cli/account.ts user:enable <username>
// (in the production image: docker compose run --rm worker node --import tsx cli/account.ts ...)
// The first `user:create` ever run bootstraps the existing single User row; later ones create
// genuinely new accounts (see src/lib/accounts/store.ts). No subcommand takes a password as an
// argument - each prompts for it without echoing to the terminal.

import {
  bootstrapOwner,
  createAccount,
  disableAccount,
  enableAccount,
  isBootstrapped,
  setPassword,
} from "@/lib/accounts/store";
import { prisma } from "@/lib/db";

const CTRL_C = "";
const CTRL_D = "";
const BACKSPACE = "";

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    const wasRaw = stdin.isTTY ? stdin.isRaw : false;
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let input = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      if (stdin.isTTY) stdin.setRawMode(wasRaw);
      stdin.pause();
    };
    // Iterate character-by-character: a TTY in raw mode delivers one keystroke per chunk, but
    // piped stdin (tests, non-interactive use) can deliver a whole line - including its
    // trailing newline - as a single chunk.
    const onData = (chunk: string) => {
      for (const char of chunk) {
        switch (char) {
          case "\n":
          case "\r":
          case CTRL_D:
            cleanup();
            process.stdout.write("\n");
            resolve(input);
            return;
          case CTRL_C:
            cleanup();
            process.stdout.write("\n");
            reject(new Error("Aborted."));
            return;
          case BACKSPACE:
          case "\b":
            input = input.slice(0, -1);
            break;
          default:
            input += char;
            break;
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function promptPassword(label = "Password"): Promise<string> {
  const password = await promptHidden(`${label}: `);
  if (!password) throw new Error("Password cannot be empty.");
  return password;
}

async function main() {
  const [subcommand, username] = process.argv.slice(2);
  if (!subcommand || !username) {
    throw new Error(
      "Usage: tsx cli/account.ts <user:create|user:set-password|user:disable|user:enable> <username>",
    );
  }

  switch (subcommand) {
    case "user:create": {
      const password = await promptPassword();
      if (await isBootstrapped()) {
        await createAccount(username, password);
        console.log(`Created account "${username}".`);
      } else {
        await bootstrapOwner(username, password);
        console.log(`Bootstrapped owner account "${username}".`);
      }
      break;
    }
    case "user:set-password": {
      const password = await promptPassword("New password");
      await setPassword(username, password);
      console.log(
        `Password updated for "${username}"; existing sessions are now invalid and its devices ` +
          "get no Reminders until enabled again.",
      );
      break;
    }
    case "user:disable": {
      await disableAccount(username);
      console.log(`Disabled "${username}"; existing sessions are now invalid.`);
      break;
    }
    case "user:enable": {
      await enableAccount(username);
      console.log(`Enabled "${username}"; existing sessions are now invalid.`);
      break;
    }
    default:
      throw new Error(`Unknown subcommand "${subcommand}".`);
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
