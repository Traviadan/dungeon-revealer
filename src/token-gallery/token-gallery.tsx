import * as React from "react";
import {
  Box,
  Button,
  Flex,
  HStack,
  IconButton,
  Input,
  SimpleGrid,
  Text,
  VStack,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import graphql from "babel-plugin-relay/macro";
import { useQuery } from "relay-hooks";
import * as Icon from "../feather-icons";
import { TokenGalleryContext } from "../map-tools/token-gallery-map-tool";
import {
  EditableTokenTemplate,
  TokenTemplateEditor,
} from "./token-template-editor";
import { TokenTemplateThumbnail } from "./token-template-thumbnail";
import {
  isTokenTemplateDrag,
  startTokenTemplateDrag,
} from "./token-template-drag";
import type { tokenGallery_TokenTemplatesQuery } from "./__generated__/tokenGallery_TokenTemplatesQuery.graphql";

const TokenTemplatesQuery = graphql`
  query tokenGallery_TokenTemplatesQuery @live {
    tokenTemplates {
      id
      title
      category
      tokenImage {
        id
        url
      }
      shape
      color
      size
      labelMode
      maximumHitPoints
      isVisibleForPlayers
    }
  }
`;

type TokenTemplate = NonNullable<
  tokenGallery_TokenTemplatesQuery["response"]["tokenTemplates"]
>[number];

const TokenTemplateItem = (props: {
  template: TokenTemplate;
  isSelected: boolean;
  onSelect: () => void;
  onEdit: () => void;
}) => {
  const { template } = props;
  return (
    <Box position="relative" role="group">
      <VStack
        as="button"
        type="button"
        width="100%"
        spacing="1"
        padding="1"
        borderRadius="md"
        borderWidth="2px"
        borderColor={props.isSelected ? "teal.500" : "transparent"}
        backgroundColor={props.isSelected ? "teal.50" : undefined}
        _hover={{ backgroundColor: props.isSelected ? "teal.50" : "gray.100" }}
        aria-pressed={props.isSelected}
        title={template.title}
        draggable
        onDragStart={(ev: React.DragEvent) =>
          startTokenTemplateDrag(ev, template.id)
        }
        onClick={props.onSelect}
      >
        <TokenTemplateThumbnail
          url={template.tokenImage.url}
          shape={template.shape}
          color={template.color}
          boxSize="48px"
        />
        <Text fontSize="xs" width="100%" isTruncated>
          {template.title}
        </Text>
      </VStack>
      <IconButton
        position="absolute"
        top="0"
        right="0"
        size="xs"
        aria-label={`Edit ${template.title}`}
        icon={<Icon.Edit boxSize="12px" />}
        // there is no hover on touch devices, but selecting works there
        opacity={props.isSelected ? 1 : 0}
        _groupHover={{ opacity: 1 }}
        _focus={{ opacity: 1, boxShadow: "outline" }}
        onClick={props.onEdit}
      />
    </Box>
  );
};

const groupByCategory = (templates: ReadonlyArray<TokenTemplate>) => {
  const groups = new Map<string, Array<TokenTemplate>>();
  for (const template of templates) {
    const group = groups.get(template.category);
    if (group) {
      group.push(template);
    } else {
      groups.set(template.category, [template]);
    }
  }
  return groups;
};

const createEmptyTemplate = (category: string): EditableTokenTemplate => ({
  id: null,
  title: "",
  category,
  tokenImageId: null,
  shape: "CIRCLE",
  color: "#1971c2",
  size: 1,
  labelMode: "NONE",
  maximumHitPoints: null,
  isVisibleForPlayers: false,
});

const toEditableTemplate = ({
  tokenImage,
  ...template
}: TokenTemplate): EditableTokenTemplate => ({
  ...template,
  tokenImageId: tokenImage.id,
});

/** Lists all items that can be added to the map by clicking or dragging them. */
export const TokenGallery = () => {
  const { selectedTemplate, setSelectedTemplate } =
    React.useContext(TokenGalleryContext);
  const [filter, setFilter] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string | null>(
    null
  );
  const [editedTemplate, setEditedTemplate] =
    React.useState<EditableTokenTemplate | null>(null);

  const response = useQuery<tokenGallery_TokenTemplatesQuery>(
    TokenTemplatesQuery,
    {},
    // the live query is not started if the data is only read from the store
    { fetchPolicy: "store-and-network" }
  );
  const templates = response.data?.tokenTemplates;
  if (!templates) {
    return null;
  }

  const groups = groupByCategory(templates);
  const categories = Array.from(groups.keys());
  // the category disappears together with its last item
  const category =
    selectedCategory !== null && groups.has(selectedCategory)
      ? selectedCategory
      : null;

  const needle = filter.trim().toLowerCase();
  const visibleGroups = Array.from(groups)
    .filter(([name]) => category === null || name === category)
    .map(
      ([name, items]) =>
        [
          name,
          items.filter((item) => item.title.toLowerCase().includes(needle)),
        ] as const
    )
    .filter(([, items]) => items.length > 0);

  const edit = (template: EditableTokenTemplate) => {
    setSelectedTemplate(null);
    setEditedTemplate(template);
  };

  return (
    <Flex
      position="absolute"
      top="12px"
      left="80px"
      width="300px"
      maxHeight="calc(100% - 100px)"
      flexDirection="column"
      borderRadius="10px"
      backgroundColor="white"
      boxShadow="0 0 9px 0 rgba(0, 0, 0, 0.3)"
      fontSize="sm"
      zIndex="1"
      // do not trigger any keyboard shortcuts of the map
      onKeyDown={(ev) => ev.stopPropagation()}
      // items can only be dropped on the map and not behind the gallery
      onDragOver={(ev) => {
        if (isTokenTemplateDrag(ev)) {
          ev.stopPropagation();
        }
      }}
    >
      {editedTemplate ? (
        <TokenTemplateEditor
          template={editedTemplate}
          categories={categories}
          onClose={() => setEditedTemplate(null)}
        />
      ) : (
        <>
          <Box padding="3" paddingBottom="2">
            <HStack spacing="2">
              <Input
                size="sm"
                type="search"
                aria-label="Filter"
                placeholder="Filter"
                value={filter}
                onChange={(ev) => setFilter(ev.target.value)}
              />
              <Button
                size="sm"
                flexShrink={0}
                leftIcon={<Icon.Plus boxSize="14px" />}
                onClick={() => edit(createEmptyTemplate(category ?? ""))}
              >
                New
              </Button>
            </HStack>
            {categories.length > 1 ? (
              <Wrap spacing="1" marginTop="2">
                {[null, ...categories].map((name) => (
                  <WrapItem key={name ?? ""}>
                    <Button
                      size="xs"
                      aria-pressed={name === category}
                      colorScheme={name === category ? "teal" : undefined}
                      onClick={() => setSelectedCategory(name)}
                    >
                      {name ?? "All"}
                    </Button>
                  </WrapItem>
                ))}
              </Wrap>
            ) : null}
          </Box>
          <Box overflowY="auto" paddingX="3" flex="1">
            {visibleGroups.map(([name, items]) => (
              <Box key={name} marginBottom="3">
                <Text fontWeight="bold" marginBottom="1">
                  {name}
                </Text>
                <SimpleGrid columns={4} spacing="1">
                  {items.map((template) => {
                    const isSelected = template.id === selectedTemplate?.id;
                    return (
                      <TokenTemplateItem
                        key={template.id}
                        template={template}
                        isSelected={isSelected}
                        onSelect={() =>
                          setSelectedTemplate(isSelected ? null : template)
                        }
                        onEdit={() => edit(toEditableTemplate(template))}
                      />
                    );
                  })}
                </SimpleGrid>
              </Box>
            ))}
            {visibleGroups.length === 0 ? (
              <Text marginBottom="3">No token found.</Text>
            ) : null}
          </Box>
          <Text
            fontSize="xs"
            color="gray.600"
            padding="2"
            textAlign="center"
            borderTopWidth="1px"
          >
            {selectedTemplate
              ? "Click on the map to add the token."
              : "Drag a token onto the map or select it."}
          </Text>
        </>
      )}
    </Flex>
  );
};
