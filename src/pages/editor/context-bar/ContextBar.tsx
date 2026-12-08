// The docked strip under the header. It shows only the controls that apply to the active tool or
// the selection; a selected shape is edited on its own and never changes the tool's defaults.
// Several selected shapes show the controls they share, with differing values left unpicked.
import type { KeyboardEvent, MouseEvent } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Bold } from 'lucide-react';
import type { CropAspect } from '@/types/annotation';
import { COLOR_PRESETS } from '../constants';
import { FONT_GROUPS } from '../utils/textLook';
import type { StyleTarget } from '../hooks/useToolState';
import {
  HIGHLIGHTER_PALETTE,
  SIZE_PRESET_LABELS,
  SIZE_SCALES,
  TOOL_SIZE_KIND,
  getSizePresetIndex,
  getVisibleStyleFields,
  type StyleField,
  type ToolStyle,
} from '../utils/toolStyles';
import { getRailLabel, getToolLabel } from '../utils/toolCatalog';
import { MAGNIFY_ZOOM_PRESETS } from '../utils/magnifyGeometry';
import type { VariantControl } from '../hooks/useToolVariants';
import ColorField from './ColorField';
import { Divider, FieldLabel, NumberField, Segmented, SliderField, Toggle } from './controls';
import SelectionActions, { type ContextBarSelection } from './SelectionActions';
import StepRenumber, { type ContextBarStepRenumber } from './StepRenumber';

export type { ContextBarSelection, ContextBarStepRenumber };

const percent = (value: number) => `${Math.round(value * 100)}%`;

const CROP_ASPECTS = [
  { id: 'free', label: 'Free' },
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '16:9', label: '16:9' },
] as const;

export interface ContextBarStepNumber {
  /** `next` edits the number the next step gets; `selected` renumbers the selected step. */
  kind: 'next' | 'selected';
  value: number;
  onChange: (value: number) => void;
}

export interface ContextBarCrop {
  aspect: CropAspect;
  onAspectChange: (aspect: CropAspect) => void;
  canApply: boolean;
  onApply: () => void;
  onCancel: () => void;
}

interface ContextBarProps {
  styleTarget: StyleTarget | null;
  onChangeStyle: (patch: Partial<ToolStyle>) => void;
  onSetAsDefault: () => void;
  isSampling: boolean;
  onStartSampling: () => void;
  stepNumber: ContextBarStepNumber | null;
  /** Start at + Renumber, for the Step tool and selected steps. */
  stepRenumber?: ContextBarStepRenumber | null;
  /** Shape or Redact variants: switch the tool, or convert the selected shape. */
  variants?: VariantControl | null;
  selection: ContextBarSelection | null;
  crop: ContextBarCrop | null;
  /** Escape in a typed field leaves the field and returns to the select tool. */
  onInputEscape: () => void;
}

const BAR_CLASS =
  'relative z-20 flex h-12 shrink-0 items-center gap-3 overflow-x-auto border-b border-slate-200 bg-white px-4 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';

const ContextBar = ({
  styleTarget,
  onChangeStyle,
  onSetAsDefault,
  isSampling,
  onStartSampling,
  stepNumber,
  stepRenumber = null,
  variants = null,
  selection,
  crop,
  onInputEscape,
}: ContextBarProps) => {
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return;
    const target = event.target;
    const isTypedField =
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLInputElement && !['range', 'color'].includes(target.type));
    if (!isTypedField) return;
    event.preventDefault();
    target.blur();
    onInputEscape();
  };

  // Buttons don't take focus, so styling a text while typing keeps the text editor open.
  const keepEditorFocus = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) event.preventDefault();
  };

  if (crop) {
    return (
      <div className={BAR_CLASS} role="toolbar" aria-label="Crop options">
        <span className="text-sm font-semibold">Crop</span>
        <Divider />
        <FieldLabel>Ratio</FieldLabel>
        <Segmented
          label="Crop ratio"
          value={crop.aspect}
          options={CROP_ASPECTS}
          onChange={crop.onAspectChange}
        />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={crop.onCancel}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Cancel crop (Esc)"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={crop.onApply}
            disabled={!crop.canApply}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            title="Apply crop (Enter)"
          >
            Apply crop
          </button>
        </div>
      </div>
    );
  }

  const selectionLabel = selection && selection.count > 1 ? `${selection.count} selected` : null;

  if (!styleTarget && selection) {
    // Shapes with no style controls in common still get the selection's actions.
    return (
      <div
        className={BAR_CLASS}
        role="toolbar"
        aria-label="Selection options"
        onMouseDown={keepEditorFocus}
      >
        <span className="text-sm font-semibold">{selectionLabel ?? 'Selected'}</span>
        <div className="ml-auto flex shrink-0 items-center pl-3">
          <SelectionActions selection={selection} />
        </div>
      </div>
    );
  }

  if (!styleTarget) {
    return (
      <div className={BAR_CLASS} role="toolbar" aria-label="Tool options">
        <span className="text-sm text-slate-500 dark:text-slate-400">
          Pick a tool, or click a shape to change it.
        </span>
      </div>
    );
  }

  const { tool, style } = styleTarget;
  const isShape = styleTarget.kind === 'shape';
  const isMulti = styleTarget.kind === 'multi';
  // A drawn shape (one or several) shows its own values; the tool shows the next shape's.
  const isSelectionTarget = styleTarget.kind !== 'tool';
  const fields =
    styleTarget.kind === 'multi'
      ? styleTarget.fields
      : getVisibleStyleFields(tool, style, styleTarget.kind);
  const mixed: readonly StyleField[] = styleTarget.kind === 'multi' ? styleTarget.mixed : [];
  /** A value the selected shapes do not share: no option shows as picked. */
  const isMixed = (field: StyleField) => mixed.includes(field);
  const pick = <K extends StyleField>(field: K): ToolStyle[K] | null =>
    isMixed(field) ? null : style[field];
  const sizeKind = TOOL_SIZE_KIND[tool];
  const sizeScale = sizeKind ? SIZE_SCALES[sizeKind] : null;
  const has = (field: keyof ToolStyle) => fields.includes(field);

  const groups: React.ReactNode[] = [];

  if (variants) {
    groups.push(
      <Segmented
        key="variants"
        label={variants.label}
        value={variants.value}
        options={variants.options}
        onChange={variants.onChange}
      />
    );
  }

  if (has('textStyle')) {
    groups.push(
      <Segmented
        key="textStyle"
        label="Text style"
        value={pick('textStyle')}
        options={[
          { id: 'plain', label: 'Plain', title: 'Plain text' },
          {
            id: 'halo',
            label: 'Halo',
            title: 'Text with a contrasting outline, readable anywhere',
          },
          { id: 'label', label: 'Label', title: 'Text on a solid tag' },
          { id: 'note', label: 'Note', title: 'Text on a soft card' },
          { id: 'key', label: 'Key', title: 'A keyboard key, in monospace' },
        ]}
        onChange={(textStyle) => onChangeStyle({ textStyle })}
      />
    );
  }

  if (has('highlighterMode')) {
    groups.push(
      <Segmented
        key="highlighterMode"
        label="Highlight shape"
        value={pick('highlighterMode')}
        options={[
          { id: 'line', label: 'Line', title: 'Fits the line of text you drag across (Alt: box)' },
          { id: 'underline', label: 'Underline', title: 'A bar under the text (Alt: box)' },
          { id: 'box', label: 'Box', title: 'A free box' },
          { id: 'freehand', label: 'Freehand', title: 'A marker stroke' },
        ]}
        onChange={(highlighterMode) => onChangeStyle({ highlighterMode })}
      />
    );
  }

  if (has('stepStyle')) {
    groups.push(
      <Segmented
        key="stepStyle"
        label="Step style"
        value={pick('stepStyle')}
        options={[
          { id: 'solid', label: 'Solid' },
          { id: 'ring', label: 'Ring' },
        ]}
        onChange={(stepStyle) => onChangeStyle({ stepStyle })}
      />
    );
  }

  if (has('stepLabel')) {
    groups.push(
      <Toggle
        key="stepLabel"
        label="Label"
        title="Add a label to each new step (dragging from a step adds one too)"
        pressed={pick('stepLabel') === true}
        onChange={(stepLabel) => onChangeStyle({ stepLabel })}
      />
    );
  }

  if (has('spotlightEffect')) {
    groups.push(
      <Segmented
        key="spotlightEffect"
        label="Outside the spotlight"
        value={pick('spotlightEffect')}
        options={[
          { id: 'dim', label: 'Dim' },
          { id: 'blur', label: 'Blur' },
          { id: 'both', label: 'Both', title: 'Dim and blur' },
        ]}
        onChange={(spotlightEffect) => onChangeStyle({ spotlightEffect })}
      />
    );
  }

  // The Redact variants already offer Pixelate and Blur.
  if (has('blurStyle') && !variants) {
    groups.push(
      <Segmented
        key="blurStyle"
        label="Redaction style"
        value={pick('blurStyle')}
        options={[
          { id: 'gaussian', label: 'Blur' },
          { id: 'pixelate', label: 'Pixelate' },
        ]}
        onChange={(blurStyle) => onChangeStyle({ blurStyle })}
      />
    );
  }

  if (has('magnifyZoom')) {
    const zoom = pick('magnifyZoom');
    groups.push(
      <Segmented
        key="magnifyZoom"
        label="Zoom"
        value={
          zoom !== null && (MAGNIFY_ZOOM_PRESETS as readonly number[]).includes(zoom)
            ? String(zoom)
            : null
        }
        options={MAGNIFY_ZOOM_PRESETS.map((preset) => ({
          id: String(preset),
          label: `${preset}×`,
          title: `Magnify ${preset} times`,
        }))}
        onChange={(value) => onChangeStyle({ magnifyZoom: Number(value) })}
      />
    );
  }

  if (has('magnifyFrame')) {
    groups.push(
      <Segmented
        key="magnifyFrame"
        label="Frame"
        value={pick('magnifyFrame')}
        options={[
          { id: 'circle', label: 'Circle' },
          { id: 'rounded', label: 'Rounded' },
        ]}
        onChange={(magnifyFrame) => onChangeStyle({ magnifyFrame })}
      />
    );
  }

  if (has('fontFamily')) {
    groups.push(
      <select
        key="fontFamily"
        value={style.fontFamily}
        aria-label="Font"
        onChange={(event) => onChangeStyle({ fontFamily: event.target.value })}
        className="h-8 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        style={{ fontFamily: style.fontFamily }}
      >
        {FONT_GROUPS.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.fonts.map((font) => (
              <option key={font} value={font} style={{ fontFamily: font }}>
                {font}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    );
  }

  if (has('size') && sizeKind && sizeScale) {
    const presetIndex = isMixed('size') ? null : getSizePresetIndex(sizeKind, style.size);
    groups.push(
      <div key="size" className="flex shrink-0 items-center gap-2">
        <FieldLabel>{sizeScale.label}</FieldLabel>
        <Segmented
          label={sizeScale.label}
          value={presetIndex === null ? null : SIZE_PRESET_LABELS[presetIndex]}
          options={SIZE_PRESET_LABELS.map((label, index) => ({
            id: label,
            label,
            title: `${label}: ${sizeScale.presets[index]}`,
          }))}
          onChange={(label) =>
            onChangeStyle({ size: sizeScale.presets[SIZE_PRESET_LABELS.indexOf(label)] })
          }
        />
        <NumberField
          label={`${sizeScale.label} (custom)`}
          value={style.size}
          min={sizeScale.min}
          max={sizeScale.max}
          suffix="px"
          widthClass="w-7"
          onCommit={(size) => onChangeStyle({ size })}
        />
      </div>
    );
  }

  if (has('fontWeight') || has('textAlign')) {
    groups.push(
      <div key="textFormat" className="flex shrink-0 items-center gap-2">
        {has('fontWeight') && (
          <Toggle
            label="Bold"
            title="Bold (Ctrl+B)"
            pressed={pick('fontWeight') === 'bold'}
            onChange={(bold) => onChangeStyle({ fontWeight: bold ? 'bold' : 'normal' })}
          >
            <Bold className="h-4 w-4" />
          </Toggle>
        )}
        {has('textAlign') && (
          <Segmented
            label="Alignment"
            value={pick('textAlign')}
            options={[
              { id: 'left', label: 'Align left', icon: <AlignLeft className="h-4 w-4" /> },
              { id: 'center', label: 'Align center', icon: <AlignCenter className="h-4 w-4" /> },
              { id: 'right', label: 'Align right', icon: <AlignRight className="h-4 w-4" /> },
            ]}
            onChange={(textAlign) => onChangeStyle({ textAlign })}
          />
        )}
      </div>
    );
  }

  if (has('color')) {
    groups.push(
      <div key="color" className="flex shrink-0 items-center gap-2">
        {tool === 'magnify' && <FieldLabel>Border</FieldLabel>}
        {isMixed('color') && <FieldLabel>Mixed</FieldLabel>}
        <ColorField
          color={style.color}
          mixed={isMixed('color')}
          swatches={tool === 'highlighter' ? HIGHLIGHTER_PALETTE : COLOR_PRESETS.slice(0, 8)}
          isSampling={isSampling}
          onChange={(color) => onChangeStyle({ color })}
          onStartSampling={onStartSampling}
        />
      </div>
    );
  }

  if (has('shapeFill')) {
    groups.push(
      <div key="shapeFill" className="flex shrink-0 items-center gap-2">
        <FieldLabel>Fill</FieldLabel>
        <Segmented
          label="Fill"
          value={pick('shapeFill')}
          options={[
            { id: 'none', label: 'None', title: 'Outline only' },
            { id: 'tint', label: 'Tint', title: 'A light fill in the stroke colour' },
            { id: 'solid', label: 'Solid', title: 'Filled with the stroke colour' },
          ]}
          onChange={(shapeFill) => onChangeStyle({ shapeFill })}
        />
      </div>
    );
  }

  if (has('magnifyConnector')) {
    groups.push(
      <Toggle
        key="magnifyConnector"
        label="Connector"
        title="A line from the magnified spot to the loupe"
        pressed={pick('magnifyConnector') === true}
        onChange={(magnifyConnector) => onChangeStyle({ magnifyConnector })}
      />
    );
  }

  if (has('markerTone')) {
    // A drawn highlight already has its tone; Auto only applies to the next one.
    const toneOptions = [
      ...(isSelectionTarget
        ? []
        : [
            { id: 'auto' as const, label: 'Auto', title: 'Light on light pages, dark on dark UIs' },
          ]),
      { id: 'light' as const, label: 'Light', title: 'Marker for light pages' },
      { id: 'dark' as const, label: 'Dark UI', title: 'Marker for dark interfaces' },
    ];
    groups.push(
      <div key="markerTone" className="flex shrink-0 items-center gap-2">
        <FieldLabel>Marker</FieldLabel>
        <Segmented
          label="Marker tone"
          value={pick('markerTone')}
          options={toneOptions}
          onChange={(markerTone) => onChangeStyle({ markerTone })}
        />
      </div>
    );
  }

  if (has('arrowStyle')) {
    groups.push(
      <Segmented
        key="arrowStyle"
        label="Arrow style"
        value={pick('arrowStyle')}
        options={[
          { id: 'straight', label: 'Straight' },
          { id: 'sketched', label: 'Sketched' },
        ]}
        onChange={(arrowStyle) => onChangeStyle({ arrowStyle })}
      />
    );
  }

  if (has('arrowHalo')) {
    groups.push(
      <Toggle
        key="arrowHalo"
        label="Halo"
        title="A contrasting outline so the arrow reads on any background"
        pressed={pick('arrowHalo') === true}
        onChange={(arrowHalo) => onChangeStyle({ arrowHalo })}
      />
    );
  }

  if (has('dimOpacity')) {
    groups.push(
      <SliderField
        key="dimOpacity"
        label="Dim"
        value={style.dimOpacity}
        min={0.3}
        max={0.8}
        step={0.05}
        format={percent}
        onChange={(dimOpacity) => onChangeStyle({ dimOpacity })}
      />
    );
  }

  if (has('cornerRadius')) {
    groups.push(
      <SliderField
        key="cornerRadius"
        label="Corners"
        value={style.cornerRadius}
        min={0}
        max={100}
        format={(value) => `${Math.round(value)}`}
        onChange={(cornerRadius) => onChangeStyle({ cornerRadius })}
      />
    );
  }

  if (has('opacity')) {
    groups.push(
      <SliderField
        key="opacity"
        label="Opacity"
        value={style.opacity}
        min={0.1}
        max={1}
        step={0.05}
        format={percent}
        onChange={(opacity) => onChangeStyle({ opacity })}
      />
    );
  }

  if (stepNumber) {
    groups.push(
      <div key="stepNumber" className="flex shrink-0 items-center gap-2">
        <FieldLabel>{stepNumber.kind === 'next' ? 'Next number' : 'Number'}</FieldLabel>
        <NumberField
          label={stepNumber.kind === 'next' ? 'Next step number' : 'Selected step number'}
          value={stepNumber.value}
          min={1}
          max={999}
          onCommit={stepNumber.onChange}
        />
      </div>
    );
  }

  if (stepRenumber) {
    groups.push(<StepRenumber key="stepRenumber" {...stepRenumber} />);
  }

  return (
    <div
      className={BAR_CLASS}
      role="toolbar"
      aria-label={
        isMulti ? 'Selected shapes options' : isShape ? 'Selected shape options' : 'Tool options'
      }
      onKeyDown={handleKeyDown}
      onMouseDown={keepEditorFocus}
    >
      <div className="flex shrink-0 flex-col leading-tight">
        <span className="text-sm font-semibold">
          {isMulti ? (selectionLabel ?? 'Selected') : getRailLabel(tool)}
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {isMulti ? 'Shared style' : isShape ? 'Selected' : 'Next shape'}
        </span>
      </div>
      {groups.map((group, index) => (
        <div key={index} className="flex shrink-0 items-center gap-3">
          <Divider />
          {group}
        </div>
      ))}

      {isSelectionTarget && (
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-3">
          {isShape && (
            <button
              type="button"
              onClick={onSetAsDefault}
              className="mr-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
              title={`Draw new ${getToolLabel(tool).toLowerCase()} shapes with this style`}
            >
              Set as default
            </button>
          )}
          {selection && <SelectionActions selection={selection} />}
        </div>
      )}
    </div>
  );
};

export default ContextBar;
