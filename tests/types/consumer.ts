import { CanvasEditor, isCanvasViewPreferences, type CanvasEditorProps } from '@smartdoca/canvas'
import { parseCanvasFile, type CanvasExportOptions } from '@smartdoca/canvas/io'
import { CanvasModel, type ModelValue } from '@smartdoca/canvas/model'
import { isCanvasCreationPreferences } from '@smartdoca/canvas/preferences'
import '@smartdoca/canvas/style.css'

declare const input: unknown
if (isCanvasCreationPreferences(input)) {
  // @ts-expect-error The type guard must narrow input to CanvasCreationPreferences.
  const invalidPreferences: symbol = input
  void invalidPreferences
}

// @ts-expect-error The parser must retain its function type.
const invalidParser: symbol = parseCanvasFile
void invalidParser
void CanvasEditor
void CanvasModel
void isCanvasViewPreferences

export type CanvasTypes = [CanvasEditorProps, CanvasExportOptions, ModelValue]
