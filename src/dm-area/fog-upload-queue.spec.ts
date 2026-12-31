import { createFogUploadQueue } from "./fog-upload-queue";

const createUpload = (name: string, log: Array<string>) => {
  let finish = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return {
    finish,
    run: () => {
      log.push(name);
      return done;
    },
  };
};

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("createFogUploadQueue", () => {
  it("finishes publishing before saving newer progress", async () => {
    const log: Array<string> = [];
    const queue = createFogUploadQueue();
    const publish = createUpload("publish", log);
    const save = createUpload("save", log);

    queue.publish("a", publish.run);
    queue.save("a", save.run);
    await flush();
    expect(log).toEqual(["publish"]);

    publish.finish();
    await flush();
    expect(log).toEqual(["publish", "save"]);
  });

  it("skips waiting saves that are outdated", async () => {
    const log: Array<string> = [];
    const queue = createFogUploadQueue();
    const first = createUpload("save 1", log);

    queue.save("a", first.run);
    await flush();
    queue.save("a", createUpload("save 2", log).run);
    queue.save("b", createUpload("save other map", log).run);
    const last = createUpload("save 3", log);
    queue.save("a", last.run);

    first.finish();
    await flush();
    // the progress of another map is never skipped
    expect(log).toEqual(["save 1", "save other map"]);
  });

  it("never skips publishing and drops saves that are part of it", async () => {
    const log: Array<string> = [];
    const queue = createFogUploadQueue();
    const uploads = ["publish 1", "save", "publish 2"].map((name) =>
      createUpload(name, log)
    );
    uploads.forEach((upload) => upload.finish());

    queue.publish("a", uploads[0].run);
    queue.save("a", uploads[1].run);
    await queue.publish("a", uploads[2].run);
    expect(log).toEqual(["publish 1", "publish 2"]);
  });

  it("continues after a failed upload", async () => {
    const log: Array<string> = [];
    const queue = createFogUploadQueue();
    const failed = queue.publish("a", () => Promise.reject(new Error("nope")));
    const save = createUpload("save", log);
    save.finish();
    const saved = queue.save("a", save.run);

    await expect(failed).rejects.toThrow("nope");
    await saved;
    expect(log).toEqual(["save"]);
  });
});
