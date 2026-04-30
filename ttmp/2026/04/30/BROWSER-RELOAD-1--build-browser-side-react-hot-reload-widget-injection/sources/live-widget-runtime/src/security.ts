export type CspConfig = {
  hasWasmUnsafeEval: boolean;
  hasUnsafeEval: boolean;
  hasUnsafeInline: boolean;
};

export function readCspFromDom(): CspConfig {
  const meta = document?.querySelector?.("meta[name='Content-Security-Policy']");
  const policy = meta?.getAttribute?.("content") ?? "";

  return {
    hasUnsafeEval: /\bunsafe-eval\b/.test(policy),
    hasWasmUnsafeEval: /\bwasm-unsafe-eval\b/.test(policy),
    hasUnsafeInline: /\bunsafe-inline\b/.test(policy),
  };
}

export function isTrustedModeCompatibleWithTrustedWidget(): boolean {
  const csp = readCspFromDom();

  // We run user-supplied JS at runtime, so unsafe-eval is usually a hard requirement if
  // browsers enforce policy strictly for WebAssembly transform pipelines.
  if (!csp.hasUnsafeEval && !csp.hasWasmUnsafeEval) {
    // Fails hard in strict CSP mode; caller can still fallback to iframe/allowlisted mode.
    return false;
  }

  return true;
}

export function validateRuntimePolicy(trustLevel: "trusted" | "untrusted"): {
  allowed: boolean;
  reason: string | null;
} {
  if (trustLevel === "untrusted") {
    return {
      allowed: true,
      reason: null,
    };
  }

  if (!isTrustedModeCompatibleWithTrustedWidget()) {
    return {
      allowed: false,
      reason: "CSP blocks runtime JS transform/eval; configure unsafe-eval or wasm-unsafe-eval for this deployment, or route to sandbox path only.",
    };
  }

  return {
    allowed: true,
    reason: null,
  };
}
