"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hasPendingSaves } from "@/lib/remote-store";

/**
 * Shows a small spinner on a button that saves or sends something, and locks it until the work is done
 * (no double clicks). Buttons that only open or close things never show it: the spinner appears only when a
 * save or a server request actually starts right after the click.
 */

// Words that mark a button which does real work. Buttons with other words (Cancel, Close, Back, Print…) are left alone.
const WORK = /\b(save|send|submit|approve|reject|forward|create|add|delete|remove|confirm|update|apply|issue|generate|pay|mark|assign|convert|sign in|reset|upload|import|post|record|log|check|punch|close\s?day|finali[sz]e|publish|accept|decline|return|release|suspend|activate|restore|transfer|schedule|book|raise|request|resolve)\b/i;
const SKIP = /\b(cancel|close|back|print|search|filter|clear|show|hide|menu|download|export|next|previous)\b/i;

type W = Window & { __pesBusyFetch?: boolean; __pesInflight?: number };

export function ButtonLoading() {
  const pathname = usePathname();
  // The new page has arrived: take the loading screen away.
  useEffect(() => { document.documentElement.removeAttribute("data-nav"); }, [pathname]);

  useEffect(() => {
    const w = window as W;
    w.__pesInflight = w.__pesInflight ?? 0;
    // Count server requests that change something (saves, approvals, sign-in…). Plain reads/polls are ignored.
    if (!w.__pesBusyFetch) {
      w.__pesBusyFetch = true;
      const orig = w.fetch.bind(w);
      w.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
        const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
        const counted = method !== "GET" && /\/api\//.test(url);
        if (counted) w.__pesInflight = (w.__pesInflight ?? 0) + 1;
        const done = () => { if (counted) w.__pesInflight = Math.max(0, (w.__pesInflight ?? 1) - 1); };
        return orig(input, init).then((r) => { done(); return r; }, (e) => { done(); throw e; });
      };
    }
    const working = () => (w.__pesInflight ?? 0) > 0 || hasPendingSaves();

    let navTimer = 0;
    const onClick = (e: MouseEvent) => {
      // Opening another page (menu items, Notice Board, Services…): show a loading screen until it arrives.
      const link = (e.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (link && !e.defaultPrevented) {
        const href = link.getAttribute("href") ?? "";
        const same = href.startsWith("#") || link.target === "_blank" || link.hasAttribute("download") || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0;
        if (!same && href.startsWith("/")) {
          const path = href.split(/[?#]/)[0];
          if (path !== window.location.pathname) {
            document.documentElement.setAttribute("data-nav", "1");
            window.clearTimeout(navTimer);
            navTimer = window.setTimeout(() => document.documentElement.removeAttribute("data-nav"), 10000);
          }
        }
      }
      const btn = (e.target as Element | null)?.closest?.("button") as HTMLButtonElement | null;
      if (!btn || btn.disabled || btn.dataset.busy || btn.hasAttribute("data-no-loading")) return;
      if (btn.hasAttribute("aria-haspopup") || btn.hasAttribute("aria-expanded")) return;
      const text = (btn.textContent ?? "").trim();
      const label = (text || btn.getAttribute("aria-label") || btn.title || "").toLowerCase();
      if (SKIP.test(label)) return;
      if (!(btn.type === "submit" || WORK.test(label))) return;

      // Spin at once. If no save or request started because of this click, stop again straight away.
      const start = Date.now();
      btn.dataset.busy = text ? "text" : "icon";
      let quiet = 0;
      let everWorked = false;
      const timer = window.setInterval(() => {
        const age = Date.now() - start;
        quiet = working() ? 0 : quiet + 1;
        const nothingStarted = age >= 150 && !everWorked;
        if (working()) everWorked = true;
        if (!btn.isConnected || nothingStarted || (age >= 450 && quiet >= 2) || age > 15000) {
          window.clearInterval(timer);
          if (btn.isConnected) delete btn.dataset.busy;
        }
      }, 50);
    };
    document.addEventListener("click", onClick, true);
    // A thin moving line at the top of the page while anything is being saved (also covers buttons that close their window at once).
    const bar = window.setInterval(() => {
      const on = working();
      if (on) document.documentElement.setAttribute("data-saving", "1");
      else document.documentElement.removeAttribute("data-saving");
    }, 120);
    return () => { document.removeEventListener("click", onClick, true); window.clearInterval(bar); };
  }, []);
  return null;
}
