import pluginPackageJson from 'prettier-plugin-packagejson';
import pluginTailwindcss from 'prettier-plugin-tailwindcss';

export default {
  semi: true,
  singleQuote: true,
  tabWidth: 2,
  trailingComma: 'es5',
  printWidth: 100,
  bracketSpacing: true,
  arrowParens: 'always',
  endOfLine: 'lf',
  plugins: [pluginPackageJson, pluginTailwindcss],
  overrides: [
    { files: '*.{json,yml,yaml}', options: { tabWidth: 2 } },
    { files: '*.md', options: { printWidth: 120, proseWrap: 'always' } },
  ],
};
