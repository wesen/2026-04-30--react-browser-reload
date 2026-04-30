import React from "react";
import { WidgetErrorBoundary } from "./WidgetErrorBoundary";
import { compileLiveWidget, cleanupWidgetRuntime } from "./liveWidgetRuntime";
import type { ChatMessage } from "./types";
import { getHostPolicy } from "./host";
import { validateRuntimePolicy } from "./security";
import { UntrustedWidgetFrame } from "./UntrustedWidgetFrame";

interface WidgetMessageProps {
  message: ChatMessage & { type: "widget" };
  host: {
    React: typeof React;
    UI?: Record<string, unknown>;
  };
}

export function WidgetMessage({ message, host }: WidgetMessageProps) {
  const [componentState, setComponentState] = React.useState<React.ComponentType<Record<string, unknown>> | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);

  const source = message.source ?? "";
  const hash = source.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  React.useEffect(() => {
    let cancelled = false;
    const policy = getHostPolicy(message.widgetRuntime);
    const policyCheck = validateRuntimePolicy(policy.trustLevel);
    if (!policyCheck.allowed) {
      setError(policyCheck.reason ?? "Runtime policy not allowed");
      return () => {
        cancelled = true;
      };
    }

    if (policy.trustLevel === "untrusted") {
      // Intentionally keep placeholder behavior while security-hardening path is implemented.
      setError(null);
      setComponentState(null);
      return () => {
        cancelled = true;
      };
    }

    compileLiveWidget(
      message,
      {
        host,
        sourceMap: true,
        allowWidgetImports: true,
      },
    )
      .then((compiled) => {
        if (cancelled) {
          return;
        }

        setComponentState(() => compiled.component);
        setError(null);
        setVersion((n) => n + 1);
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }

        setError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [message.id, hash, message.source, message.widgetRuntime?.sourceHash, host]);

  React.useEffect(() => {
    return () => {
      void cleanupWidgetRuntime(message.id);
    };
  }, [message.id]);

  if (error) {
    return <div className="widget-error">Widget error: {error}</div>;
  }

  const runtimePolicy = getHostPolicy(message.widgetRuntime);
  if (runtimePolicy.trustLevel === "untrusted") {
    return (
      <UntrustedWidgetFrame
        message={message}
        onError={(msg) => setError(msg)}
      />
    );
  }

  if (!componentState) {
    return <div className="widget-loading">Loading widget…</div>;
  }

  const MessageComponent = componentState;

  return (
    <WidgetErrorBoundary fallbackMessage="Widget runtime crashed">
      <div className="chat-widget-message">
        <MessageComponent key={`${message.id}:${version}`} {...(message.props ?? {})} />
      </div>
    </WidgetErrorBoundary>
  );
}
