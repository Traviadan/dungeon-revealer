import * as React from "react";
import graphql from "babel-plugin-relay/macro";
import { useMutation } from "relay-hooks";
import type { useAddTokenFromTemplateMutation } from "./__generated__/useAddTokenFromTemplateMutation.graphql";

const AddTokenFromTemplateMutation = graphql`
  mutation useAddTokenFromTemplateMutation(
    $input: MapTokenAddFromTemplateInput!
  ) {
    mapTokenAddFromTemplate(input: $input)
  }
`;

/** Add an item of the token gallery to a map. */
export const useAddTokenFromTemplate = () => {
  const [mutate] = useMutation<useAddTokenFromTemplateMutation>(
    AddTokenFromTemplateMutation
  );
  return React.useCallback(
    (input: { mapId: string; tokenTemplateId: string; x: number; y: number }) =>
      mutate({ variables: { input } }),
    [mutate]
  );
};
