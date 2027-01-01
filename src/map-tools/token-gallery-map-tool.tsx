import * as React from "react";
import { animated } from "@react-spring/three";
import { usePinchWheelZoom } from "./drag-pan-zoom-map-tool";
import type { MapTool } from "./map-tool";
import { useAddTokenFromTemplate } from "../token-gallery/use-add-token-from-template";

type SelectedTokenTemplate = {
  id: string;
  color: string;
  /** Size in cells of the grid. */
  size: number;
};

type TokenGalleryContextValue = {
  /** The item that is added to the map by clicking on it. */
  selectedTemplate: SelectedTokenTemplate | null;
  setSelectedTemplate: (template: SelectedTokenTemplate | null) => void;
  columnWidth: number;
  addToken: (tokenTemplateId: string, position: [number, number]) => void;
};

export const TokenGalleryContext =
  React.createContext<TokenGalleryContextValue>(
    // TODO: use context that throws if no value is provided.
    undefined as any
  );

export const TokenGalleryContextProvider = (props: {
  children: React.ReactNode;
  currentMapId: string;
  columnWidth: number;
}): React.ReactElement => {
  const { currentMapId: mapId, columnWidth } = props;
  const [selectedTemplate, setSelectedTemplate] =
    React.useState<SelectedTokenTemplate | null>(null);
  const addTokenFromTemplate = useAddTokenFromTemplate();

  const value = React.useMemo<TokenGalleryContextValue>(
    () => ({
      selectedTemplate,
      setSelectedTemplate,
      columnWidth,
      addToken: (tokenTemplateId, [x, y]) => {
        addTokenFromTemplate({ mapId, tokenTemplateId, x, y });
      },
    }),
    [selectedTemplate, columnWidth, addTokenFromTemplate, mapId]
  );

  return (
    <TokenGalleryContext.Provider value={value}>
      {props.children}
    </TokenGalleryContext.Provider>
  );
};

/** Adds the selected item of the gallery upon a click and pans the map while dragging. */
export const TokenGalleryMapTool: MapTool = {
  id: "token-gallery-map-tool",
  Component: (props) => {
    const { mapContext } = props;
    usePinchWheelZoom(mapContext);
    const { selectedTemplate, columnWidth, addToken } =
      React.useContext(TokenGalleryContext);

    props.useMapGesture({
      onDrag: ({ movement, memo, event, tap }) => {
        if (tap) {
          if (selectedTemplate && event.button === 0) {
            // @ts-expect-error The point is missing in the types of the event.
            const point: THREE.Vector3 = event.point;
            addToken(
              selectedTemplate.id,
              mapContext.helper.threePointToImageCoordinates([point.x, point.y])
            );
          }
          return memo;
        }

        event.stopPropagation();
        memo = memo ?? mapContext.mapState.position.get();
        mapContext.setMapState({
          position: [
            memo[0] + movement[0] / mapContext.viewport.factor,
            memo[1] - movement[1] / mapContext.viewport.factor,
            0,
          ],
          immediate: true,
        });
        return memo;
      },
    });

    if (!selectedTemplate) {
      return null;
    }

    // the server uses the same formula for the token
    const radius = (columnWidth / 2) * selectedTemplate.size * 0.9;
    const scale = mapContext.helper.size.fromImageToThree(radius);

    return (
      <animated.mesh
        position={mapContext.pointerPosition}
        scale={[scale, scale, scale]}
      >
        <ringBufferGeometry attach="geometry" args={[1 - 0.05, 1, 128]} />
        <meshStandardMaterial
          attach="material"
          color={selectedTemplate.color}
          transparent
        />
      </animated.mesh>
    );
  },
};
