"use strict";

// These packages are published as ES modules only.
const esModules = [
  "htmlparser2",
  "domhandler",
  "domutils",
  "dom-serializer",
  "domelementtype",
  "entities",
].join("|");

module.exports = {
  roots: ["<rootDir>/src", "<rootDir>/server"],
  transform: {
    "^.+\\.tsx?$": "babel-jest",
    [`/node_modules/(${esModules})/.+\\.js$`]: "babel-jest",
  },
  transformIgnorePatterns: [
    `/node_modules/(?!(.+/node_modules/)?(${esModules})/)`,
  ],
  snapshotFormat: {
    escapeString: true,
    printBasicPrototype: true,
  },
};
