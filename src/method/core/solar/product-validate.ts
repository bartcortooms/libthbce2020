function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Check optional product declarations before reading the assembled properties. */
export function validateProductWindowData(product: unknown): string[] {
  if (!isRecord(product)) return ['product must be an object'];
  const errors: string[] = [];
  if (product.uValueWithPM !== undefined &&
      (typeof product.uValueWithPM !== 'number' ||
       !Number.isFinite(product.uValueWithPM) || product.uValueWithPM < 0)) {
    errors.push('product.uValueWithPM must be a non-negative finite number when provided');
  }
  if (product.swDatasets !== undefined && !isRecord(product.swDatasets)) {
    errors.push('product.swDatasets must be an object matching SwDirectional');
  }
  const venetian = product.venetian;
  if (venetian === undefined) return errors;
  if (!isRecord(venetian)) {
    errors.push('product.venetian must be an object');
    return errors;
  }
  if (venetian.alphaSV !== undefined && !Number.isFinite(venetian.alphaSV)) {
    errors.push('product.venetian.alphaSV must be a finite number when provided');
  }
  const matrices = venetian.matrices;
  if (matrices !== undefined) {
    if (!isRecord(matrices) || !isRecord(matrices.grid) ||
        !Array.isArray(matrices.grid.sunHeights) || !Array.isArray(matrices.grid.bladeTilts)) {
      errors.push('product.venetian.matrices.grid.sunHeights/bladeTilts must be arrays');
    }
    if (!isRecord(matrices) || !Array.isArray(matrices.data) || !matrices.data.every(Array.isArray)) {
      errors.push('product.venetian.matrices.data must be a 2D array');
    }
  }
  return errors;
}
