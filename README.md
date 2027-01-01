# dungeon-revealer

[![Build Status](https://img.shields.io/github/actions/workflow/status/Traviadan/dungeon-revealer/build-ci.yml?branch=master)](https://github.com/Traviadan/dungeon-revealer/actions)
[![Release](https://img.shields.io/github/v/release/Traviadan/dungeon-revealer?logo=github&color=orange)](https://github.com/Traviadan/dungeon-revealer/releases/latest)

Dungeon Revealer is an open source self-hosted app for playing pen and paper such as Dungeon and Dragons or Cyberpunk or other tabletop games together.

The main features include revealing game maps to players, moving around tokens on a map, a dice roll chat and sharing notes and images.

Dungeon Revealer supports both desktop clients and mobile clients, such as tablets or phones. The players can use their own devices or watch the map together on one big screen, such as a TV.

## About this fork

This is a continuation of [dungeon-revealer/dungeon-revealer](https://github.com/dungeon-revealer/dungeon-revealer), which has not been maintained since 2023. Its last release was v1.17.1. This fork continues with version 2: it keeps the app secure and up to date and adds new features. Many thanks to the original authors and all contributors!

New in version 2:

- **Token gallery:** Add map symbols, enemies and your own token to a map by drag and drop.
- **Hit points and conditions:** Token can have a health bar and self-defined conditions.
- **Control the view of the players:** The DM decides which part of the map the players see, e.g. on a TV.
- **Security:** Several security holes and server crashes are fixed.
- **Up to date:** The app runs on Node.js 26 with updated dependencies.

See the [releases](https://github.com/Traviadan/dungeon-revealer/releases) for all changes.

The [wiki of the original project](https://github.com/dungeon-revealer/dungeon-revealer/wiki) has a detailed walkthrough. It describes v1.17.1, but most of it still applies.

## What the DM Sees

![alt text](https://user-images.githubusercontent.com/14338007/83942937-68312280-a7f8-11ea-9a63-8307f1c12d50.png "DM's View")

You can protect the DM area by setting a password.

## What the players see

![alt text](https://user-images.githubusercontent.com/14338007/83942940-6e270380-a7f8-11ea-9eb5-ec440ea57c83.png "Player's view")

## Getting Started

### Docker

Docker is the recommended way to run dungeon-revealer. The [docker image](https://github.com/Traviadan/dungeon-revealer/pkgs/container/dungeon-revealer) is available for x64:

| Tag      | Content                                         |
| -------- | ----------------------------------------------- |
| `latest` | The latest release.                             |
| `v2.1.0` | A specific release.                             |
| `dev`    | The current development state (`master` branch) |

To create an instance, run the following:

```bash
docker pull ghcr.io/traviadan/dungeon-revealer:latest
docker run -e DM_PASSWORD=<password> -e PC_PASSWORD=<password> -p <PORT>:3000 -v <DATA_DIR>:/usr/src/app/data -d ghcr.io/traviadan/dungeon-revealer:latest
```

Or use Docker Compose:

```yaml
services:
  dungeon-revealer:
    image: ghcr.io/traviadan/dungeon-revealer:latest
    restart: unless-stopped
    ports:
      - "<PORT>:3000"
    environment:
      DM_PASSWORD: "<password>"
      PC_PASSWORD: "<password>"
    volumes:
      - <DATA_DIR>:/usr/src/app/data
```

- Replace `<password>` with your chosen passwords. Leaving a variable undefined will disable authentication and allow public access for that section of the map. If only `PC_PASSWORD` is set, the DM section is protected by that same password. Always set `DM_PASSWORD` if players must not access the DM section.
- Replace `<PORT>` with your preferred port.
- `<DATA_DIR>` is the directory on the host filesystem in which you want to store the maps and settings. `<DATA_DIR>` **must be an absolute path.** One way to achieve this in linux is to navigate to the directory you want in the terminal and then use `$PWD/data` as `<DATA_DIR>`.

In your browser, go to `<YOUR_IPADDRESS>:<PORT>/dm`. If your players are on the local network, have them go to `<YOUR_IPADDRESS>:<PORT>`.

### From source

There are no prebuilt binaries of this fork. Without Docker, you can build the app yourself with Node.js 26:

```bash
git clone https://github.com/Traviadan/dungeon-revealer.git
cd dungeon-revealer
npm ci
npm run build
DM_PASSWORD=<password> PC_PASSWORD=<password> npm start
```

Then go to `localhost:3000/dm` in your browser and point your players to `<YOUR_IPADDRESS>:3000`. This information is also present in the terminal window.

### Updating from version 1

Make a backup of your data directory first, then start version 2 with the same data directory. There is no image for 32-bit ARM and arm64 (e.g. Raspberry Pi) anymore.

### Using the app

The app is separated into two sections. One for the dungeon master and one for the players.

#### Dungeon Master

To use dungeon-revealer, the game master and the players must be on the same local network (usually a wifi network). The game master will start the server (see [Getting Started](#getting-started)), navigate to the server's URL in a web browser, click on the Dungeon Master link, and then enter a password if it is set. At this point, they will be prompted to upload an image file of the map to share with the other players. The other players will navigate to the server using their own browsers (laptop, tablet, or phone) and will remain at the home page. The connection information is displayed in the terminal for convenience.

To clear areas of the map, click and draw on the map. You can switch the brush mode by clicking the "Reveal" or "Shroud" button. Alternatively, you can select an area to clear or shroud by clicking the "Select Area" button. Whenever the game master clears some of the fog of war from the map and it is ready to share with the players, they will click "Send" and the revealed areas of the map will appear in the players' browsers. What appears as a shadow to the DM will appear as pure blackness to players, thus only revealing the cleared sections of the map to them. The "Mark" button will display a circle for a period of time to indicate a point of interest.

To switch to a different map, click "Map Library", and then select one of the maps you have already uploaded and click "Load". The "LIVE" indicator in the lower right indicates if the map currently on the dungeon master page is being presented on the player page. the "Stop Sharing" button will blank the player page in preparation for a new map to be loaded.

You can control which part of the map the players see, for example if the map is shown on a TV:

- "Show View" shows the players the part of the map that you currently see.
- "Follow Me" lets their view follow all your movements until you click it again.
- "Whole Map" shows them the whole map.

You can add token with the "Token" tool. Click anywhere on the map to place it. The token can be changed by opening the context menu trough right-clicking on a single token. You can alter it's label, color and size.

###### Token Gallery

The "Gallery" tool contains ready-made token for map symbols, enemies and characters. Drag one of them onto the map, or select it and click on the map as often as you want to add it. Token like goblins are numbered automatically.

- "New" adds your own token. Upload an image or select an existing one, and choose its category, size, color, hit points, label and whether the players can see it. "Use whole image" keeps an image as it is instead of cutting out a part of it.
- The pencil button of a token changes or deletes it. Token that are already on a map stay the same.
- The size relates to the grid of the map, e.g. a token with the size `2x` covers 2 x 2 cells.
- The shape "Round" cuts the image to a circle, "Round with color" adds a colored background and border, and "Whole image" shows the image without cutting anything off. You can change the "Image shape" of a token on the map at any time.

The symbols are made by [several authors](public/token-starter-pack/LICENSE.md) of [game-icons.net](https://game-icons.net) and available under the [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) license.

###### Hit Points and Conditions

Select one or multiple token to change their hit points and conditions in the panel on the right side.

- Enter the maximum hit points to show a health bar above the token. Clear the input to remove it again.
- Enter an amount and press "Damage" (or the enter key) or "Heal" to change the current hit points.
- Click a condition to add it to the token or to remove it again. With "Edit" you can create your own conditions with a name and a color. They are available on all maps. The token shows the first two letters of each condition.

You can see the exact hit points, the players only see the health bar without any numbers. Copied token keep their hit points and conditions.

##### Shortcuts

| Key            | Functionality                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------- |
| `1`            | select move tool.                                                                             |
| `2`            | select area tool.                                                                             |
| `3`            | select brush tool.                                                                            |
| `4`            | select mark tool.                                                                             |
| `5`            | select token tool.                                                                            |
| `6`            | select token gallery.                                                                         |
| `Shift`        | toggle between hide/reveal.                                                                   |
| `CMD/Ctrl + S` | push map to players.                                                                          |
| Hold `Alt`     | use move tool while `Alt` key is pressed and return to previous mode after `Alt` is released. |

#### Players

Navigate to the server using a web browser and wait at the home page. (The connection information is displayed in the terminal for convenience.) When the dungeon master is ready, they will push a map to your webpage. You will see either a black screen or a partially covered image. You can zoom in/out and pan the map. On a long click you will place a "point of interest" on the map that will show as a red circle.

To only show the map without any controls (e.g. on a TV), add `?map_only` to the address: `<YOUR_IPADDRESS>:<PORT>/?map_only`. If you open it in the same browser as the DM section, no additional login is required. On another device, log in once with the player password. The map shows up as soon as the DM clicks "Send".

## Contributing

See the [CONTRIBUTING.md](CONTRIBUTING.md).
