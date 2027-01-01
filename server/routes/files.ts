import * as express from "express";
import type { FileStorage } from "../file-storage";
import { handleFileUpload } from "../file-upload";
import type { RoleMiddleware } from "../role-middleware";
import { userFileHeaders } from "../user-file-headers";
import { handleUnexpectedError, parseFileExtension } from "../util";

type Dependencies = {
  roleMiddleware: RoleMiddleware;
  fileStorage: FileStorage;
};

export default ({ roleMiddleware, fileStorage }: Dependencies) => {
  const router = express.Router();

  router.post(
    "/images",
    roleMiddleware.dm,
    handleFileUpload(async (req, res, { filePath, fileName }) => {
      const record = await fileStorage.store({
        filePath,
        fileExtension: parseFileExtension(fileName),
        fileName,
      });
      res.json({
        error: null,
        data: {
          item: record,
        },
      });
    })
  );

  // This route is public on purpose, as users embed these URLs in notes and chat templates.
  // The ids are random and can only be listed by the DM.
  router.get("/images/:id", (req, res) => {
    fileStorage
      .resolvePath(req.params.id)
      .then((result) => {
        if (result.error) {
          res.status(404).send("404 - Not found.");
          return;
        }
        res.sendFile(result.data.filePath, { headers: userFileHeaders });
      })
      .catch(handleUnexpectedError(res));
  });

  router.patch("/images/:id", roleMiddleware.dm, (req, res) => {
    const { id } = req.params;

    fileStorage
      .updateById(id, req.body)
      .then((record) => {
        res.json({
          error: null,
          data: {
            image: record,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  router.delete("/images/:id", roleMiddleware.dm, (req, res) => {
    const { id } = req.params;

    fileStorage
      .deleteById(id)
      .then(() => {
        res.json({
          error: null,
          data: {
            deletedImageId: id,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  router.get("/images", roleMiddleware.dm, (req, res) => {
    let offset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    if (!Number.isSafeInteger(offset) || offset < 0) {
      offset = 0;
    }

    fileStorage
      .list(offset)
      .then((list) => {
        res.json({
          error: null,
          data: {
            list,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  return { router };
};
