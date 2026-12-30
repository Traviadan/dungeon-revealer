import * as fs from "fs-extra";
import { pipeline, Readable } from "stream";
import { promisify } from "util";
import type { Request, RequestHandler, Response } from "express";
import { getTmpFile, handleUnexpectedError } from "./util";

const pipelineAsync = promisify(pipeline);

export type UploadedFile = {
  /** Temporary location of the file. It is removed after the request has been handled. */
  filePath: string;
  fileName: string;
};

// the type definitions of connect-busboy do not match the used busboy version
type FileInfo = { filename?: string };

class InvalidUploadError extends Error {}

/**
 * Write the first file of a multipart request to a temporary file.
 * Resolves with `null` if the request does not include a file.
 */
const receiveFile = async (req: Request): Promise<UploadedFile | null> => {
  const { busboy } = req;
  if (!busboy) {
    req.resume();
    return null;
  }

  const filePath = getTmpFile();
  let fileName: string | null = null;
  let writeTask: Promise<void> = Promise.resolve();

  try {
    await new Promise<void>((resolve, reject) => {
      busboy.on("file", (_: string, file: Readable, info: FileInfo) => {
        if (fileName !== null) {
          file.on("error", () => undefined);
          file.resume();
          return;
        }
        fileName = info.filename ?? "";
        writeTask = pipelineAsync(file, fs.createWriteStream(filePath));
        writeTask.catch(reject);
      });
      busboy.once("close", resolve);
      busboy.once("error", (err: Error) =>
        reject(new InvalidUploadError(err.message))
      );
      req.once("aborted", () =>
        reject(new InvalidUploadError("The upload has been aborted."))
      );
      req.pipe(busboy);
    });
    await writeTask;
  } catch (err) {
    req.unpipe(busboy);
    req.resume();
    // the remaining file stream (if any) must be closed before the temporary file can be removed
    busboy.on("error", () => undefined);
    busboy.destroy();
    await writeTask.catch(() => undefined);
    await fs.remove(filePath);
    throw err;
  }

  return fileName === null ? null : { filePath, fileName };
};

/**
 * Create a request handler that receives a single file.
 * All errors are transformed into a response, as an unhandled error would stop the whole server.
 */
export const handleFileUpload =
  (
    handler: (req: Request, res: Response, file: UploadedFile) => Promise<void>
  ): RequestHandler =>
  async (req, res) => {
    let file: UploadedFile | null = null;
    try {
      file = await receiveFile(req);
      if (file === null) {
        res.status(422).json({ data: null, error: "No file was sent." });
        return;
      }
      await handler(req, res, file);
    } catch (err) {
      if (err instanceof InvalidUploadError) {
        res.status(400).json({ data: null, error: "Invalid file upload." });
        return;
      }
      handleUnexpectedError(res)(err);
    } finally {
      if (file !== null) {
        await fs.remove(file.filePath).catch(console.error);
      }
    }
  };
