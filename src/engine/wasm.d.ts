// Types for what gcsim's wasm module and Go's wasm_exec.js put on the global object.
// See cmd/wasm/main.go in genshinsim/gcsim. Errors come back as a JSON string: {"error":"..."}.

declare class Go {
  importObject: WebAssembly.Imports;
  /** Set by wasm_exec.js when the Go program stops, e.g. after running out of memory. */
  exited: boolean;
  run(instance: WebAssembly.Instance): Promise<void>;
}

declare function validateConfig(cfg: string): string;
declare function sample(cfg: string, seed: string): string;
/** One fight with bursts that ignore energy; JSON energy per burst (patches/wasm-energy.patch). */
declare function energyNeeded(cfg: string, seed: string): string;
declare function fightDps(cfg: string, seeds: string): string;
declare function initializeWorker(cfg: string): string | null;
declare function simulate(): Uint8Array | string;
declare function initializeAggregator(cfg: string): string;
declare function aggregate(summary: Uint8Array): string | null;
declare function flush(): { result: string; hash: string } | string;
