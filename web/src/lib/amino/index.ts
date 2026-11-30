// @ts-nocheck
// Vendored from @gnojs/amino (MIT, https://github.com/gnolang/gno/tree/master/misc/gnojs).
// This file is upstream code copied verbatim (except this header); do not edit it.
// It does not pass this repo's strict tsc settings (the upstream package was
// evidently never type-checked) — hence @ts-nocheck. Only the public, typed
// exports (decodeN, AminoTypedValue, ...) are consumed by ../gno.ts.
// @gnojs/amino — JavaScript library for decoding Gno Amino JSON.
//
// Decodes the wire format from vm/qpkg_json, vm/qobject_json, vm/qtype_json
// into clean, UI-friendly StateNode trees.

export { PrimitiveTypes, primitiveTypeName, decodeN } from "./primitives.js";
export { typeName, typeKind, baseType, structFieldNames, getTypeId, isPrimitive, funcSignature } from "./type-utils.js";
export { decodePkg, decodeObject, decodeTypedValue, decodeFuncObject } from "./decode.js";
export type { StateNode } from "./decode.js";
export type {
  AminoTypedValue,
  AminoType,
  AminoValue,
  AminoFieldType,
  AminoPrimitiveType,
  AminoPointerType,
  AminoArrayType,
  AminoSliceType,
  AminoStructType,
  AminoMapType,
  AminoFuncType,
  AminoInterfaceType,
  AminoRefType,
  AminoDeclaredType,
  AminoTypeType,
  AminoPackageType,
  AminoChanType,
  AminoStringValue,
  AminoRefValue,
  AminoObjectInfo,
  AminoStructValue,
  AminoArrayValue,
  AminoSliceValue,
  AminoPointerValue,
  AminoMapValue,
  AminoFuncValue,
  AminoHeapItemValue,
  AminoTypeValue,
  AminoExportRefValue,
  AminoBlockValue,
  QpkgResponse,
  QobjectResponse,
  QtypeResponse,
} from "./types.js";
