import * as React from "react";
import { readableColor } from "polished";
import { CanvasText } from "./canvas-text";
import { buildUrl } from "./public-url";

const MAXIMUM_BADGES = 6;

// The badges are placed on the edge of the token. They must neither cover the
// health bar above the token nor the title below the token.
const BADGE_ANGLES = [35, 0, -35, 145, 180, 215].map(
  (degrees) => (degrees * Math.PI) / 180
);

const getHealthColor = (healthRatio: number) =>
  healthRatio > 0.5 ? "#2f9e44" : healthRatio > 0.25 ? "#f08c00" : "#e03131";

const font = buildUrl("/fonts/Roboto-Bold.ttf");

type RenderOrder = {
  background: number;
  foreground: number;
  text: number;
};

const HealthBar = (props: {
  healthRatio: number;
  text: string | null;
  radius: number;
  opacity: number;
  renderOrder: RenderOrder;
}) => {
  const width = props.radius * 2;
  const height = props.radius * 0.34;
  const border = props.radius * 0.05;
  const innerWidth = width - 2 * border;
  const filledWidth = innerWidth * props.healthRatio;
  const y = props.radius + height * 0.7;

  return (
    <>
      <mesh position={[0, y, 0]} renderOrder={props.renderOrder.background}>
        <planeBufferGeometry attach="geometry" args={[width, height]} />
        <meshBasicMaterial
          attach="material"
          color="#212529"
          transparent={true}
          opacity={props.opacity}
        />
      </mesh>
      {filledWidth > 0 ? (
        <mesh
          position={[(filledWidth - innerWidth) / 2, y, 0]}
          scale={[filledWidth, height - 2 * border, 1]}
          renderOrder={props.renderOrder.foreground}
        >
          <planeBufferGeometry attach="geometry" args={[1, 1]} />
          <meshBasicMaterial
            attach="material"
            color={getHealthColor(props.healthRatio)}
            transparent={true}
            opacity={props.opacity}
          />
        </mesh>
      ) : null}
      {props.text ? (
        <CanvasText
          fontSize={height * 0.8}
          color="white"
          font={font}
          position={[0, y, 0]}
          renderOrder={props.renderOrder.text}
        >
          {props.text}
        </CanvasText>
      ) : null}
    </>
  );
};

const Badge = (props: {
  text: string;
  color: string;
  position: [number, number, number];
  radius: number;
  opacity: number;
  renderOrder: RenderOrder;
}) => (
  <>
    <mesh position={props.position} renderOrder={props.renderOrder.background}>
      <circleBufferGeometry attach="geometry" args={[props.radius, 32]} />
      <meshBasicMaterial
        attach="material"
        color="white"
        transparent={true}
        opacity={props.opacity}
      />
    </mesh>
    <mesh position={props.position} renderOrder={props.renderOrder.foreground}>
      <circleBufferGeometry
        attach="geometry"
        args={[props.radius * 0.88, 32]}
      />
      <meshBasicMaterial
        attach="material"
        color={props.color}
        transparent={true}
        opacity={props.opacity}
      />
    </mesh>
    <CanvasText
      fontSize={props.radius}
      color={readableColor(props.color)}
      font={font}
      position={props.position}
      renderOrder={props.renderOrder.text}
    >
      {props.text}
    </CanvasText>
  </>
);

/** Health bar and conditions of a token. Must be scaled together with the token. */
export const TokenStatusRenderer = (props: {
  healthRatio: number | null;
  /** Only available for the DM. */
  currentHitPoints: number | null;
  maximumHitPoints: number | null;
  conditions: ReadonlyArray<{ id: string; name: string; color: string }>;
  radius: number;
  opacity: number;
  renderOrder: RenderOrder;
}) => {
  const { radius, opacity, renderOrder, conditions } = props;

  const badges = conditions.map((condition) => ({
    id: condition.id,
    text: Array.from(condition.name).slice(0, 2).join(""),
    color: condition.color,
  }));
  if (badges.length > MAXIMUM_BADGES) {
    const hidden = badges.splice(MAXIMUM_BADGES - 1);
    badges.push({ id: "more", text: `+${hidden.length}`, color: "#495057" });
  }

  return (
    <>
      {props.healthRatio === null ? null : (
        <HealthBar
          healthRatio={props.healthRatio}
          text={
            props.maximumHitPoints === null
              ? null
              : `${props.currentHitPoints} / ${props.maximumHitPoints}`
          }
          radius={radius}
          opacity={opacity}
          renderOrder={renderOrder}
        />
      )}
      {badges.map((badge, index) => (
        <Badge
          key={badge.id}
          text={badge.text}
          color={badge.color}
          position={[
            Math.cos(BADGE_ANGLES[index]) * radius,
            Math.sin(BADGE_ANGLES[index]) * radius,
            0,
          ]}
          radius={radius * 0.28}
          opacity={opacity}
          renderOrder={renderOrder}
        />
      ))}
    </>
  );
};
