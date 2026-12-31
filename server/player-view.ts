import { map, Repeater } from "@graphql-yoga/subscription";
import type { PubSub } from "@graphql-yoga/subscription";

/** Area of a map in pixels of the map image. */
export type MapArea = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type MapPlayerView = {
  /** `null` stands for the whole map. */
  area: MapArea | null;
};

export type PlayerViewPubSubConfig = {
  mapPlayerView: [mapId: string, playerView: MapPlayerView];
};

/**
 * Keeps track of the area of each map that the DM wants the players to see.
 */
export const createPlayerViews = ({
  pubSub,
}: {
  pubSub: PubSub<PlayerViewPubSubConfig>;
}) => {
  const areas = new Map<string, MapArea>();

  return {
    set: (mapId: string, area: MapArea | null) => {
      if (area === null) {
        areas.delete(mapId);
      } else {
        areas.set(mapId, area);
      }
      pubSub.publish("mapPlayerView", mapId, { area });
    },
    /** Emits the current view right away and then every update. */
    subscribe: (mapId: string) =>
      map((): MapPlayerView => ({ area: areas.get(mapId) ?? null }))(
        Repeater.merge([undefined, pubSub.subscribe("mapPlayerView", mapId)])
      ),
  };
};

export type PlayerViews = ReturnType<typeof createPlayerViews>;
