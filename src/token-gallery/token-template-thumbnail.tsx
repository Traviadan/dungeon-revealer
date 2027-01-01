import * as React from "react";
import { Box } from "@chakra-ui/react";
import type { TokenImageShape } from "../token-image-shape";

/** Shows an item of the gallery the same way as it will be shown on the map. */
export const TokenTemplateThumbnail = (props: {
  url: string;
  shape: TokenImageShape;
  color: string;
  boxSize: string;
}) => (
  <Box
    boxSize={props.boxSize}
    flexShrink={0}
    borderRadius={props.shape === "FREE" ? undefined : "full"}
    backgroundColor={props.shape === "BADGE" ? props.color : undefined}
    padding={props.shape === "BADGE" ? "4%" : undefined}
  >
    <img
      src={props.url}
      alt=""
      loading="lazy"
      // otherwise the image would be dragged instead of the item
      draggable={false}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        borderRadius: props.shape === "FREE" ? undefined : "50%",
      }}
    />
  </Box>
);
