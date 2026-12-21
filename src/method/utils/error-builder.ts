/**
 * Enhanced error message builder
 * Provides consistent, informative error messages with context
 */

/**
 * Format a value for display in error messages
 */
export function formatValue(value: unknown, precision?: number): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN';
    if (!Number.isFinite(value)) {
      return value > 0 ? 'Infinity' : '-Infinity';
    }
    if (precision !== undefined) {
      return value.toFixed(precision);
    }
    return String(value);
  }
  if (typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    const items = value.map((v) => formatValue(v));
    return `[${items.join(', ')}]`;
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Format a list of values with proper grammar
 */
export function formatList(items: string[]): string {
  if (items.length === 0) return '(none)';
  return items.join(', ');
}

/**
 * Base error builder class
 */
export class ErrorBuilder {
  protected message: string;
  protected context: Map<string, string> = new Map();
  protected values: Map<string, string> = new Map();
  protected suggestions: string[] = [];
  protected location?: { file: string; method?: string; line?: number };
  protected errorType = 'Error';

  constructor(message: string) {
    this.message = message;
  }

  /**
   * Add context information
   */
  withContext(key: string, value: string): this {
    this.context.set(key, value);
    return this;
  }

  /**
   * Add a value with automatic formatting
   */
  withValue(key: string, value: unknown, precision?: number): this {
    this.values.set(key, formatValue(value, precision));
    return this;
  }

  /**
   * Add allowed values
   */
  withAllowedValues(values: string[]): this {
    this.context.set('Allowed values', formatList(values));
    return this;
  }

  /**
   * Add a suggestion for fixing the error
   */
  withSuggestion(suggestion: string): this {
    this.suggestions.push(suggestion);
    return this;
  }

  /**
   * Add code location information
   */
  atLocation(file: string, method?: string, line?: number): this {
    this.location = { file };
    if (method !== undefined) {
      this.location.method = method;
    }
    if (line !== undefined) {
      this.location.line = line;
    }
    return this;
  }

  /**
   * Build the error
   */
  build(): Error {
    const parts: string[] = [this.message];

    // Add context
    if (this.context.size > 0) {
      for (const [key, value] of this.context) {
        parts.push(`${key}: ${value}`);
      }
    }

    // Add values
    if (this.values.size > 0) {
      for (const [key, value] of this.values) {
        parts.push(`${key}: ${value}`);
      }
    }

    // Add suggestions
    if (this.suggestions.length > 0) {
      parts.push('Suggestions:');
      for (const suggestion of this.suggestions) {
        parts.push(`• ${suggestion}`);
      }
    }

    // Add location
    if (this.location) {
      const { file, method, line } = this.location;
      let loc = `at ${file}`;
      if (line !== undefined) loc += `:${line}`;
      if (method) loc += ` in ${method}()`;
      parts.push(loc);
    }

    const error = new Error(parts.join('\n  '));
    error.name = this.errorType;
    return error;
  }
}

/**
 * Validation error builder
 */
export class ValidationError extends ErrorBuilder {
  constructor(message: string) {
    super(`[VALIDATION] ${message}`);
    this.errorType = 'ValidationError';
  }
}

/**
 * Configuration error builder
 */
export class ConfigurationError extends ErrorBuilder {
  constructor(message: string) {
    super(`[CONFIGURATION] ${message}`);
    this.errorType = 'ConfigurationError';
  }
}

/**
 * Calculation error builder
 */
export class CalculationError extends ErrorBuilder {
  constructor(message: string) {
    super(`[CALCULATION] ${message}`);
    this.errorType = 'CalculationError';
  }
}

/**
 * Create enhanced error messages for common scenarios
 */
export class ErrorMessages {
  /**
   * Create error for out-of-range values
   */
  static outOfRange(
    paramName: string,
    value: number,
    min: number,
    max: number,
    location?: { file: string; method?: string; line?: number }
  ): Error {
    const builder = new ValidationError(`${paramName} out of range`)
      .withValue(paramName, value)
      .withValue('minimum', min)
      .withValue('maximum', max)
      .withSuggestion(`Ensure ${paramName} is between ${min} and ${max}`);

    if (location) {
      builder.atLocation(location.file, location.method, location.line);
    }

    return builder.build();
  }

  /**
   * Create error for invalid enum/mode values
   */
  static invalidEnum(
    paramName: string,
    value: unknown,
    allowedValues: string[],
    location?: { file: string; method?: string; line?: number }
  ): Error {
    const builder = new ValidationError(`Invalid ${paramName}`)
      .withValue('received', value)
      .withAllowedValues(allowedValues);

    if (location) {
      builder.atLocation(location.file, location.method, location.line);
    }

    return builder.build();
  }

  /**
   * Create error for missing required values
   */
  static missingRequired(paramName: string, context?: string, suggestion?: string): Error {
    const builder = new ConfigurationError(`Missing required ${paramName}`);

    if (context) {
      builder.withContext('context', context);
    }

    if (suggestion) {
      builder.withSuggestion(suggestion);
    }

    return builder.build();
  }

  /**
   * Create error for initialization issues
   */
  static notInitialized(component: string, initMethod = 'initialize'): Error {
    return new ConfigurationError(`${component} not initialized`)
      .withSuggestion(`Call ${initMethod}() before using ${component}`)
      .build();
  }

  /**
   * Create error for calculation issues
   */
  static calculationFailed(
    operation: string,
    reason: string,
    values?: Record<string, unknown>
  ): Error {
    const builder = new CalculationError(`${operation} failed: ${reason}`);

    if (values) {
      for (const [key, value] of Object.entries(values)) {
        builder.withValue(key, value);
      }
    }

    return builder.build();
  }
}
