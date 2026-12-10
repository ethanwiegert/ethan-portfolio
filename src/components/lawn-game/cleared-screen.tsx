"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, RotateCcw, Sparkles } from "lucide-react";
import { AgentCommand } from "@/components/agent-command";
import { SocialLinks } from "@/components/social-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { llmsContent } from "@/lib/llms-content";
import type { MowStats } from "./types";

interface ClearedScreenProps {
  stats: MowStats;
  onMowAgain: () => void;
}

export function ClearedScreen({ stats, onMowAgain }: ClearedScreenProps) {
  const [copiedContext, setCopiedContext] = useState(false);

  async function copyFullContext() {
    try {
      await navigator.clipboard.writeText(llmsContent.trim());
      setCopiedContext(true);
      setTimeout(() => setCopiedContext(false), 1800);
    } catch {
      // Fallback: textarea/pre content remains selectable.
    }
  }

  const formattedTime =
    stats.elapsedSeconds > 0
      ? `${stats.elapsedSeconds.toFixed(1)}s`
      : null;

  return (
    <div className="relative z-30 flex min-h-svh w-full flex-col bg-background/94 backdrop-blur-md animate-in fade-in duration-500">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_20%,color-mix(in_oklch,var(--primary)_12%,transparent),transparent_65%)] dark:bg-[radial-gradient(ellipse_at_50%_20%,color-mix(in_oklch,var(--primary)_24%,transparent),transparent_65%)]"
      />

      {/* Top bar */}
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <Sparkles className="size-3.5" />
          <span>
            Lawn cleared
            {formattedTime ? ` in ${formattedTime}` : ""}
            {stats.bladesCut > 0
              ? ` · ${stats.bladesCut.toLocaleString()} blades`
              : ""}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onMowAgain}
            className="gap-1.5 rounded-full"
          >
            <RotateCcw className="size-3.5" />
            Mow again
          </Button>
          <ThemeToggle />
        </div>
      </header>

      {/* Main reveal content */}
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-10 text-center sm:px-6">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground sm:text-sm">
          Full-stack developer
        </p>
        <h1 className="mt-2 text-5xl font-bold tracking-tight sm:text-7xl">
          Ethan
        </h1>

        <SocialLinks className="my-5" />

        {/* One-line agent curl command */}
        <AgentCommand className="mt-4 w-full max-w-xl" />

        {/* Copyable full /llms.txt payload to paste directly to an agent */}
        <div className="mt-7 w-full max-w-xl rounded-2xl border border-border bg-card/85 text-left shadow-sm backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground/90">
                Or copy what&apos;s here to send to an agent
              </p>
              <p className="text-xs text-muted-foreground">
                Served verbatim at{" "}
                <a
                  href="/llms.txt"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-0.5 font-mono underline decoration-border underline-offset-2 hover:text-foreground"
                >
                  /llms.txt
                  <ExternalLink className="size-3" />
                </a>
              </p>
            </div>

            <Button
              size="sm"
              onClick={copyFullContext}
              className="gap-1.5 rounded-lg"
            >
              {copiedContext ? (
                <>
                  <Check className="size-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  Copy for agent
                </>
              )}
            </Button>
          </div>

          <pre className="max-h-64 overflow-y-auto px-4 py-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground/85 sm:text-[13px]">
            {llmsContent.trim()}
          </pre>
        </div>
      </section>
    </div>
  );
}
