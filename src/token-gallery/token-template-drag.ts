import type * as React from "react";

/** Identifies an item of the token gallery that is dragged onto the map. */
const MIME_TYPE = "application/x-dungeon-revealer-token-template";

export const startTokenTemplateDrag = (
  ev: React.DragEvent,
  tokenTemplateId: string
) => {
  ev.dataTransfer.setData(MIME_TYPE, tokenTemplateId);
  ev.dataTransfer.effectAllowed = "copy";
};

export const isTokenTemplateDrag = (ev: React.DragEvent) =>
  ev.dataTransfer.types.includes(MIME_TYPE);

export const getDraggedTokenTemplateId = (ev: React.DragEvent) =>
  ev.dataTransfer.getData(MIME_TYPE);
