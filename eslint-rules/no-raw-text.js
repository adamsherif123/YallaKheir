'use strict';

// components/Text.tsx is the only place allowed to import react-native's own
// Text — it wraps it once so every other component gets themed font family,
// size, and color for free instead of hardcoding them ad hoc.
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow importing Text from react-native outside components/Text.tsx.',
    },
    schema: [],
    messages: {
      rawText:
        'Do not import Text from "react-native" directly — use the themed Text from "@/components/Text" instead.',
    },
  },
  create(context) {
    const filename = (context.filename ?? context.getFilename()).replace(/\\/g, '/');
    if (filename.endsWith('components/Text.tsx')) {
      return {};
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'react-native') return;
        for (const specifier of node.specifiers) {
          if (
            specifier.type === 'ImportSpecifier' &&
            specifier.imported.type === 'Identifier' &&
            specifier.imported.name === 'Text'
          ) {
            context.report({ node: specifier, messageId: 'rawText' });
          }
        }
      },
    };
  },
};
