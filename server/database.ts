import * as sqlite3 from "sqlite3";
import * as sqlite from "sqlite";
import * as path from "path";
import * as migration0 from "./migrations/0";
import * as migration1 from "./migrations/1";
import * as migration2 from "./migrations/2";
import * as migration3 from "./migrations/3";
import * as migration4 from "./migrations/4";

/**
 * @param {{ dataPath: string }}
 */
const loadDatabase = ({ databasePath }: { databasePath: string }) =>
  sqlite.open({
    filename: databasePath,
    driver: sqlite3.Database,
  });

const runMigrations = async (
  db: sqlite.Database,
  {
    dataPath,
    starterPackPath,
  }: { dataPath: string; starterPackPath: string | null }
) => {
  const result = await db.get(`PRAGMA "user_version";`);
  let userVersion = null;
  if (result) {
    userVersion = result.user_version || 0;
  }
  switch (userVersion) {
    case 0: {
      await migration0.migrate({ db });
    }
    // fall through
    case 1: {
      await migration1.migrate({ db, dataPath });
    }
    // fall through
    case 2: {
      await migration2.migrate({ db });
    }
    // fall through
    case 3: {
      await migration3.migrate({ db });
    }
    // fall through
    case 4: {
      await migration4.migrate({ db, dataPath, starterPackPath });
    }
  }

  return db;
};

export const initialize = ({
  dataPath,
  databasePath = path.join(dataPath, `db.sqlite`),
  starterPackPath = null,
}: {
  dataPath: string;
  databasePath?: string;
  /** Directory of the token that are added to the gallery of a new database. */
  starterPackPath?: string | null;
}) =>
  Promise.resolve()
    .then(() => loadDatabase({ databasePath }))
    .then((db) => runMigrations(db, { dataPath, starterPackPath }));
