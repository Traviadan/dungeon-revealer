import * as React from "react";
import {
  Box,
  Button,
  Flex,
  HStack,
  IconButton,
  Input,
  Text,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import graphql from "babel-plugin-relay/macro";
import { readableColor } from "polished";
import { useFragment, useMutation, useQuery } from "relay-hooks";
import * as Icon from "./feather-icons";
import { useSelectedItems } from "./shared-token-state";
import type { tokenStatusPanel_MapFragment$key } from "./__generated__/tokenStatusPanel_MapFragment.graphql";
import type { tokenStatusPanel_ConditionsQuery } from "./__generated__/tokenStatusPanel_ConditionsQuery.graphql";
import type {
  MapTokenUpdateManyPropertiesInput,
  tokenStatusPanel_UpdateTokensMutation,
} from "./__generated__/tokenStatusPanel_UpdateTokensMutation.graphql";
import type { tokenStatusPanel_ConditionCreateMutation } from "./__generated__/tokenStatusPanel_ConditionCreateMutation.graphql";
import type { tokenStatusPanel_ConditionUpdateMutation } from "./__generated__/tokenStatusPanel_ConditionUpdateMutation.graphql";
import type { tokenStatusPanel_ConditionDeleteMutation } from "./__generated__/tokenStatusPanel_ConditionDeleteMutation.graphql";

const MapFragment = graphql`
  fragment tokenStatusPanel_MapFragment on Map {
    id
    tokens {
      id
      currentHitPoints
      maximumHitPoints
      conditions {
        id
      }
    }
  }
`;

const ConditionsQuery = graphql`
  query tokenStatusPanel_ConditionsQuery @live {
    tokenConditions {
      id
      name
      color
    }
  }
`;

const UpdateTokensMutation = graphql`
  mutation tokenStatusPanel_UpdateTokensMutation(
    $input: MapTokenUpdateManyInput!
  ) {
    mapTokenUpdateMany(input: $input)
  }
`;

const ConditionCreateMutation = graphql`
  mutation tokenStatusPanel_ConditionCreateMutation(
    $input: TokenConditionCreateInput!
  ) {
    tokenConditionCreate(input: $input)
  }
`;

const ConditionUpdateMutation = graphql`
  mutation tokenStatusPanel_ConditionUpdateMutation(
    $input: TokenConditionUpdateInput!
  ) {
    tokenConditionUpdate(input: $input)
  }
`;

const ConditionDeleteMutation = graphql`
  mutation tokenStatusPanel_ConditionDeleteMutation(
    $input: TokenConditionDeleteInput!
  ) {
    tokenConditionDelete(input: $input)
  }
`;

const MAXIMUM_HIT_POINTS = 1000000;
const MAXIMUM_NAME_LENGTH = 40;

const parseHitPoints = (value: string) => {
  const number = Math.round(parseFloat(value));
  return Number.isFinite(number)
    ? Math.min(Math.max(number, 0), MAXIMUM_HIT_POINTS)
    : null;
};

/** The value all items have in common or `null`. */
const getCommonValue = <T extends unknown>(values: Array<T>) =>
  values.every((value) => value === values[0]) ? values[0] ?? null : null;

const blurOnEnter = (ev: React.KeyboardEvent<HTMLInputElement>) => {
  if (ev.key === "Enter") {
    ev.currentTarget.blur();
  }
};

/** The value is saved once the input is left or enter is pressed. */
const HitPointsInput = (props: {
  label: string;
  value: number | null;
  isDisabled?: boolean;
  onSave: (value: number | null) => void;
}) => {
  const value = props.value === null ? "" : String(props.value);
  const [draft, setDraft] = React.useState<string | null>(null);

  return (
    <Input
      size="xs"
      type="number"
      min={0}
      width="64px"
      aria-label={props.label}
      title={props.label}
      placeholder="–"
      isDisabled={props.isDisabled}
      value={draft ?? value}
      onChange={(ev) => setDraft(ev.target.value)}
      onKeyDown={blurOnEnter}
      onBlur={() => {
        if (draft !== null && draft !== value) {
          props.onSave(parseHitPoints(draft));
        }
        setDraft(null);
      }}
    />
  );
};

const HitPoints = (props: {
  tokens: ReadonlyArray<{
    currentHitPoints: number | null;
    maximumHitPoints: number | null;
  }>;
  update: (properties: MapTokenUpdateManyPropertiesInput) => void;
}) => {
  const [amount, setAmount] = React.useState("");
  const hasHitPoints = props.tokens.some(
    (token) => token.maximumHitPoints !== null
  );

  const change = (factor: 1 | -1) => {
    const hitPoints = parseHitPoints(amount);
    if (hitPoints) {
      props.update({ hitPointsChange: factor * hitPoints });
    }
    setAmount("");
  };

  return (
    <>
      <Flex alignItems="center" justifyContent="space-between">
        <Text fontWeight="bold">Hit points</Text>
        <HStack spacing="1">
          <HitPointsInput
            label="Current hit points"
            isDisabled={!hasHitPoints}
            value={getCommonValue(
              props.tokens.map((token) => token.currentHitPoints)
            )}
            onSave={(currentHitPoints) => {
              if (currentHitPoints !== null) {
                props.update({ currentHitPoints });
              }
            }}
          />
          <Text>/</Text>
          <HitPointsInput
            label="Maximum hit points"
            value={getCommonValue(
              props.tokens.map((token) => token.maximumHitPoints)
            )}
            // the hit points are removed if the input is empty
            onSave={(maximumHitPoints) =>
              props.update({ maximumHitPoints: maximumHitPoints || null })
            }
          />
        </HStack>
      </Flex>
      {hasHitPoints ? (
        <HStack
          as="form"
          spacing="1"
          marginTop="2"
          onSubmit={(ev: React.FormEvent) => {
            ev.preventDefault();
            change(-1);
          }}
        >
          <Input
            size="xs"
            type="number"
            min={0}
            flex="1"
            aria-label="Amount"
            placeholder="Amount"
            value={amount}
            onChange={(ev) => setAmount(ev.target.value)}
          />
          <Button size="xs" type="submit" colorScheme="red">
            Damage
          </Button>
          <Button size="xs" colorScheme="green" onClick={() => change(1)}>
            Heal
          </Button>
        </HStack>
      ) : null}
    </>
  );
};

const ColorInput = (props: {
  label: string;
  value: string;
  onChange: (color: string) => void;
}) => (
  <input
    type="color"
    aria-label={props.label}
    title={props.label}
    style={{ width: 28, height: 24, flexShrink: 0, cursor: "pointer" }}
    value={props.value}
    onChange={(ev) => props.onChange(ev.target.value)}
  />
);

type Condition = { id: string; name: string; color: string };

const EditableCondition = (props: { condition: Condition }) => {
  const { id } = props.condition;
  const [name, setName] = React.useState(props.condition.name);
  const [color, setColor] = React.useState(props.condition.color);
  const [update] = useMutation<tokenStatusPanel_ConditionUpdateMutation>(
    ConditionUpdateMutation
  );
  const [remove] = useMutation<tokenStatusPanel_ConditionDeleteMutation>(
    ConditionDeleteMutation
  );

  const savedRef = React.useRef(props.condition);
  const saveRef = React.useRef(() => {});
  saveRef.current = () => {
    const input = { id, name: name.trim(), color };
    const isChanged =
      input.name !== savedRef.current.name || color !== savedRef.current.color;
    if (isChanged && input.name) {
      savedRef.current = input;
      update({ variables: { input } });
    }
  };

  // the color input emits a lot of changes while the color is being selected
  React.useEffect(() => {
    const timeout = setTimeout(() => saveRef.current(), 300);
    return () => clearTimeout(timeout);
  }, [name, color]);
  // do not lose the last change if the editor is closed
  React.useEffect(() => () => saveRef.current(), []);

  return (
    <HStack spacing="1" marginTop="1">
      <ColorInput
        label={`Color of ${props.condition.name}`}
        value={color}
        onChange={setColor}
      />
      <Input
        size="xs"
        aria-label={`Name of ${props.condition.name}`}
        maxLength={MAXIMUM_NAME_LENGTH}
        value={name}
        onChange={(ev) => setName(ev.target.value)}
      />
      <IconButton
        size="xs"
        aria-label={`Delete ${props.condition.name}`}
        icon={<Icon.Trash boxSize="14px" />}
        onClick={() => remove({ variables: { input: { id } } })}
      />
    </HStack>
  );
};

// distinguishable defaults for new conditions
const COLORS = [
  "#2f9e44",
  "#e03131",
  "#1971c2",
  "#f08c00",
  "#9c36b5",
  "#0c8599",
  "#f5d90a",
  "#e64980",
  "#495057",
];

const NewCondition = (props: { conditions: ReadonlyArray<Condition> }) => {
  const defaultColor =
    COLORS.find(
      (color) => !props.conditions.some((item) => item.color === color)
    ) ?? COLORS[0];
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState<string | null>(null);
  const [create] = useMutation<tokenStatusPanel_ConditionCreateMutation>(
    ConditionCreateMutation
  );

  return (
    <HStack
      as="form"
      spacing="1"
      marginTop="1"
      onSubmit={(ev: React.FormEvent) => {
        ev.preventDefault();
        if (!name.trim()) {
          return;
        }
        create({
          variables: {
            input: { name: name.trim(), color: color ?? defaultColor },
          },
        });
        setName("");
        setColor(null);
      }}
    >
      <ColorInput
        label="Color of the new condition"
        value={color ?? defaultColor}
        onChange={setColor}
      />
      <Input
        size="xs"
        placeholder="New condition"
        aria-label="Name of the new condition"
        maxLength={MAXIMUM_NAME_LENGTH}
        value={name}
        onChange={(ev) => setName(ev.target.value)}
      />
      <Button size="xs" type="submit" flexShrink={0}>
        Add
      </Button>
    </HStack>
  );
};

const Conditions = (props: {
  tokens: ReadonlyArray<{ conditions: ReadonlyArray<{ id: string }> }>;
  update: (properties: MapTokenUpdateManyPropertiesInput) => void;
}) => {
  const [isEditing, setIsEditing] = React.useState(false);
  const response = useQuery<tokenStatusPanel_ConditionsQuery>(
    ConditionsQuery,
    {},
    // the live query is not started if the data is only read from the store
    { fetchPolicy: "store-and-network" }
  );

  if (!response.data) {
    return null;
  }

  const conditions = response.data.tokenConditions;
  const showEditor = isEditing || conditions.length === 0;

  return (
    <Box marginTop="3">
      <Flex alignItems="center" justifyContent="space-between">
        <Text fontWeight="bold">Conditions</Text>
        {conditions.length > 0 ? (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setIsEditing((isEditing) => !isEditing)}
          >
            {isEditing ? "Done" : "Edit"}
          </Button>
        ) : null}
      </Flex>
      {showEditor ? (
        <>
          {conditions.map((condition) => (
            <EditableCondition key={condition.id} condition={condition} />
          ))}
          <NewCondition conditions={conditions} />
        </>
      ) : (
        <Wrap spacing="1" marginTop="1">
          {conditions.map((condition) => {
            const isActive = props.tokens.every((token) =>
              token.conditions.some((item) => item.id === condition.id)
            );
            return (
              <WrapItem key={condition.id}>
                <Button
                  size="xs"
                  aria-pressed={isActive}
                  borderWidth="2px"
                  borderColor={condition.color}
                  backgroundColor={isActive ? condition.color : "white"}
                  color={isActive ? readableColor(condition.color) : "black"}
                  _hover={{ opacity: 0.8 }}
                  _active={{ opacity: 0.6 }}
                  onClick={() =>
                    props.update(
                      isActive
                        ? { removeConditionIds: [condition.id] }
                        : { addConditionIds: [condition.id] }
                    )
                  }
                >
                  {condition.name}
                </Button>
              </WrapItem>
            );
          })}
        </Wrap>
      )}
    </Box>
  );
};

/** Hit points and conditions of all selected tokens. */
export const TokenStatusPanel = (props: {
  map: tokenStatusPanel_MapFragment$key;
}) => {
  const map = useFragment(MapFragment, props.map);
  const [selectedItems] = useSelectedItems();
  const [updateTokens] =
    useMutation<tokenStatusPanel_UpdateTokensMutation>(UpdateTokensMutation);

  const tokens = map.tokens.filter((token) => selectedItems.has(token.id));
  if (tokens.length === 0) {
    return null;
  }

  const update = (properties: MapTokenUpdateManyPropertiesInput) => {
    updateTokens({
      variables: {
        input: {
          mapId: map.id,
          tokenIds: tokens.map((token) => token.id),
          properties,
        },
      },
    });
  };

  return (
    <Box
      // do not apply unsaved input to another token
      key={tokens.map((token) => token.id).join()}
      marginBottom="3"
      padding="3"
      borderRadius="10px"
      backgroundColor="white"
      boxShadow="0 0 9px 0 rgba(0, 0, 0, 0.3)"
      fontSize="sm"
    >
      <HitPoints tokens={tokens} update={update} />
      <Conditions tokens={tokens} update={update} />
    </Box>
  );
};
