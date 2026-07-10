'use strict';

// Physical (left/right) layout props don't flip for RTL locales; the logical
// (start/end) equivalents do. React Native's TextStyle.textAlign has no
// start/end values at all (only 'auto' | 'left' | 'right' | 'center' |
// 'justify'), so that one is handled separately as a banned-value check
// requiring 'auto' instead of a banned-key check.
const PHYSICAL_TO_LOGICAL = {
  marginLeft: 'marginStart',
  marginRight: 'marginEnd',
  paddingLeft: 'paddingStart',
  paddingRight: 'paddingEnd',
  left: 'start',
  right: 'end',
  borderLeftWidth: 'borderStartWidth',
  borderRightWidth: 'borderEndWidth',
  borderTopLeftRadius: 'borderTopStartRadius',
  borderTopRightRadius: 'borderTopEndRadius',
  borderBottomLeftRadius: 'borderBottomStartRadius',
  borderBottomRightRadius: 'borderBottomEndRadius',
};

// "left"/"right" are common, generic property names outside of styling
// (positions in a tree, ranges, etc). Only flag them within a recognizable
// style context to avoid false positives; the unambiguous CSS-only names
// (marginLeft, borderTopLeftRadius, ...) are flagged everywhere.
const AMBIGUOUS_KEYS = new Set(['left', 'right']);

function isStyleContext(ancestors) {
  return ancestors.some((node) => {
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'MemberExpression' &&
      node.callee.object.type === 'Identifier' &&
      node.callee.object.name === 'StyleSheet' &&
      node.callee.property.type === 'Identifier' &&
      node.callee.property.name === 'create'
    ) {
      return true;
    }
    if (node.type === 'JSXAttribute' && node.name.type === 'JSXIdentifier' && node.name.name === 'style') {
      return true;
    }
    return false;
  });
}

function getKeyName(key) {
  if (key.type === 'Identifier') return key.name;
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  return null;
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow physical (left/right) layout props in favor of logical (start/end) props for RTL support.',
    },
    schema: [],
    messages: {
      physicalProp: '"{{key}}" is a physical layout property and breaks RTL layouts. Use "{{replacement}}" instead.',
      textAlignPhysical:
        "textAlign: '{{value}}' is not RTL-safe. React Native's textAlign has no start/end values — use 'auto' instead.",
    },
  },
  create(context) {
    return {
      Property(node) {
        const keyName = getKeyName(node.key);
        if (!keyName) return;

        if (keyName === 'textAlign' && node.value.type === 'Literal') {
          if (node.value.value === 'left' || node.value.value === 'right') {
            context.report({
              node: node.value,
              messageId: 'textAlignPhysical',
              data: { value: String(node.value.value) },
            });
          }
          return;
        }

        const replacement = PHYSICAL_TO_LOGICAL[keyName];
        if (!replacement) return;

        const ancestors = context.sourceCode
          ? context.sourceCode.getAncestors(node)
          : context.getAncestors();
        if (AMBIGUOUS_KEYS.has(keyName) && !isStyleContext(ancestors)) {
          return;
        }

        context.report({
          node: node.key,
          messageId: 'physicalProp',
          data: { key: keyName, replacement },
        });
      },
    };
  },
};
