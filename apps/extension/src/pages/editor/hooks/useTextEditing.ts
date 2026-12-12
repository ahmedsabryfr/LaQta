// Inline text editing: a textarea laid exactly over the text, styled with the text's preset so
// what is typed looks like the committed result (same font, weight, line height, halo or box).
import { useCallback, useEffect, useRef } from 'react';
import type Konva from 'konva';
import type { TextShape } from '@/types/annotation';
import { TEXT_LINE_HEIGHT } from '../utils/textMeasure';
import { getTextLookCss, layoutText } from '../utils/textLook';
import { normalizeTextStyle } from '../utils/shapeMigration';
import { resolveTextCommit } from '../utils/textCommit';
import type { UseTextEditingProps, TextEditParams } from '../types';

interface CreateTextareaParams {
  shape: TextShape;
  /** Viewport position of the text origin (its top-left before rotation). */
  origin: { x: number; y: number };
  initialText?: string;
  isNewText?: boolean;
}

interface ActiveTextEdit {
  shapeId: string;
  textarea: HTMLTextAreaElement;
  /** Closes the editor. `commit` saves the text; otherwise the shape goes back to how it was. */
  finish: (commit: boolean) => void;
  /** Re-applies the look after the shape's style changed (context bar, Ctrl+B). */
  restyle: (shape: TextShape) => void;
}

/** The fields that make up a text's look; a change to any of them is worth an undo step. */
const LOOK_FIELDS = ['fill', 'fontSize', 'fontFamily', 'fontWeight', 'style', 'align'] as const;

const hasLookChanged = (before: TextShape, after: TextShape) =>
  LOOK_FIELDS.some((field) => before[field] !== after[field]);

/** Room for the caret after the last character. */
const CARET_SLACK_PX = 2;
const PLACEHOLDER = 'Type here...';

const useTextEditing = ({
  stageRef,
  shapesRef,
  setShapes,
  commitShapes,
  commitShapeById,
  setShapeById,
  setSelectedId,
  displayScale,
  imageWidth,
  editingShape,
  setEditingTextShapeId,
}: UseTextEditingProps) => {
  const activeEditRef = useRef<ActiveTextEdit | null>(null);
  const safeScale = Math.max(displayScale || 1, 0.0001);

  /** Commits the open text edit, if any. Returns true when there was one. */
  const finishActiveTextEdit = useCallback(() => {
    const active = activeEditRef.current;
    if (!active) return false;
    active.finish(true);
    return true;
  }, []);

  // Never leave a stray textarea behind when the editor goes away.
  useEffect(() => () => activeEditRef.current?.finish(false), []);

  // A style picked while typing restyles the open editor at once.
  useEffect(() => {
    const active = activeEditRef.current;
    if (active && editingShape?.type === 'text' && editingShape.id === active.shapeId) {
      active.restyle(editingShape);
    }
  }, [editingShape]);

  const createTextarea = useCallback(
    ({ shape, origin, initialText = '', isNewText = false }: CreateTextareaParams) => {
      // An edit still open elsewhere is saved first, the same as clicking away from it.
      finishActiveTextEdit();
      setEditingTextShapeId(shape.id);

      const originalShape: TextShape = { ...shape };
      let current: TextShape = { ...shape };
      let isAuto = shape.autoWidth !== false;
      const fixedWidth = typeof shape.width === 'number' && shape.width > 0 ? shape.width : null;
      let hasTypedContent = !!initialText;

      const textarea = document.createElement('textarea');
      textarea.value = initialText;
      textarea.spellcheck = false;
      // A textarea is two rows tall by default; the editor sizes itself to the text.
      textarea.rows = 1;
      if (isNewText) textarea.placeholder = PLACEHOLDER;
      textarea.dataset.laqtaTextEditor = 'true';
      document.body.appendChild(textarea);

      Object.assign(textarea.style, {
        position: 'fixed',
        margin: '0',
        border: 'none',
        outline: 'none',
        resize: 'none',
        overflow: 'hidden',
        zIndex: '9999',
        boxSizing: 'border-box',
        lineHeight: String(TEXT_LINE_HEIGHT),
        WebkitAppearance: 'none',
        appearance: 'none',
      });

      /** Lays the editor out from the current look, in viewport pixels. */
      const applyLayout = () => {
        const text = textarea.value || (isNewText ? PLACEHOLDER : ' ');
        const fontSize = current.fontSize * safeScale;
        const layout = layoutText(
          {
            text,
            x: current.x * safeScale,
            fontSize,
            fontFamily: current.fontFamily || 'Poppins',
            fontWeight: current.fontWeight,
            style: normalizeTextStyle(current.style),
            ink: current.fill,
            autoWidth: isAuto,
            width: isAuto ? null : (fixedWidth ?? 0) * safeScale,
          },
          imageWidth * safeScale
        );
        const css = getTextLookCss(layout.look, current.align ?? 'left');
        const padX = layout.look.box?.padX ?? 0;
        const padY = layout.look.box?.padY ?? 0;
        const rotation = current.rotation || 0;
        Object.assign(textarea.style, css, {
          left: `${origin.x - padX}px`,
          top: `${origin.y - padY}px`,
          fontSize: `${fontSize}px`,
          width: `${layout.textWidth + padX * 2 + (isAuto ? CARET_SLACK_PX : 0)}px`,
          whiteSpace: layout.wrapWidth === null ? 'pre' : 'pre-wrap',
          transformOrigin: `${padX}px ${padY}px`,
          transform: `rotate(${rotation}deg)`,
          opacity: String(current.opacity ?? 1),
        });
        textarea.style.height = 'auto';
        textarea.style.height = `${Math.max(textarea.scrollHeight, layout.textHeight + padY * 2)}px`;
      };

      const handleInput = () => {
        const text = textarea.value;
        if (text) {
          hasTypedContent = true;
          // Keeps the shape's text current for anything drawn from it (a step's connector).
          setShapeById(shape.id, { text });
        } else if (hasTypedContent) {
          // Cleared: typing again starts a fresh auto-width text.
          isAuto = true;
          hasTypedContent = false;
        }
        applyLayout();
      };

      const removeShape = (record: boolean) => {
        const nextShapes = shapesRef.current.filter((item) => item.id !== shape.id);
        if (record) commitShapes(nextShapes);
        else setShapes(nextShapes);
      };

      let finished = false;
      const finish = (commit: boolean) => {
        if (finished) return;
        finished = true;
        if (activeEditRef.current?.textarea === textarea) activeEditRef.current = null;
        textarea.removeEventListener('blur', handleBlur);

        if (commit) {
          const result = resolveTextCommit(textarea.value, isNewText, originalShape.text);
          const autoWidthChanged = isAuto !== (originalShape.autoWidth !== false);
          if (result.kind === 'discard') {
            removeShape(false);
          } else if (result.kind === 'delete') {
            removeShape(true);
          } else if (
            result.kind === 'save' ||
            autoWidthChanged ||
            hasLookChanged(originalShape, current)
          ) {
            commitShapeById(shape.id, {
              text: result.text,
              autoWidth: isAuto,
              width: isAuto ? null : fixedWidth,
            });
          }
          // 'unchanged' with the same look: the shape already shows it; no history entry.
        } else if (isNewText) {
          removeShape(false);
        } else {
          setShapeById(shape.id, { ...originalShape });
        }

        textarea.remove();
        setEditingTextShapeId(null);
        setSelectedId(null);
      };

      // Clicking anywhere else (canvas, toolbar, another window) saves the text.
      const handleBlur = () => finish(true);

      textarea.addEventListener('input', handleInput);
      textarea.addEventListener('blur', handleBlur);
      textarea.addEventListener('keydown', (event) => {
        // Enter (without Shift) and Escape both save; Shift+Enter adds a line.
        if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Escape') {
          event.preventDefault();
          finish(true);
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
          event.preventDefault();
          const fontWeight = current.fontWeight === 'bold' ? 'normal' : 'bold';
          current = { ...current, fontWeight };
          setShapeById(shape.id, { fontWeight });
          applyLayout();
        }
        // Typing never reaches the editor's shortcuts.
        event.stopPropagation();
      });

      activeEditRef.current = {
        shapeId: shape.id,
        textarea,
        finish,
        restyle: (next) => {
          current = { ...current, ...next, text: current.text };
          applyLayout();
        },
      };

      applyLayout();
      // Focus now, inside the click that opened the editor, so the first keystroke lands here
      // rather than on the page (where it would trigger a tool shortcut).
      textarea.focus({ preventScroll: true });
      if (!isNewText) textarea.select();

      return textarea;
    },
    [
      commitShapeById,
      commitShapes,
      finishActiveTextEdit,
      imageWidth,
      safeScale,
      setEditingTextShapeId,
      setSelectedId,
      setShapeById,
      setShapes,
      shapesRef,
    ]
  );

  // Handle double-click on existing text to edit
  const handleTextDoubleClick = useCallback(
    (shape: TextShape) => {
      const stage = stageRef.current;
      if (!stage) return;
      const textNode = stage.findOne(`#${shape.id}`) as Konva.Text | null;
      if (!textNode) return;
      const stageBox = stage.container().getBoundingClientRect();
      const textPosition = textNode.getAbsolutePosition();
      createTextarea({
        shape,
        origin: { x: stageBox.left + textPosition.x, y: stageBox.top + textPosition.y },
        initialText: shape.text || '',
        isNewText: false,
      });
    },
    [stageRef, createTextarea]
  );

  // Handle creating new text with immediate editing
  const startInlineTextEdit = useCallback(
    ({ shape, stagePosition }: TextEditParams) => {
      const stage = stageRef.current;
      if (!stage) return;
      const stageBox = stage.container().getBoundingClientRect();
      createTextarea({
        shape,
        origin: { x: stageBox.left + stagePosition.x, y: stageBox.top + stagePosition.y },
        initialText: '',
        isNewText: true,
      });
    },
    [stageRef, createTextarea]
  );

  return {
    handleTextDoubleClick,
    startInlineTextEdit,
    finishActiveTextEdit,
  };
};

export default useTextEditing;
