import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const readText = async (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('spotlight is a first-class tool', async () => {
  const catalog = await readText('../src/pages/editor/utils/toolCatalog.ts');
  const types = await readText('../src/types/annotation.ts');
  const sidebar = await readText('../src/pages/editor/ToolSidebar.tsx');

  assert.match(catalog, /id: 'spotlight'/, 'spotlight must be offered in the tool rail');
  assert.match(types, /interface SpotlightShape/, 'spotlight needs its own shape type');
  assert.match(types, /\| SpotlightShape/, 'spotlight must join the AnnotationShape union');
  assert.match(sidebar, /spotlight: \w+/, 'spotlight needs a sidebar icon');
});

test('every tool shortcut is unique', async () => {
  const catalog = await readText('../src/pages/editor/utils/toolCatalog.ts');
  const block = catalog.match(/TOOL_GROUPS[^=]*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(block, 'TOOL_GROUPS must be a literal array');

  const shortcuts = [
    ...[...block[1].matchAll(/shortcut:\s*'([^']*)'/g)].map(([, value]) => value),
    ...[...block[1].matchAll(/aliases:\s*\[([^\]]*)\]/g)].flatMap(([, list]) =>
      [...list.matchAll(/'([^']*)'/g)].map(([, value]) => value)
    ),
  ]
    .map((value) => value.toLowerCase())
    .filter(Boolean);

  assert.ok(shortcuts.length > 0, 'tools must declare shortcuts');
  assert.equal(
    new Set(shortcuts).size,
    shortcuts.length,
    `tool shortcuts must not collide: ${shortcuts.join(', ')}`
  );
});

test('one dim overlay covers every spotlight hole', async () => {
  const stage = await readText('../src/pages/editor/EditorStage.tsx');
  const overlay = await readText('../src/pages/editor/stage/shapes/SpotlightDimOverlay.tsx');

  assert.equal(
    stage.match(/<SpotlightDimOverlay/g)?.length,
    1,
    'the overlay must be rendered once for all spotlights, not once per shape'
  );
  const highlightsAt = stage.indexOf('<HighlightOverlay');
  assert.ok(
    highlightsAt > -1 && highlightsAt < stage.indexOf('renderShapes(redactions)'),
    'the highlight blend overlay is the first thing on the layer, under redactions'
  );
  const redactionsAt = stage.indexOf('renderShapes(redactions)');
  const dimAt = stage.indexOf('<SpotlightDimOverlay');
  const annotationsAt = stage.indexOf('renderShapes(annotations)');
  assert.ok(
    redactionsAt > -1 && redactionsAt < dimAt && dimAt < annotationsAt,
    'redactions paint under the dim and other annotations above it'
  );
  assert.match(
    overlay,
    /ctx\.fill\('evenodd'\)/,
    'holes must be punched with the even-odd rule so corner radii are respected'
  );
  assert.match(overlay, /traceRoundedRect/, 'holes must follow the shape corner radius');
});

test('spotlights survive transform and crop like other rect shapes', async () => {
  const transforms = await readText('../src/pages/editor/hooks/useTransformHandlers.ts');
  const crop = await readText('../src/pages/editor/utils/cropUtils.ts');

  assert.match(transforms, /shape\.type === 'spotlight'/, 'spotlight must be resizable');
  assert.match(crop, /shape\.type === 'spotlight'/, 'spotlight must be rebased on crop');
});

test('redaction offers an irreversible pixelate style', async () => {
  const types = await readText('../src/types/annotation.ts');
  const stage = await readText('../src/pages/editor/stage/shapes/BlurShape.tsx');
  const redaction = await readText('../src/pages/editor/utils/redaction.ts');

  assert.match(types, /type BlurStyle = 'gaussian' \| 'pixelate'/, 'blur needs a style union');
  assert.match(redaction, /pixelateInto/, 'pixelate needs a real block average');
  assert.match(stage, /renderRedaction\(/, 'the shape must render the redaction itself');
  assert.doesNotMatch(stage, /\.cache\(/, 'a display-resolution Konva cache leaks the sharp image');
});

test('text legibility modes are all rendered', async () => {
  const types = await readText('../src/types/annotation.ts');
  const stage = await readText('../src/pages/editor/stage/shapes/TextShape.tsx');
  const look = await readText('../src/pages/editor/utils/textLook.ts');

  const modes = types.match(/type TextStyleMode = ([^;]+);/);
  assert.ok(modes, 'text styles must be a union type');
  // One look spec serves the canvas text and the inline editor, so they cannot drift apart.
  assert.match(stage, /layoutText\(/, 'the renderer must take its look from textLook');

  for (const mode of [...modes[1].matchAll(/'([a-z]+)'/g)].map(([, value]) => value)) {
    if (mode === 'plain') continue;
    assert.match(look, new RegExp(`case '${mode}'`), `text style "${mode}" must have a look`);
  }
});

test('shape edits can be nudged, duplicated and reordered', async () => {
  const shortcuts = await readText('../src/pages/editor/hooks/useKeyboardShortcuts.ts');
  const selection = await readText('../src/pages/editor/hooks/useSelection.ts');
  const nudge = await readText('../src/pages/editor/hooks/useNudge.ts');

  assert.match(shortcuts, /NUDGE_DELTAS/, 'arrow keys must nudge the selection');
  assert.match(
    shortcuts,
    /tagName === 'INPUT'\s*\|\|\s*tagName === 'TEXTAREA'/,
    'shortcuts must stay out of the way while typing'
  );
  assert.match(selection, /handleDuplicateSelected/, 'selection must be duplicable');
  assert.match(selection, /handleReorderSelected/, 'selection must be reorderable');
  assert.match(
    nudge,
    /cancelPendingNudgeCommit/,
    'a debounced nudge must not commit after a later edit'
  );
});

test('export copies the working image 1:1 instead of resampling the stage', async () => {
  const render = await readText('../src/pages/editor/utils/exportRender.ts');
  const actions = await readText('../src/pages/editor/hooks/useExportActions.ts');
  const stage = await readText('../src/pages/editor/EditorStage.tsx');

  assert.match(render, /ctx\.drawImage\(image, 0, 0\)/, 'the base image must be drawn 1:1');
  assert.match(render, /layer\.toCanvas\(/, 'only the annotation layer is rendered by Konva');
  assert.doesNotMatch(
    actions,
    /stageRef\.current\.toCanvas/,
    'the whole stage must not be resampled'
  );
  assert.match(stage, /name=\{ANNOTATION_LAYER_NAME\}/, 'the annotation layer must be findable');
});

test('text editor, renderer and measurement share one line height', async () => {
  const editing = await readText('../src/pages/editor/hooks/useTextEditing.ts');
  const shape = await readText('../src/pages/editor/stage/shapes/TextShape.tsx');
  const measure = await readText('../src/pages/editor/utils/textMeasure.ts');
  const render = await readText('../src/pages/editor/utils/exportRender.ts');

  assert.match(editing, /lineHeight: String\(TEXT_LINE_HEIGHT\)/, 'the textarea uses the constant');
  assert.match(shape, /lineHeight=\{TEXT_LINE_HEIGHT\}/, 'the Konva Text uses the constant');
  assert.doesNotMatch(measure, /fontSize \* 1\.\d/, 'measureText must not hard-code a line height');
  assert.doesNotMatch(editing, /requestAnimationFrame|setTimeout/, 'focus is set synchronously');
  assert.match(shape, /name=\{isEmpty \? EXPORT_HIDDEN_NAME/, 'the placeholder is marked');
  assert.match(render, /EXPORT_HIDDEN_NAME/, 'the export hides marked nodes');
});

test('the editor session is autosaved, restored and set aside with Undo', async () => {
  const payload = await readText('../src/pages/editor/hooks/useImagePayload.ts');
  const session = await readText('../src/pages/editor/hooks/useEditorSession.ts');
  const reset = await readText('../src/pages/editor/hooks/useEditorReset.ts');
  const layout = await readText('../src/pages/editor/hooks/useMultiImageSession.ts');
  const setAside = await readText('../src/pages/editor/hooks/useSetAsideSession.ts');

  assert.match(
    payload,
    /sessionStorage\.getItem\(TAB_SESSION_KEY\)/,
    "with no new capture, a reload reopens the tab's own session"
  );
  assert.match(session, /putSession\(/, 'changes are saved');
  assert.match(session, /'beforeunload'/, 'leaving with unexported work asks first');
  for (const [name, source] of [
    ['useEditorReset', reset],
    ['useMultiImageSession', layout],
  ]) {
    assert.doesNotMatch(source, /confirm\(/, `${name} offers Undo instead of confirm()`);
    assert.match(source, /flushSession\(\)/, `${name} saves before setting the image aside`);
  }
  assert.match(
    reset,
    /commitShapesWithImage\(\[\], initialSourceSnapshot\)/,
    'Start over is undoable'
  );
  assert.match(
    setAside,
    /if \(!pending\.keepInRecents\) void deleteSession\(/,
    'a set-aside session stays in Recent edits unless it is not worth keeping'
  );
});
