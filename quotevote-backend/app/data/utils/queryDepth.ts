import {
  GraphQLError,
  Kind,
  specifiedRules,
  type FragmentDefinitionNode,
  type SelectionSetNode,
  type ValidationContext,
  type ValidationRule,
} from 'graphql';

/**
 * How deeply a request may nest fields (#838). The deepest frontend document nests 6,
 * and `pnpm check:contract` runs every frontend document through the limit.
 */
export const MAX_QUERY_DEPTH = 10;

/**
 * How deeply a selection set nests fields: `{ posts { entities { _id } } }` is 3.
 * Fragments count where they are spread. Introspection fields (`__schema`, `__type`)
 * are left out, so schema tools keep working.
 */
function selectionDepth(
  selectionSet: SelectionSetNode | undefined,
  getFragment: (name: string) => FragmentDefinitionNode | null | undefined,
  visiting: Set<string>
): number {
  if (!selectionSet) return 0;
  let deepest = 0;
  for (const selection of selectionSet.selections) {
    let depth = 0;
    if (selection.kind === Kind.FIELD) {
      if (selection.name.value.startsWith('__')) continue;
      depth = 1 + selectionDepth(selection.selectionSet, getFragment, visiting);
    } else if (selection.kind === Kind.INLINE_FRAGMENT) {
      depth = selectionDepth(selection.selectionSet, getFragment, visiting);
    } else {
      const name = selection.name.value;
      // A fragment that spreads itself is reported by another rule; don't loop on it here.
      const fragment = visiting.has(name) ? undefined : getFragment(name);
      if (fragment) {
        visiting.add(name);
        depth = selectionDepth(fragment.selectionSet, getFragment, visiting);
        visiting.delete(name);
      }
    }
    deepest = Math.max(deepest, depth);
  }
  return deepest;
}

/** A validation rule that refuses any operation nested deeper than `maxDepth`. */
export function queryDepthLimit(maxDepth: number = MAX_QUERY_DEPTH): ValidationRule {
  return (context: ValidationContext) => ({
    OperationDefinition(node) {
      const depth = selectionDepth(
        node.selectionSet,
        (name) => context.getFragment(name),
        new Set()
      );
      if (depth > maxDepth) {
        const name = node.name ? `"${node.name.value}" ` : '';
        context.reportError(
          new GraphQLError(
            `Operation ${name}is nested ${depth} levels deep; the limit is ${maxDepth}`,
            { nodes: [node] }
          )
        );
      }
    },
  });
}

/** graphql-js's own rules plus the depth limit, for code that calls `validate` directly. */
export const VALIDATION_RULES: ReadonlyArray<ValidationRule> = [
  ...specifiedRules,
  queryDepthLimit(),
];
