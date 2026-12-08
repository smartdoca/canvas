import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const typesDirectory = resolve('dist/types')
const declarationFiles = new Set(
  readdirSync(typesDirectory, { recursive: true })
    .filter(file => file.endsWith('.d.ts'))
    .map(file => resolve(typesDirectory, file)),
)
const resolution = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler }

for (const file of declarationFiles) {
  const source = readFileSync(file, 'utf8')
  const declaration = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  const edits = []

  function updateSpecifier(specifier) {
    if (!specifier || !ts.isStringLiteral(specifier) || !/^\.\.?\//.test(specifier.text)) return

    const target = ts.resolveModuleName(specifier.text, file, resolution, ts.sys).resolvedModule
    if (!target || !declarationFiles.has(resolve(target.resolvedFileName))) {
      throw new Error(`Cannot resolve "${specifier.text}" in ${relative(typesDirectory, file)}`)
    }

    // TypeScript resolves the ESM .js specifier to the corresponding .d.ts file.
    const path = relative(dirname(file), target.resolvedFileName).split(sep).join('/').replace(/\.d\.ts$/, '.js')
    const esmSpecifier = path.startsWith('../') ? path : `./${path}`
    if (esmSpecifier !== specifier.text) {
      edits.push({ start: specifier.getStart(declaration), end: specifier.end, text: JSON.stringify(esmSpecifier) })
    }
  }

  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = node.moduleSpecifier
      // Vite includes these styles in the runtime build.
      if (ts.isImportDeclaration(node) && !node.importClause && ts.isStringLiteral(specifier) && specifier.text.endsWith('.css')) {
        edits.push({ start: node.getStart(declaration), end: node.end, text: '' })
      } else {
        updateSpecifier(specifier)
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      updateSpecifier(node.argument.literal)
    }
    ts.forEachChild(node, visit)
  }

  visit(declaration)
  if (edits.length === 0) continue

  let emitted = source
  for (const { start, end, text } of edits.sort((left, right) => right.start - left.start)) {
    emitted = emitted.slice(0, start) + text + emitted.slice(end)
  }
  writeFileSync(file, emitted)
}

writeFileSync(resolve(typesDirectory, 'style.css.d.ts'), 'export {}\n')
