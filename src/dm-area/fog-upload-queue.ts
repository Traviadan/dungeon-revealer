type Upload = () => Promise<unknown>;

/**
 * Publishing the fog also overwrites the saved progress. The uploads must
 * therefore reach the server in the order in which they were requested.
 */
export const createFogUploadQueue = () => {
  let lastUpload: Promise<unknown> = Promise.resolve();
  const newestIds = new Map<string, number>();
  let nextId = 0;

  const enqueue = (mapId: string, upload: Upload, canBeSkipped: boolean) => {
    const id = nextId++;
    newestIds.set(mapId, id);

    const result = lastUpload.then(async () => {
      if (canBeSkipped && newestIds.get(mapId) !== id) {
        return;
      }
      await upload();
    });
    // a failed upload must not block the following ones
    lastUpload = result.catch(() => {});
    return result;
  };

  return {
    /** Skipped if there is a newer upload for the map once it is its turn. */
    save: (mapId: string, upload: Upload) => enqueue(mapId, upload, true),
    publish: (mapId: string, upload: Upload) => enqueue(mapId, upload, false),
  };
};
