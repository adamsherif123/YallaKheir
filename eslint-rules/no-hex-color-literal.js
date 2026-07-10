'use strict';

const HEX_PATTERN = /#[0-9a-fA-F]{3,8}\b/;

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow raw hex color literals outside /theme/tokens.ts.',
    },
    schema: [],
    messages: {
      hexLiteral: 'Import from @/theme/tokens.',
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (filename.replace(/\\/g, '/').endsWith('theme/tokens.ts')) {
      return {};
    }

    return {
      Literal(node) {
        if (typeof node.value === 'string' && HEX_PATTERN.test(node.value)) {
          context.report({ node, messageId: 'hexLiteral' });
        }
      },
      TemplateElement(node) {
        if (typeof node.value.raw === 'string' && HEX_PATTERN.test(node.value.raw)) {
          context.report({ node, messageId: 'hexLiteral' });
        }
      },
    };
  },
};
