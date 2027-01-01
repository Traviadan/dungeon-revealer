import * as React from "react";
import {
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  HStack,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Portal,
  Select,
  Stack,
  Text,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import graphql from "babel-plugin-relay/macro";
import { useMutation, useQuery } from "relay-hooks";
import { TokenImagePopoverContent } from "../leva-plugin/leva-plugin-token-image";
import { useTokenImageUpload } from "../dm-area/token-image-upload";
import { TokenImageShape, tokenImageShapeLabels } from "../token-image-shape";
import { TokenTemplateThumbnail } from "./token-template-thumbnail";
import type { tokenTemplateEditor_CreateMutation } from "./__generated__/tokenTemplateEditor_CreateMutation.graphql";
import type {
  tokenTemplateEditor_UpdateMutation,
  TokenTemplateLabelMode,
} from "./__generated__/tokenTemplateEditor_UpdateMutation.graphql";
import type { tokenTemplateEditor_DeleteMutation } from "./__generated__/tokenTemplateEditor_DeleteMutation.graphql";
import type { tokenTemplateEditor_TokenImageQuery } from "./__generated__/tokenTemplateEditor_TokenImageQuery.graphql";

const CreateMutation = graphql`
  mutation tokenTemplateEditor_CreateMutation(
    $input: TokenTemplateCreateInput!
  ) {
    tokenTemplateCreate(input: $input)
  }
`;

const UpdateMutation = graphql`
  mutation tokenTemplateEditor_UpdateMutation(
    $input: TokenTemplateUpdateInput!
  ) {
    tokenTemplateUpdate(input: $input)
  }
`;

const DeleteMutation = graphql`
  mutation tokenTemplateEditor_DeleteMutation(
    $input: TokenTemplateDeleteInput!
  ) {
    tokenTemplateDelete(input: $input)
  }
`;

const TokenImageQuery = graphql`
  query tokenTemplateEditor_TokenImageQuery($id: ID!) {
    node(id: $id) {
      ... on TokenImage {
        id
        title
        url
      }
    }
  }
`;

export type EditableTokenTemplate = {
  /** `null` for a new item. */
  id: string | null;
  title: string;
  category: string;
  tokenImageId: string | null;
  shape: TokenImageShape;
  color: string;
  size: number;
  labelMode: TokenTemplateLabelMode;
  maximumHitPoints: number | null;
  isVisibleForPlayers: boolean;
};

const MAXIMUM_TITLE_LENGTH = 60;
const MAXIMUM_CATEGORY_LENGTH = 40;
const MAXIMUM_HIT_POINTS = 1000000;
const SIZES = [0.25, 0.5, 1, 2, 3, 4, 5, 6];

const Field = (props: {
  id: string;
  label: string;
  children: React.ReactNode;
}) => (
  <FormControl id={`token-template-${props.id}`}>
    <FormLabel fontSize="xs" marginBottom="1">
      {props.label}
    </FormLabel>
    {props.children}
  </FormControl>
);

const TokenImage = (props: {
  id: string;
  shape: TokenImageShape;
  color: string;
  onLoad: (title: string) => void;
}) => {
  const { data } = useQuery<tokenTemplateEditor_TokenImageQuery>(
    TokenImageQuery,
    { id: props.id }
  );
  const title = data?.node?.title;

  const onLoadRef = React.useRef(props.onLoad);
  React.useEffect(() => {
    onLoadRef.current = props.onLoad;
  });
  React.useEffect(() => {
    if (title) {
      onLoadRef.current(title);
    }
  }, [title]);

  return data?.node?.url ? (
    <TokenTemplateThumbnail
      url={data.node.url}
      shape={props.shape}
      color={props.color}
      boxSize="64px"
    />
  ) : (
    <Box boxSize="64px" />
  );
};

export const TokenTemplateEditor = (props: {
  template: EditableTokenTemplate;
  categories: ReadonlyArray<string>;
  onClose: () => void;
}) => {
  const [state, setState] = React.useState(props.template);
  const [hitPoints, setHitPoints] = React.useState(
    String(props.template.maximumHitPoints ?? "")
  );
  const change = (changes: Partial<EditableTokenTemplate>) =>
    setState((state) => ({ ...state, ...changes }));

  const imagePopover = useDisclosure();
  const [cropperNode, selectFile] = useTokenImageUpload();
  const showToast = useToast();

  const onCompleted = () => props.onClose();
  const onError = (error: unknown) => {
    console.error(error);
    showToast({
      title: "The change could not be saved.",
      status: "error",
      duration: 5000,
      isClosable: true,
      position: "top",
    });
  };
  const options = { onCompleted, onError };
  const [create, { loading: isCreating }] =
    useMutation<tokenTemplateEditor_CreateMutation>(CreateMutation, options);
  const [update, { loading: isUpdating }] =
    useMutation<tokenTemplateEditor_UpdateMutation>(UpdateMutation, options);
  const [remove, { loading: isDeleting }] =
    useMutation<tokenTemplateEditor_DeleteMutation>(DeleteMutation, options);
  const isSaving = isCreating || isUpdating || isDeleting;

  const title = state.title.trim();
  const category = state.category.trim();
  const isValid = Boolean(title && category && state.tokenImageId);

  const save = () => {
    const { id, tokenImageId, shape, color, size, labelMode } = state;
    if (!isValid || tokenImageId === null) {
      return;
    }
    const parsedHitPoints = Math.round(parseFloat(hitPoints));
    const properties = {
      title,
      category,
      tokenImageId,
      shape,
      color,
      size,
      labelMode,
      maximumHitPoints:
        parsedHitPoints >= 1
          ? Math.min(parsedHitPoints, MAXIMUM_HIT_POINTS)
          : null,
      isVisibleForPlayers: state.isVisibleForPlayers,
    };
    if (id === null) {
      create({ variables: { input: { properties } } });
    } else {
      update({ variables: { input: { id, properties } } });
    }
  };

  return (
    <>
      <Portal>{cropperNode}</Portal>
      <Stack
        as="form"
        spacing="3"
        overflowY="auto"
        padding="3"
        onSubmit={(ev: React.FormEvent) => {
          ev.preventDefault();
          save();
        }}
      >
        <HStack spacing="3">
          {state.tokenImageId ? (
            <TokenImage
              id={state.tokenImageId}
              shape={state.shape}
              color={state.color}
              onLoad={(title) =>
                setState((state) =>
                  state.title === ""
                    ? {
                        ...state,
                        title: title.slice(0, MAXIMUM_TITLE_LENGTH),
                      }
                    : state
                )
              }
            />
          ) : (
            <Box
              boxSize="64px"
              flexShrink={0}
              borderWidth="2px"
              borderStyle="dashed"
              borderRadius="full"
            />
          )}
          <Popover
            isLazy
            placement="right-start"
            isOpen={imagePopover.isOpen}
            onOpen={imagePopover.onOpen}
            onClose={imagePopover.onClose}
            closeOnBlur={cropperNode === null}
          >
            <PopoverTrigger>
              <Button size="sm">
                {state.tokenImageId ? "Change image" : "Select image"}
              </Button>
            </PopoverTrigger>
            <Portal>
              <PopoverContent width="400px">
                <TokenImagePopoverContent
                  onSelect={(tokenImageId) => {
                    change({ tokenImageId });
                    imagePopover.onClose();
                  }}
                  onSelectFile={(file, connection) => {
                    imagePopover.onClose();
                    selectFile(file, [connection], ({ tokenImageId }) =>
                      change({ tokenImageId })
                    );
                  }}
                />
              </PopoverContent>
            </Portal>
          </Popover>
        </HStack>

        <Field id="title" label="Name">
          <Input
            size="sm"
            maxLength={MAXIMUM_TITLE_LENGTH}
            value={state.title}
            onChange={(ev) => change({ title: ev.target.value })}
          />
        </Field>
        <Field id="category" label="Category">
          <Input
            size="sm"
            list="token-template-categories"
            maxLength={MAXIMUM_CATEGORY_LENGTH}
            value={state.category}
            onChange={(ev) => change({ category: ev.target.value })}
          />
          <datalist id="token-template-categories">
            {props.categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <HStack spacing="2" alignItems="flex-end">
          <Field id="shape" label="Shape">
            <Select
              size="sm"
              value={state.shape}
              onChange={(ev) =>
                change({ shape: ev.target.value as TokenImageShape })
              }
            >
              {Object.entries(tokenImageShapeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <input
            type="color"
            aria-label="Color"
            title="Color"
            style={{ width: 40, height: 32, flexShrink: 0, cursor: "pointer" }}
            value={state.color}
            onChange={(ev) => change({ color: ev.target.value })}
          />
        </HStack>
        <HStack spacing="2">
          <Field id="size" label="Size">
            <Select
              size="sm"
              value={state.size}
              onChange={(ev) => change({ size: parseFloat(ev.target.value) })}
            >
              {SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}x
                </option>
              ))}
            </Select>
          </Field>
          <Field id="hit-points" label="Hit points">
            <Input
              size="sm"
              type="number"
              min={1}
              max={MAXIMUM_HIT_POINTS}
              placeholder="–"
              value={hitPoints}
              onChange={(ev) => setHitPoints(ev.target.value)}
            />
          </Field>
        </HStack>
        <Field id="label" label="Label on the map">
          <Select
            size="sm"
            value={state.labelMode}
            onChange={(ev) =>
              change({ labelMode: ev.target.value as TokenTemplateLabelMode })
            }
          >
            <option value="NONE">None</option>
            <option value="TITLE">{title || "Name"}</option>
            <option value="NUMBERED">
              {title || "Name"} 1, {title || "Name"} 2, …
            </option>
          </Select>
        </Field>
        <Checkbox
          isChecked={state.isVisibleForPlayers}
          onChange={(ev) => change({ isVisibleForPlayers: ev.target.checked })}
        >
          <Text fontSize="sm">Visible to players</Text>
        </Checkbox>

        <Flex justifyContent="space-between">
          {state.id === null ? (
            <span />
          ) : (
            <Button
              size="sm"
              variant="ghost"
              colorScheme="red"
              isDisabled={isSaving}
              onClick={() => {
                if (state.id !== null) {
                  remove({ variables: { input: { id: state.id } } });
                }
              }}
            >
              Delete
            </Button>
          )}
          <HStack spacing="1">
            <Button size="sm" variant="ghost" onClick={props.onClose}>
              Abort
            </Button>
            <Button
              size="sm"
              type="submit"
              colorScheme="teal"
              isDisabled={!isValid || isSaving}
            >
              Save
            </Button>
          </HStack>
        </Flex>
      </Stack>
    </>
  );
};
