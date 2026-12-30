import * as express from "express";
import * as fs from "fs-extra";
import * as unzipper from "unzipper";
import type { Database } from "sqlite";
import * as notes from "../notes-lib";
import { flow } from "fp-ts/lib/function";
import * as RTE from "fp-ts/lib/ReaderTaskEither";
import * as RT from "fp-ts/lib/ReaderTask";
import { handleFileUpload } from "../file-upload";
import { iterateStream } from "../iterate-stream";
import { Readable } from "stream";

type ImportNoteResult =
  | {
      data: null;
      error: {
        code: string;
        message: string;
      };
    }
  | { data: { message: string }; error: null };

const importNoteWithReport = (name: string) =>
  flow(
    notes.importNote,
    RTE.fold(
      (err) => {
        return RT.of({
          data: null,
          error: {
            code: "FAILED_IMPORT",
            message: `Failed importing '${name}': ` + err.message,
          },
        } as ImportNoteResult);
      },
      () => {
        return RT.of({
          data: { message: `Successfully imported ${name}.` },
          error: null,
        } as ImportNoteResult);
      }
    )
  );

export const resolveStreamContentString = (input: Readable) =>
  new Promise<string>((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    input.on("data", (chunk) => {
      chunks.push(chunk);
    });
    input.on("end", () => {
      const content = Buffer.concat(chunks).toString();
      resolve(content);
    });
    input.on("error", (err) => {
      reject(err);
    });
  });

const openZip = (filePath: string) => {
  const unzipStream = unzipper.Parse({ forceStream: true });
  // A corrupted entry never ends, the error is only reported on the parent stream.
  const failed = new Promise<never>((_, reject) => {
    unzipStream.on("error", reject);
  });
  // It is not guaranteed that someone is waiting for this promise when the error occurs.
  // An unhandled error would otherwise stop the whole server.
  failed.catch(() => undefined);

  const fileStream = fs.createReadStream(filePath);
  fileStream.on("error", (err) => unzipStream.destroy(err));
  const entries = iterateStream<unzipper.Entry>(unzipStream);
  fileStream.pipe(unzipStream);
  return { entries, failed, close: () => fileStream.destroy() };
};

type RoleMiddleware = {
  dm: express.RequestHandler;
  pc: express.RequestHandler;
};

type Dependencies = {
  db: Database;
  roleMiddleware: RoleMiddleware;
};

export default ({ db, roleMiddleware }: Dependencies) => {
  const router = express.Router();

  router.post(
    "/notes/import",
    roleMiddleware.dm,
    (request, _, next) => {
      request.setTimeout(0);
      next();
    },
    handleFileUpload(async (_, response, { filePath, fileName }) => {
      let amountOfImportedRecords = 0;
      let amountOfFailedRecords = 0;

      const writeResult = (result: ImportNoteResult) => {
        if (result.error === null) {
          amountOfImportedRecords = amountOfImportedRecords + 1;
        } else {
          amountOfFailedRecords = amountOfFailedRecords + 1;
        }
        response.write(
          `\n` +
            JSON.stringify({
              amountOfImportedRecords,
              amountOfFailedRecords,
              latest: result,
            })
        );
      };

      if (fileName.endsWith(".md")) {
        const noteContents = await fs.readFile(filePath, "utf-8");
        writeResult(
          await importNoteWithReport(fileName)(noteContents)({ db })()
        );
      } else if (fileName.endsWith(".zip")) {
        const zip = openZip(filePath);
        try {
          for await (const entry of zip.entries) {
            if (entry.type === "File" && entry.path.endsWith(".md")) {
              const noteContents = await Promise.race([
                resolveStreamContentString(entry),
                zip.failed,
              ]);
              writeResult(
                await importNoteWithReport(entry.path)(noteContents)({ db })()
              );
            } else {
              entry.autodrain();
            }
          }
        } catch (err) {
          console.error(err);
          writeResult({
            data: null,
            error: {
              code: "FAILED_IMPORT",
              message: `Failed reading '${fileName}'. The file seems to be corrupted.`,
            },
          });
        } finally {
          zip.close();
        }
      } else {
        response.status(422).json({
          data: null,
          error: "Only .md and .zip files can be imported.",
        });
        return;
      }
      response.end();
    })
  );

  return router;
};
