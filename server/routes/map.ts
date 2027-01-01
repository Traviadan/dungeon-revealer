import type { EventEmitter } from "events";
import * as path from "path";
import * as express from "express";
import { handleFileUpload } from "../file-upload";
import type { MapEntity, Maps } from "../maps";
import { getRequestRole } from "../role-middleware";
import type { RoleMiddleware } from "../role-middleware";
import type { Settings } from "../settings";
import { getInvalidTokenProperties, toPlayerMap } from "../token-updates";
import { userFileHeaders } from "../user-file-headers";
import { handleUnexpectedError, parseFileExtension } from "../util";

type Dependencies = {
  roleMiddleware: RoleMiddleware;
  maps: Maps;
  settings: Settings;
  emitter: EventEmitter;
};

export default ({ roleMiddleware, maps, settings, emitter }: Dependencies) => {
  const router = express.Router();

  /**
   * Players must only have access to the map that is currently shared with them.
   */
  const getMapForRequest = (req: express.Request) =>
    getRequestRole(req) === "DM" ||
    req.params.id === settings.get("currentMapId")
      ? maps.get(req.params.id)
      : null;

  router.get("/map/:id/map", roleMiddleware.pc, (req, res) => {
    const map = getMapForRequest(req);
    if (!map) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not exist.`,
          code: "ERR_MAP_DOES_NOT_EXIST",
        },
      });
    } else if (!map.mapPath) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not have a map image yet.`,
          code: "ERR_MAP_NO_IMAGE",
        },
      });
    }

    const basePath = maps.getBasePath(map);

    return res.sendFile(path.join(basePath, map.mapPath), {
      headers: userFileHeaders,
    });
  });

  router.get("/map/:id/fog", roleMiddleware.dm, (req, res) => {
    const map = maps.get(req.params.id);
    if (!map) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not exist.`,
          code: "ERR_MAP_DOES_NOT_EXIST",
        },
      });
    } else if (!map.fogProgressPath) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not have a fog image yet.`,
          code: "ERR_MAP_NO_FOG",
        },
      });
    }
    return res.sendFile(path.join(maps.getBasePath(map), map.fogProgressPath));
  });

  router.get("/map/:id/fog-live", roleMiddleware.pc, (req, res) => {
    const map = getMapForRequest(req);
    if (!map) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not exist.`,
          code: "ERR_MAP_DOES_NOT_EXIST",
        },
      });
    } else if (!map.fogLivePath) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not have a fog image yet.`,
          code: "ERR_MAP_NO_FOG",
        },
      });
    }

    return res.sendFile(path.join(maps.getBasePath(map), map.fogLivePath));
  });

  router.post(
    "/map/:id/map",
    roleMiddleware.dm,
    handleFileUpload(async (req, res, { filePath, fileName }) => {
      const map = await maps.updateMapImage(req.params.id, {
        filePath,
        fileExtension: parseFileExtension(fileName),
      });
      res.status(200).json({ error: null, data: map });
    })
  );

  router.post(
    "/map/:id/fog",
    roleMiddleware.dm,
    handleFileUpload(async (req, res, { filePath }) => {
      const map = await maps.updateFogProgressImage(req.params.id, filePath);
      emitter.emit("invalidate", `Map:${map.id}`);
      res.status(200).json({
        error: null,
        data: map,
      });
    })
  );

  router.post(
    "/map/:id/send",
    roleMiddleware.dm,
    handleFileUpload(async (req, res, { filePath }) => {
      const map = await maps.updateFogLiveImage(req.params.id, filePath);
      settings.set("currentMapId", map.id);
      emitter.emit("invalidate", "Query.activeMap");
      res.json({ error: null, data: map });
    })
  );

  router.get("/map", roleMiddleware.dm, (req, res) => {
    res.json({
      error: null,
      data: {
        currentMapId: settings.get("currentMapId"),
        maps: maps.getAll(),
      },
    });
  });

  router.get("/map/:id", roleMiddleware.dm, async (req, res) => {
    const map = maps.get(req.params.id);
    if (!map) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not exist.`,
          code: "ERR_MAP_DOES_NOT_EXIST",
        },
      });
    }

    return res.status(200).json({
      data: map,
    });
  });

  router.patch("/map/:id", roleMiddleware.dm, async (req, res) => {
    const map = maps.get(req.params.id);
    if (!map) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not exist.`,
          code: "ERR_MAP_DOES_NOT_EXIST",
        },
      });
    }
    // the color is part of the grid nowadays
    const updates: Partial<MapEntity> & { gridColor?: string } = {};

    if (req.body.title) {
      updates.title = req.body.title;
    }
    if (req.body.grid) {
      updates.grid = req.body.grid;
      updates.showGrid = true;
    }
    if ({}.hasOwnProperty.call(req.body, "showGrid")) {
      updates.showGrid = req.body.showGrid;
    }
    if ({}.hasOwnProperty.call(req.body, "showGridToPlayers")) {
      updates.showGridToPlayers = req.body.showGridToPlayers;
    }
    if ({}.hasOwnProperty.call(req.body, "gridColor")) {
      updates.gridColor = req.body.gridColor;
    }

    (Object.keys(updates).length > 0
      ? maps.updateMapSettings(map.id, updates)
      : Promise.resolve(map)
    )
      .then((map) => {
        res.json({
          error: null,
          data: {
            map,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  router.patch("/map/:id/token/:tokenId", roleMiddleware.pc, (req, res) => {
    const role = getRequestRole(req);
    const map = getMapForRequest(req);

    if (!map) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${req.params.id}' does not exist.`,
          code: "ERR_MAP_DOES_NOT_EXIST",
        },
      });
    }

    const token = map.tokens.find((token) => token.id === req.params.tokenId);

    if (!token || (role === "PC" && token.isVisibleForPlayers === false)) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Token with id '${req.params.tokenId}' does not exist.`,
          code: "ERR_TOKEN_DOES_NOT_EXIST",
        },
      });
    }

    let updates = {};

    if (
      role === "DM" ||
      (role === "PC" &&
        token.isLocked === false &&
        token.isMovableByPlayers === true)
    ) {
      updates = { ...updates, x: req.body.x, y: req.body.y };
    }

    if (role === "DM") {
      updates = {
        ...updates,
        type: req.body.type,
        label: req.body.label,
        color: req.body.color,
        radius: req.body.radius,
        rotation: req.body.rotation,
        isVisibleForPlayers: req.body.isVisibleForPlayers,
        isLocked: req.body.isLocked,
        isMovableByPlayers: req.body.isMovableByPlayers,
        title: req.body.title,
        description: req.body.description,
        reference: req.body.reference,
        tokenImageId: req.body.tokenImageId,
        tokenImageShape: req.body.tokenImageShape,
      };
    }

    const invalidProperties = getInvalidTokenProperties(updates);
    if (invalidProperties.length > 0) {
      return res.status(400).json({
        data: null,
        error: {
          message: `Invalid value for ${invalidProperties.join(", ")}.`,
          code: "ERR_INVALID_TOKEN_PROPERTIES",
        },
      });
    }

    maps
      .updateToken(map.id, req.params.tokenId, updates)
      .then(({ map }) => {
        res.json({
          error: null,
          data: {
            map: role === "DM" ? map : toPlayerMap(map),
          },
        });
        emitter.emit("invalidate", `Map:${map.id}`);
      })
      .catch(handleUnexpectedError(res));
  });

  return { router };
};
