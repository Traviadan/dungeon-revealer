# Contributing

This document will help you setting up this project on your machine for development. If you just want to use dungeon-revealer we recommend using the docker image. [See the README for more information](README.md#getting-started).

## Required Software

Make sure you have the following software installed:

- Node.js 26 (verify with `node --version`)
- npm 11 (verify with `npm --version`)

## Setting up the project

These are the most important commands for getting the dev server up and running.

### Install dependencies

```bash
npm install
```

### Build backend and frontend

```bash
npm run build
```

### Run built application

```bash
npm run start
```

### Run application in dev mode

The server and frontend will be reloaded/restarted once the code has been modified.

Run the backend server:

```bash
npm run start:server:dev
```

Run the react development server:

```bash
npm run start:frontend:dev
```

visit `http://localhost:4000`

## Compile executables for distribution

We use caxa for bundling the built project as a binary. The built binaries can be found in the `bin` folder.

### Unix and darwin

```bash
npm run compile
```

### Windows

```bash
npm run compile:win
```

The executables are located in the bin folder.

## TypeScript

The code of the server and the frontend is written in TypeScript. Please do not add new JavaScript files under `src` and `server`.

The build checks the types of the server. Run the following command after the build to check the types of the frontend:

```bash
npm run typecheck
```

ESLint checks the whole code for common mistakes. The rules are in `eslint.config.js`:

```bash
npm run eslint
```
