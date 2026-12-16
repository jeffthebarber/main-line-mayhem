import { type TeamMode } from "@common/constants";
import type { ModeName } from "@common/definitions/modes";

// The built game talks to whatever address it was opened from (see server/host.ts),
// so nothing here needs editing when it moves to a new host.
// "bun dev" runs the pages and the match server on separate ports instead.
const { hostname, origin } = window.location;
const isDev = import.meta.env.DEV;

export const Config = {
    regions: {
        dev: {
            name: "Bryn Mawr",
            mainAddress: isDev ? `http://${hostname}:8000` : origin,
            gameAddress: isDev ? `ws://${hostname}:<gameID>` : `${origin.replace("http", "ws")}/game/<gameID>`,
            offset: isDev ? 8001 : 0
        }
    },
    defaultRegion: "dev"
} satisfies ConfigType as ConfigType;

export interface ConfigType {
    readonly regions: Record<string, Region>
    readonly defaultRegion: string
}

export interface Region {
    /**
     * The human-readable name of the region, displayed in the server selector.
     */
    readonly name: string

    /**
     * An emoji flag to display alongside the region name.
     */
    readonly flag?: string

    /**
     * The address of the region's main server.
     */
    readonly mainAddress: string

    /**
     * Pattern used to determine the address of the region's game servers.
     * The string `<gameID>` is replaced by the `gameID` given by the /getGame API, plus {@linkcode offset}.
     * For example, if `gameID` is 0, `gameAddress` is `"wss://na.example.com/game/<gameID>"`, and `offset` is 1, the resulting address will be wss://na.example.com/game/1.
     */
    readonly gameAddress: string

    /**
     * Number to increment `gameID` by when determining the game address. See {@linkcode gameAddress} for more info.
     */
    readonly offset: number
}

export interface ServerInfo {
    readonly protocolVersion: number
    readonly playerCount: number
    readonly teamMode: TeamMode
    readonly teamModeSwitchTime: number
    readonly mode: ModeName
    readonly modeSwitchTime: number
}
