import * as path from "path";
import * as fs from "fs-extra";
import { randomUUID } from "crypto";
import type { Database } from "sqlite";

type FileRecord = {
  id: string;
  title: string;
  /** Relative to the storage directory. */
  path: string;
  createdAt: number;
};

type FileUploadRow = {
  id: string;
  title: string;
  path: string;
  created_at: number;
};

type ResolvePathResult =
  | { error: { code: string }; data: null }
  | { error: null; data: { filePath: string } };

const createDatabaseInterface = (db: Database) => {
  const transformRecord = ({
    id,
    title,
    created_at: createdAt,
    path,
  }: FileUploadRow): FileRecord => ({
    id,
    title,
    createdAt,
    path,
  });

  const createFileUploadRecord = ({ id, title, path, createdAt }: FileRecord) =>
    db.run(
      `
        INSERT INTO "file_uploads" (
          "id",
          "title",
          "path",
          "created_at"
        ) VALUES (
          ?, ?, ?, ?
        );
      `,
      [id, title, path, createdAt]
    );

  const selectManyOffset = ({ offset = 0 }: { offset?: number }) =>
    db
      .all<Array<FileUploadRow>>(
        `
          SELECT
            "id",
            "title",
            "path",
            "created_at"
          FROM "file_uploads"
          ORDER BY "created_at" DESC
          LIMIT 20 OFFSET ?
          ;
        `,
        [offset]
      )
      .then((records) => records.map(transformRecord));

  const selectPath = (id: string) =>
    db
      .get<Pick<FileUploadRow, "path">>(
        `
          SELECT "path"
          FROM "file_uploads"
          WHERE
            "id" = ?
          ;
        `,
        [id]
      )
      .then((record) => (record ? record.path : null));

  const selectRecordById = (id: string) =>
    db
      .get<FileUploadRow>(
        `
          SELECT
            "id",
            "title",
            "path",
            "created_at"
          FROM "file_uploads"
          WHERE
            "id" = ?
          ;
        `,
        [id]
      )
      .then((record) => (record ? transformRecord(record) : null));

  const deleteRecordById = (id: string) =>
    db.run(
      `
        DELETE
        FROM "file_uploads"
        WHERE
          "id" = ?
        ;
      `,
      [id]
    );

  const updateTitleWhereId = (id: string, title: string) =>
    db.run(
      `
        UPDATE "file_uploads"
        SET
          "title" = ?
        WHERE
          "id" = ?
        ;
      `,
      [title, id]
    );

  return {
    createFileUploadRecord,
    selectManyOffset,
    selectPath,
    selectRecordById,
    deleteRecordById,
    updateTitleWhereId,
  };
};

export class FileStorage {
  private _storageDirectoryPath: string;
  private _db: ReturnType<typeof createDatabaseInterface>;

  constructor({ dataDirectory, db }: { dataDirectory: string; db: Database }) {
    this._storageDirectoryPath = path.join(dataDirectory, "files");
    this._db = createDatabaseInterface(db);
    fs.mkdirpSync(this._storageDirectoryPath);
  }

  async store({
    fileName: originalFileName,
    filePath,
    fileExtension,
  }: {
    fileName: string;
    filePath: string;
    fileExtension: string | null;
  }) {
    const id = randomUUID();
    const fileName = `${id}.${fileExtension}`;
    const destinationPath = path.join(this._storageDirectoryPath, fileName);
    const relativeDestinationPath = path.relative(
      this._storageDirectoryPath,
      destinationPath
    );

    await fs.move(filePath, destinationPath);
    await this._db.createFileUploadRecord({
      id,
      title: originalFileName,
      path: relativeDestinationPath,
      createdAt: new Date().getTime(),
    });

    const record = await this.getById(id);

    return record;
  }

  async list(offset: number) {
    const records = await this._db.selectManyOffset({ offset });
    return records;
  }

  async getById(id: string) {
    const record = await this._db.selectRecordById(id);
    return record;
  }

  async deleteById(id: string) {
    const file = await this.getById(id);
    if (!file) return;
    await fs.unlink(
      path.resolve(path.join(this._storageDirectoryPath, file.path))
    );
    await this._db.deleteRecordById(id);
  }

  async updateById(id: string, { title }: { title?: string }) {
    if (title !== undefined) {
      await this._db.updateTitleWhereId(id, title);
    }
    const record = await this.getById(id);
    return record;
  }

  async resolvePath(fileId: string): Promise<ResolvePathResult> {
    const filePath = await this._db.selectPath(fileId);

    if (!filePath) {
      return {
        error: {
          code: "ERR_NOT_FOUND",
        },
        data: null,
      };
    }
    return {
      error: null,
      data: { filePath: path.resolve(this._storageDirectoryPath, filePath) },
    };
  }
}
