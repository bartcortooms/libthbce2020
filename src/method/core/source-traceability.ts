/** Provenance of Th-BCE 2020 parameters and their units. */

export type SourceType =
  | '✅' // Explicitly in authoritative sources (Annexe II/III/IV)
  | '📋' // Q&A clarification or official interpretation
  | '🔧'; // Engineering assumption when specification is silent

export interface SourceAnnotation {
  type: SourceType;
  reference: string;
  section?: string;
  table?: string;
  page?: string;
  rationale?: string; // Required for 🔧 type
  units: string;
  value: number | string;
}

/**
 * Source verification result
 */
export interface SourceVerificationResult {
  file: string;
  parameter: string;
  hasSource: boolean;
  sourceType?: SourceType;
  sourceReference?: string;
  line?: number;
  column?: number;
}

/**
 * Source compliance report
 */
export interface ComplianceReport {
  timestamp: Date;
  totalParameters: number;
  documentedParameters: number;
  bySourceType: {
    authoritative: number;
    clarification: number;
    assumption: number;
  };
  undocumentedParameters: Array<{
    file: string;
    parameter: string;
    line: number;
  }>;
  compliancePercentage: number;
}
