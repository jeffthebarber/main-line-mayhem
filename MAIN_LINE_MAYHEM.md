# Main Line Mayhem

A Bryn Mawr battle royale built on [Suroi](https://github.com/HasangerGames/suroi) by HasangerGames.
Modified December 2026. Licensed GPL-3.0, like the original: see LICENSE.
If you host this game, link to this source code from the site.

## What was added
- Map `bryn_mawr`, mode `mayhem`
- Ranged: spray bottle, hair dryer, water blaster, foam cannon, pressure washer (all use water)
- Melee: clippers, hand mirror, barber pole
- Buildings: Fade Factory (5 chairs), coffee, pizza, books, bikes, station, streets, rail line
- Loot tables that swap every real weapon for barbershop gear

## Play it (needs Bun from https://bun.sh)
    bun install
    bun run build:client
    bun run start
Then open http://localhost:3000. Phones on the same wifi can open http://YOUR-COMPUTER-IP:3000

## Put it online
The whole game runs on one port, so any host that runs a Dockerfile and stays on works.
- Put this folder in a GitHub repo and point the host at it. It finds the Dockerfile by itself
- The host must support WebSockets and must not put the app to sleep
- Run one copy only. Two copies would split players into separate matches
- 1 GB of memory is plenty to run it. Building may need 2 GB
- Set ADMIN_PASSWORD to choose the admin password. Without it a random one is made on first start
- Nothing in config.ts needs changing; the game uses whatever address it was opened from

## Change the code
`bun dev` reloads as you edit.

## Check the map and loot
    cd server && bun mayhem-check.ts

## Before going public
- Admin passwords: "bun run start" makes random ones and refuses to run with the defaults
- Read client/privacy and client/rules and confirm they match what you really do, including for kids
- The contact address is jeff@thefadefactorybarbershop.com. Search for it to change it
- Clear or replace the remaining original art and sound (credits are in client/public)
- Keep the Credits & source page and its download. `bun build:client` packs the source for you
- Street layout is stylized, not to scale
