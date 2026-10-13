import { Inter } from "next/font/google";

/**
 * Inter (variable, `opsz` axis) self-hosted by next/font at build time (tokens.md §6). Only `latin` is preloaded;
 * the generated CSS also declares the latin-ext face (Sámi č đ ŋ š ŧ ž) by unicode-range, loaded on demand.
 * The variable is set on <html>; globals.css falls back to the system stack where it is absent (apps/public).
 */
export const inter = Inter({ subsets: ["latin"], axes: ["opsz"], display: "swap", variable: "--font-inter" });
