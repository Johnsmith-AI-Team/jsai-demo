export const frontendBoundaryRules = {
  'no-restricted-imports': ['error', {
    paths: [{ name: 'axios', message: 'Use @ai-live/api-client instead of axios.' }],
    patterns: [{
      group: ['**/apps/**', 'services/*', '../**/services/**', '@ai-live/*/src/*'],
      message: 'Cross-app, service and deep package imports are forbidden. Use public package exports.',
    }],
  }],
  'no-restricted-syntax': ['error', {
    selector: "CallExpression[callee.name='fetch']",
    message: 'Use @ai-live/api-client instead of calling fetch in components.',
  }],
};
