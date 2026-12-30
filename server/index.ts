import once from "lodash/once";
import flatMap from "lodash/flatMap";
import * as os from "os";
import { bootstrapServer } from "./server";
import { getEnv } from "./env";
import type { Socket } from "net";

const env = getEnv(process.env);

const getPublicInterfaces = () => {
  const ifaces = os.networkInterfaces();
  const publicInterfaces: Array<string> = [];
  for (const iface of flatMap(Object.values(ifaces))) {
    if (iface == null || iface.family !== "IPv4") {
      continue;
    }
    publicInterfaces.push(`http://${iface.address}:${env.PORT}`);
  }
  return publicInterfaces;
};

const getListeningAddresses = () => {
  if (env.HOST === "0.0.0.0") {
    return getPublicInterfaces();
  }
  return [`http://${env.HOST}:${env.PORT}`];
};

// A single failed operation must not end the session for all connected players.
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection", reason);
});

bootstrapServer(env)
  .then(({ httpServer }) => {
    const server = httpServer.listen(env.PORT, env.HOST, () => {
      let versionString;
      if (env.VERSION.status === "release") {
        versionString = env.VERSION.appVersion;
      } else if (env.VERSION.status === "development") {
        versionString = `${env.VERSION.commit}\nThis development version is ${env.VERSION.commitsAhead} commits ahead of ${env.VERSION.tag}!\n`;
      } else {
        versionString = `${env.VERSION.appVersion}\nI couldn't verify the git commit of this version, but I think it's based on ${env.VERSION.appVersion}.\n`;
      }

      console.log(`\nStarting dungeon-revealer@${versionString} 

Configuration:
- HOST: ${env.HOST} 
- PORT: ${env.PORT}
- PUBLIC_URL: ${env.PUBLIC_URL || "<none>"}

dungeon-revealer is reachable via the following addresses:
`);

      const addresses = getListeningAddresses();

      addresses.forEach((address) => {
        console.log(`- ${address}`);
      });

      console.log(`
Player Section: ${addresses[0]}
DM Section: ${addresses[0]}/dm`);

      if (env.PC_PASSWORD && !env.DM_PASSWORD) {
        console.warn(
          `\nWARNING: Only PC_PASSWORD is set. The DM section uses the same password, so all players can access it. Set DM_PASSWORD to prevent this.`
        );
      } else if (!env.DM_PASSWORD) {
        console.warn(
          `\nWARNING: DM_PASSWORD is not set. Everyone who can reach this server has full access.`
        );
      }

      console.log(`\n-------------------\n`);
    });

    const connections = new Set<Socket>();
    server.on("connection", (connection) => {
      connections.add(connection);
      connection.on("close", () => {
        connections.delete(connection);
      });
    });

    const shutdownHandler = once(() => {
      console.log("Shutting down");
      httpServer.close((err) => {
        if (err) {
          console.error(err);
          process.exitCode = 1;
        }
      });

      for (const connection of connections) {
        connection.destroy();
      }
    });

    process.on("SIGINT", shutdownHandler);
  })
  .catch((err) => {
    console.error("Failed starting dungeon-revealer.", err);
    process.exit(1);
  });
