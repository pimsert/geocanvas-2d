# Mathematical Expression Security Policy

1. **Zero Dynamic Code Execution**: User expressions and CommandBar inputs NEVER pass through `eval`, `new Function`, `setTimeout(string)`, or JSXGraph JessieCode (`board.jc.parse`).
2. **Forbidden Identifier Denylist**: The tokenizer/evaluator explicitly rejects JavaScript runtime and prototype tokens (`constructor`, `prototype`, `__proto__`, `window`, `globalThis`, `document`, `process`, `eval`, `Function`, `this`, `new`, `return`, `import`, `require`).
3. **Bounded Resource Limits (`EXPR_LIMITS`)**:
   - `MAX_INPUT_LENGTH = 500` characters
   - `MAX_TOKENS = 200`
   - `MAX_AST_DEPTH = 32`
   - `MAX_AST_NODES = 200`
   - `MAX_EVAL_OPS = 500` per evaluation
   - `MAX_CALL_DEPTH = 16` for user function calls
4. **Scope Isolation**: Function parameters (e.g., `x` in `f(x) = x + 1`) are bound in a local call frame and shadow any global document variable of the same name.
5. **JSXGraph Build Warning Audit**: The Vite build warning `[EVAL] node_modules/jsxgraph/src/parser/jessiecode.js:674` originates inside JSXGraph's bundled JessieCode parser. Static inspection confirms ThaiGeo Studio never invokes `board.jc` or passes string formulas to `board.create(...)`; all text rendering uses `parse: false` and `escapeHtml`.
